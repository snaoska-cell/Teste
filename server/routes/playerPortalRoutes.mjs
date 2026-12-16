import express from 'express';
import { queryAll, queryOne, execSql, withTransaction } from '../db.mjs';
import { getDbStatus } from '../bootstrap.mjs';
import {
  asyncHandler,
  QUESTION_KEYS,
  QUESTION_COLUMNS_SQL,
  APPLICATION_SELECT_BASE,
  extractBearer,
  getValidSession,
  getAllRecruitmentOffers,
  requireUser,
  requireNotSuspended,
  contactRateLimiter,
  parseDbDateMs,
  sendDiscordWebhook,
} from '../helpers.mjs';

const router = express.Router();

const APPLICATION_REFUSAL_COOLDOWN_DAYS = 10;
const APPLICATION_REFUSAL_COOLDOWN_MS = APPLICATION_REFUSAL_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

export async function evaluateApplicationEligibility(userId, position) {
  const normalizedPos = typeof position === 'string' ? position.trim() : '';
  if (!userId || !normalizedPos) {
    return { eligible: true };
  }

  const rows = await queryAll(
    `SELECT id, status, COALESCE(appeal_status, 'none') AS appeal_status, reviewed_at, created_at
     FROM applications
     WHERE user_id = ? AND LOWER(TRIM(position)) = LOWER(TRIM(?))
     ORDER BY id DESC`,
    [userId, normalizedPos]
  );

  if (rows.length === 0) {
    return { eligible: true };
  }

  const acceptedRow = rows.find((r) => r.status === 'Acceptée');
  if (acceptedRow) {
    return {
      eligible: false,
      reason: 'accepted',
      message: `Votre candidature pour le poste « ${normalizedPos} » a déjà été acceptée. Vous ne pouvez plus soumettre de nouvelle candidature pour ce poste.`,
    };
  }

  const pendingRow = rows.find((r) => r.status === 'En attente' || r.appeal_status === 'pending');
  if (pendingRow) {
    return {
      eligible: false,
      reason: 'pending',
      message: `Vous avez déjà une candidature en cours d’examen pour le poste « ${normalizedPos} ». Veuillez attendre la réponse de notre équipe.`,
    };
  }

  const latestRefused = rows.find((r) => r.status === 'Refusée');
  if (latestRefused) {
    const refusedMs = parseDbDateMs(latestRefused.reviewed_at || latestRefused.created_at);
    if (refusedMs !== null) {
      const unlockMs = refusedMs + APPLICATION_REFUSAL_COOLDOWN_MS;
      const nowMs = Date.now();
      if (nowMs < unlockMs) {
        const remainingDays = Math.max(1, Math.ceil((unlockMs - nowMs) / (24 * 60 * 60 * 1000)));
        const retryDateLabel = new Date(unlockMs).toLocaleDateString('fr-FR', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        });
        return {
          eligible: false,
          reason: 'cooldown',
          remaining_days: remainingDays,
          retry_at: new Date(unlockMs).toISOString(),
          message: `Votre dernière candidature pour le poste « ${normalizedPos} » a été refusée. Vous pourrez postuler à nouveau dans ${remainingDays} jour${remainingDays > 1 ? 's' : ''} (à partir du ${retryDateLabel}).`,
        };
      }
    }
  }

  return { eligible: true };
}

export async function listPublicTeamMembers() {
  const rows = await queryAll(
    `SELECT tm.id, tm.name, tm.role_id, tm.specialty, tm.avatar_url, tm.sort_order,
            r.name AS role_name, r.color AS role_color, r.name_html AS role_name_html,
            r.is_founder AS is_founder
     FROM team_members tm
     LEFT JOIN staff_roles r ON r.id = tm.role_id
     ORDER BY COALESCE(r.sort_order, 99) ASC, tm.sort_order ASC, tm.id ASC`
  );

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    role_id: row.role_id,
    role_name: row.role_name || 'Staff',
    role_color: row.role_color || 'amber',
    role_name_html: typeof row.role_name_html === 'string' ? row.role_name_html : '',
    is_founder: Boolean(row.is_founder),
    specialty: row.specialty || '',
    avatar_url: row.avatar_url || '',
    sort_order: Number(row.sort_order || 0),
  }));
}

export async function getTicketWithMessages(ticketId) {
  const ticket = await queryOne(
    `SELECT t.*,
            tr.rating AS rating,
            COALESCE(tr.comment, '') AS rating_comment,
            tr.created_at AS rated_at,
            COALESCE(tr.staff_name, '') AS rated_staff_name
     FROM tickets t
     LEFT JOIN ticket_ratings tr ON tr.ticket_id = t.id
     WHERE t.id = ?`,
    [ticketId]
  );
  if (!ticket) return null;
  const messages = await queryAll(
    `SELECT id, ticket_id, sender_role, sender_name, admin_id, message, created_at
     FROM ticket_messages
     WHERE ticket_id = ?
     ORDER BY created_at ASC, id ASC`,
    [ticketId]
  );
  return {
    ...ticket,
    rating: ticket.rating === null || ticket.rating === undefined ? null : Number(ticket.rating),
    rating_dismissed: Boolean(ticket.rating_dismissed),
    messages_count: messages.length,
    last_sender_role: messages.length > 0 ? messages[messages.length - 1].sender_role : null,
    messages,
  };
}

// --- Public Portal Routes ---
router.get('/api/health', (_req, res) => {
  const status = getDbStatus();
  res.json({
    ok: true,
    status: status.ready ? 'operational' : 'maintenance',
  });
});

router.get(
  '/api/offers',
  asyncHandler(async (req, res) => {
    const offers = await getAllRecruitmentOffers();
    const token = extractBearer(req);
    const userSession = token ? await getValidSession(token, 'user') : null;
    if (!userSession) {
      return res.json({ offers });
    }
    const enrichedOffers = await Promise.all(
      offers.map(async (offer) => ({
        ...offer,
        eligibility: await evaluateApplicationEligibility(userSession.user_id, offer.title),
      }))
    );
    res.json({ offers: enrichedOffers });
  })
);

router.get(
  '/api/team',
  asyncHandler(async (_req, res) => {
    res.json({ members: await listPublicTeamMembers() });
  })
);

// --- Player Applications ---
router.get(
  '/api/my-applications',
  requireUser,
  asyncHandler(async (req, res) => {
    const rows = await queryAll(
      `SELECT ${APPLICATION_SELECT_BASE},
              CASE WHEN status IN ('Acceptée', 'Refusée') THEN total_score ELSE NULL END AS total_score,
              appeal_message, COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply,
              created_at
       FROM applications
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC`,
      [req.user.id]
    );
    res.json({ applications: rows });
  })
);

router.post(
  '/api/applications/:id/appeal',
  requireUser,
  requireNotSuspended,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant de candidature invalide.' });
    }

    const appealMessage =
      typeof req.body?.appeal_message === 'string' ? req.body.appeal_message.trim() : '';
    if (appealMessage.length < 10 || appealMessage.length > 2000) {
      return res.status(400).json({
        error: 'Votre message de contestation doit contenir entre 10 et 2000 caractères.',
      });
    }

    const existing = await queryOne(
      'SELECT id, user_id, status, appeal_status FROM applications WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );

    if (!existing) {
      return res.status(404).json({ error: 'Candidature introuvable.' });
    }
    if (existing.status !== 'Refusée') {
      return res.status(400).json({
        error: 'Seule une candidature refusée peut faire l’objet d’une contestation.',
      });
    }
    if (existing.appeal_status && existing.appeal_status !== 'none') {
      return res.status(400).json({
        error: 'Une contestation a déjà été envoyée pour cette candidature.',
      });
    }

    await execSql(
      `UPDATE applications
       SET appeal_message = ?, appeal_status = 'pending'
       WHERE id = ? AND user_id = ?`,
      [appealMessage, id, req.user.id]
    );

    const updated = await queryOne(
      `SELECT ${APPLICATION_SELECT_BASE},
              CASE WHEN status IN ('Acceptée', 'Refusée') THEN total_score ELSE NULL END AS total_score,
              appeal_message, COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply,
              created_at
       FROM applications
       WHERE id = ? AND user_id = ?`,
      [id, req.user.id]
    );

    sendDiscordWebhook('applications', {
      title: `Contestation de candidature #${id}`,
      color: 0xf59e0b,
      fields: [
        { name: 'Membre', value: req.user.pseudo, inline: true },
        { name: 'Message', value: appealMessage.slice(0, 900), inline: false },
      ],
    });

    res.json({
      message: 'Votre contestation a bien été envoyée à l’équipe d’administration.',
      application: updated,
    });
  })
);

router.post(
  '/api/applications',
  requireUser,
  requireNotSuspended,
  asyncHandler(async (req, res) => {
    const position = typeof req.body?.position === 'string' ? req.body.position.trim() : '';
    const ageRaw = req.body?.age;
    const age = ageRaw !== undefined && ageRaw !== '' ? Number(ageRaw) : null;
    const discord = typeof req.body?.discord === 'string' ? req.body.discord.trim() : '';
    const hasMicrophone =
      typeof req.body?.has_microphone === 'string' ? req.body.has_microphone.trim() : '';
    const availability = typeof req.body?.availability === 'string' ? req.body.availability.trim() : '';
    const wasStaffBefore =
      typeof req.body?.was_staff_before === 'string' ? req.body.was_staff_before.trim() : '';
    const experience = typeof req.body?.experience === 'string' ? req.body.experience.trim() : '';

    if (!position || position.length > 80) {
      return res.status(400).json({ error: 'Veuillez sélectionner un poste valide.' });
    }
    const matchingOffer = await queryOne(
      'SELECT id, is_open FROM recruitment_offers WHERE LOWER(title) = LOWER(?)',
      [position]
    );
    if (matchingOffer && !matchingOffer.is_open) {
      return res.status(403).json({
        error: `Les candidatures pour le poste « ${position} » sont actuellement fermées.`,
      });
    }
    const eligibility = await evaluateApplicationEligibility(req.user.id, position);
    if (!eligibility.eligible) {
      return res.status(409).json({
        error: eligibility.message,
        eligibility,
      });
    }
    if (age === null || !Number.isInteger(age) || age < 13 || age > 99) {
      return res.status(400).json({ error: 'Veuillez indiquer un âge valide (entre 13 et 99 ans).' });
    }
    if (!discord || discord.length < 2 || discord.length > 64) {
      return res.status(400).json({ error: 'Veuillez indiquer votre identifiant Discord.' });
    }
    if (hasMicrophone !== 'Oui' && hasMicrophone !== 'Non') {
      return res
        .status(400)
        .json({ error: 'Veuillez indiquer si vous possédez un microphone fonctionnel (Oui ou Non).' });
    }
    if (!availability || availability.length < 2 || availability.length > 500) {
      return res.status(400).json({ error: 'Veuillez préciser vos disponibilités.' });
    }
    if (wasStaffBefore !== 'Oui' && wasStaffBefore !== 'Non') {
      return res
        .status(400)
        .json({ error: 'Veuillez indiquer si vous avez déjà été staff sur un serveur (Oui ou Non).' });
    }
    if (!experience || experience.length < 3 || experience.length > 2000) {
      return res.status(400).json({
        error:
          'Veuillez détailler votre expérience staff (ou indiquer « Aucune expérience » si vous débutez).',
      });
    }

    const questionValues = [];
    for (let i = 0; i < QUESTION_KEYS.length; i += 1) {
      const qKey = QUESTION_KEYS[i];
      const val = typeof req.body?.[qKey] === 'string' ? req.body[qKey].trim() : '';
      if (!val || val.length < 10 || val.length > 2000) {
        return res.status(400).json({
          error: `Veuillez répondre à la question ${i + 1} (entre 10 et 2000 caractères).`,
        });
      }
      questionValues.push(val);
    }

    const placeholders = QUESTION_KEYS.map(() => '?').join(', ');
    const result = await execSql(
      `INSERT INTO applications (
         user_id, pseudo, email, position, age, discord, has_microphone, was_staff_before,
         availability, experience, why_aetheria, motivation, ${QUESTION_COLUMNS_SQL}, status
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${placeholders}, 'En attente')`,
      [
        req.user.id,
        req.user.pseudo,
        req.user.email,
        position,
        age,
        discord,
        hasMicrophone,
        wasStaffBefore,
        availability.slice(0, 500),
        experience.slice(0, 2000),
        questionValues[4],
        questionValues[0],
        ...questionValues,
      ]
    );

    const created = await queryOne(
      `SELECT ${APPLICATION_SELECT_BASE},
              appeal_message, COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply,
              created_at
       FROM applications
       WHERE id = ?`,
      [result.insertId]
    );

    sendDiscordWebhook('applications', {
      title: `Nouvelle candidature #${created.id}`,
      color: 0xd97706,
      fields: [
        { name: 'Candidat', value: req.user.pseudo, inline: true },
        { name: 'Poste', value: position, inline: true },
        { name: 'Discord', value: discord, inline: true },
      ],
    });

    res.status(201).json({
      message: 'Votre candidature a bien été enregistrée.',
      application: created,
    });
  })
);

// --- Player Ticket Routes ---
router.get(
  '/api/tickets',
  requireUser,
  asyncHandler(async (req, res) => {
    const rows = await queryAll(
      `SELECT t.*,
              tr.rating AS rating,
              COALESCE(tr.comment, '') AS rating_comment,
              tr.created_at AS rated_at,
              COALESCE(tr.staff_name, '') AS rated_staff_name,
              (SELECT COUNT(*) FROM ticket_messages tm WHERE tm.ticket_id = t.id) AS messages_count,
              (SELECT tm.sender_role FROM ticket_messages tm WHERE tm.ticket_id = t.id ORDER BY tm.created_at DESC, tm.id DESC LIMIT 1) AS last_sender_role
       FROM tickets t
       LEFT JOIN ticket_ratings tr ON tr.ticket_id = t.id
       WHERE t.user_id = ?
       ORDER BY CASE WHEN t.status = 'Fermé' THEN 1 ELSE 0 END ASC, t.updated_at DESC, t.id DESC`,
      [req.user.id]
    );
    res.json({
      tickets: rows.map((row) => ({
        ...row,
        rating: row.rating === null || row.rating === undefined ? null : Number(row.rating),
        rating_dismissed: Boolean(row.rating_dismissed),
      })),
    });
  })
);

router.get(
  '/api/tickets/:id',
  requireUser,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant de ticket invalide.' });
    }
    const ticket = await getTicketWithMessages(id);
    if (!ticket || Number(ticket.user_id) !== Number(req.user.id)) {
      return res.status(404).json({ error: 'Ticket introuvable.' });
    }
    res.json({ ticket });
  })
);

router.post(
  '/api/tickets',
  requireUser,
  requireNotSuspended,
  contactRateLimiter,
  asyncHandler(async (req, res) => {
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

    if (!category || category.length > 80) {
      return res.status(400).json({ error: 'Veuillez choisir une catégorie.' });
    }
    if (subject.length < 3 || subject.length > 150) {
      return res.status(400).json({ error: 'Le sujet doit contenir entre 3 et 150 caractères.' });
    }
    if (message.length < 10 || message.length > 5000) {
      return res.status(400).json({ error: 'Le message doit contenir entre 10 et 5000 caractères.' });
    }

    const createdId = await withTransaction(async (conn) => {
      const info = await execSql(
        `INSERT INTO tickets (user_id, pseudo, email, category, subject, status)
         VALUES (?, ?, ?, ?, ?, 'Ouvert')`,
        [req.user.id, req.user.pseudo, req.user.email, category, subject],
        conn
      );

      const ticketId = info.insertId;
      await execSql(
        `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
         VALUES (?, 'player', ?, ?)`,
        [ticketId, req.user.pseudo, message],
        conn
      );

      await execSql(
        `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
         VALUES (?, 'admin', 'Système automatique — Nocturna', ?)`,
        [
          ticketId,
          `Bonjour ${req.user.pseudo}, votre ticket #${ticketId} a bien été enregistré. Votre ticket sera traité sous 24 heures par un membre de notre équipe.`,
        ],
        conn
      );

      return ticketId;
    });

    const createdTicket = await getTicketWithMessages(createdId);

    sendDiscordWebhook('tickets', {
      title: `Nouveau ticket #${createdId}`,
      color: 0x0ea5e9,
      fields: [
        { name: 'Membre', value: req.user.pseudo, inline: true },
        { name: 'Catégorie', value: category, inline: true },
        { name: 'Sujet', value: subject, inline: false },
        { name: 'Message', value: message.slice(0, 700), inline: false },
      ],
    });

    res.status(201).json({
      message: `Ticket #${createdId} créé avec succès.`,
      ticket: createdTicket,
    });
  })
);

router.post(
  '/api/tickets/:id/messages',
  requireUser,
  requireNotSuspended,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant de ticket invalide.' });
    }
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (message.length < 2 || message.length > 5000) {
      return res.status(400).json({ error: 'Votre message doit contenir entre 2 et 5000 caractères.' });
    }

    const existing = await queryOne(
      'SELECT * FROM tickets WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );
    if (!existing) {
      return res.status(404).json({ error: 'Ticket introuvable.' });
    }
    if (existing.status === 'Fermé') {
      return res.status(400).json({ error: 'Ce ticket est clôturé et ne peut plus recevoir de réponse.' });
    }

    await withTransaction(async (conn) => {
      await execSql(
        `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
         VALUES (?, 'player', ?, ?)`,
        [id, req.user.pseudo, message],
        conn
      );
      await execSql(
        `UPDATE tickets
         SET status = 'Ouvert',
             auto_close_at = NULL,
             closed_at = NULL,
             updated_at = UTC_TIMESTAMP()
         WHERE id = ?`,
        [id],
        conn
      );
    });

    const updated = await getTicketWithMessages(id);

    sendDiscordWebhook('tickets', {
      title: `Nouvelle réponse membre — Ticket #${id}`,
      color: 0x0ea5e9,
      fields: [
        { name: 'Membre', value: req.user.pseudo, inline: true },
        { name: 'Sujet', value: existing.subject, inline: true },
        { name: 'Message', value: message.slice(0, 700), inline: false },
      ],
    });

    res.json({ message: 'Réponse envoyée.', ticket: updated });
  })
);

router.post(
  '/api/tickets/:id/close',
  requireUser,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant de ticket invalide.' });
    }

    const existing = await queryOne(
      'SELECT * FROM tickets WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );
    if (!existing) {
      return res.status(404).json({ error: 'Ticket introuvable.' });
    }

    let resolvedAdminId = existing.handled_by_admin_id || null;
    let resolvedAdminName = existing.handled_by_admin_name || '';
    if (!resolvedAdminId && !resolvedAdminName) {
      const lastStaffMsg = await queryOne(
        `SELECT admin_id, sender_name
         FROM ticket_messages
         WHERE ticket_id = ?
           AND sender_role = 'admin'
           AND sender_name NOT LIKE 'Système automatique%'
         ORDER BY id DESC
         LIMIT 1`,
        [id]
      );
      if (lastStaffMsg) {
        resolvedAdminId = lastStaffMsg.admin_id || null;
        resolvedAdminName = String(lastStaffMsg.sender_name || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
      }
    }

    await withTransaction(async (conn) => {
      if (existing.status !== 'Fermé') {
        await execSql(
          `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
           VALUES (?, 'admin', 'Système automatique — Nocturna', ?)`,
          [id, `${req.user.pseudo} a clôturé ce ticket.`],
          conn
        );
      }
      await execSql(
        `UPDATE tickets
         SET status = 'Fermé',
             handled_by_admin_id = COALESCE(handled_by_admin_id, ?),
             handled_by_admin_name = CASE WHEN handled_by_admin_name != '' THEN handled_by_admin_name ELSE ? END,
             closing_initiated_by = CASE WHEN closing_initiated_by != '' THEN closing_initiated_by ELSE ? END,
             auto_close_at = NULL,
             closed_at = COALESCE(closed_at, UTC_TIMESTAMP()),
             rating_expires_at = COALESCE(rating_expires_at, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 8 HOUR)),
             rating_dismissed = CASE WHEN status != 'Fermé' THEN 0 ELSE rating_dismissed END,
             updated_at = UTC_TIMESTAMP()
         WHERE id = ?`,
        [resolvedAdminId, resolvedAdminName, req.user.pseudo, id],
        conn
      );
    });

    const updated = await getTicketWithMessages(id);
    res.json({
      message: `Ticket #${id} clôturé.`,
      ticket: updated,
    });
  })
);

router.post(
  '/api/tickets/:id/rate',
  requireUser,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant de ticket invalide.' });
    }

    const rating = Number(req.body?.rating);
    const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';
    if (!Number.isInteger(rating) || rating < 0 || rating > 5) {
      return res.status(400).json({ error: 'La note doit être comprise entre 0 et 5.' });
    }
    if (comment.length > 500) {
      return res.status(400).json({ error: 'Le commentaire ne doit pas dépasser 500 caractères.' });
    }

    const existing = await queryOne(
      'SELECT * FROM tickets WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );
    if (!existing) {
      return res.status(404).json({ error: 'Ticket introuvable.' });
    }

    const alreadyRated = await queryOne('SELECT id FROM ticket_ratings WHERE ticket_id = ?', [id]);
    if (alreadyRated) {
      return res.status(400).json({ error: 'Vous avez déjà évalué ce ticket.' });
    }
    if (existing.rating_dismissed) {
      return res.status(400).json({ error: 'Vous avez choisi de ne pas évaluer ce ticket.' });
    }
    if (existing.rating_expires_at) {
      const expiresMs = parseDbDateMs(existing.rating_expires_at);
      if (expiresMs !== null && expiresMs <= Date.now()) {
        return res.status(400).json({ error: 'Le délai de 8 heures pour évaluer ce ticket est expiré.' });
      }
    }

    let staffAdminId = existing.handled_by_admin_id || null;
    let staffName = existing.handled_by_admin_name || '';

    if (!staffAdminId) {
      const lastStaffMsg = await queryOne(
        `SELECT admin_id, sender_name
         FROM ticket_messages
         WHERE ticket_id = ?
           AND sender_role = 'admin'
           AND sender_name NOT LIKE 'Système automatique%'
         ORDER BY id DESC
         LIMIT 1`,
        [id]
      );
      if (lastStaffMsg) {
        staffAdminId = lastStaffMsg.admin_id || null;
        staffName = String(lastStaffMsg.sender_name || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
      }
    }

    if (!staffAdminId && !staffName) {
      return res.status(400).json({
        error: 'Un membre du staff doit d’abord répondre à ce ticket avant de pouvoir l’évaluer.',
      });
    }

    if (staffAdminId && !staffName) {
      const adminRow = await queryOne('SELECT name FROM admins WHERE id = ?', [staffAdminId]);
      staffName = adminRow?.name || 'Staff Nocturna';
    }

    await withTransaction(async (conn) => {
      await execSql(
        `INSERT INTO ticket_ratings (ticket_id, staff_admin_id, staff_name, user_id, player_pseudo, rating, comment)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, staffAdminId, staffName, req.user.id, req.user.pseudo, rating, comment],
        conn
      );

      await execSql(
        `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
         VALUES (?, 'admin', 'Système automatique — Nocturna', ?)`,
        [id, `${req.user.pseudo} a attribué une note de ${rating}/5 au support (${staffName}).`],
        conn
      );

      await execSql(
        `UPDATE tickets
         SET status = 'Fermé',
             auto_close_at = NULL,
             closed_at = COALESCE(closed_at, UTC_TIMESTAMP()),
             rating_expires_at = NULL,
             rating_dismissed = 0,
             updated_at = UTC_TIMESTAMP()
         WHERE id = ?`,
        [id],
        conn
      );
    });

    sendDiscordWebhook('tickets', {
      title: `Évaluation ticket #${id} — ${rating}/5`,
      color: rating >= 4 ? 0x10b981 : rating >= 2 ? 0xd97706 : 0xf43f5e,
      fields: [
        { name: 'Staff évalué', value: staffName || 'Staff', inline: true },
        { name: 'Membre', value: req.user.pseudo, inline: true },
        { name: 'Note', value: `${rating} / 5`, inline: true },
        ...(comment ? [{ name: 'Commentaire', value: comment, inline: false }] : []),
      ],
    });

    const updated = await getTicketWithMessages(id);
    res.json({
      message: `Merci pour votre note (${rating}/5).`,
      ticket: updated,
    });
  })
);

router.post(
  '/api/tickets/:id/dismiss-rating',
  requireUser,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant de ticket invalide.' });
    }

    const existing = await queryOne(
      'SELECT * FROM tickets WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );
    if (!existing) {
      return res.status(404).json({ error: 'Ticket introuvable.' });
    }

    const alreadyRated = await queryOne('SELECT id FROM ticket_ratings WHERE ticket_id = ?', [id]);
    if (alreadyRated) {
      return res.status(400).json({ error: 'Ce ticket a déjà été évalué.' });
    }

    await execSql(
      `UPDATE tickets
       SET rating_dismissed = 1,
           updated_at = UTC_TIMESTAMP()
       WHERE id = ?`,
      [id]
    );

    const updated = await getTicketWithMessages(id);
    res.json({
      message: 'Évaluation ignorée.',
      ticket: updated,
    });
  })
);

export default router;
