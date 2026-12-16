import crypto from 'node:crypto';
import express from 'express';
import {
  queryAll,
  queryOne,
  execSql,
  withTransaction,
  toMysqlDatetime,
  pingMysql,
} from '../db.mjs';
import { ensureDatabaseReady, getDbStatus } from '../bootstrap.mjs';
import {
  getMysqlErrors,
  getMysqlErrorStats,
  clearMysqlErrors,
} from '../mysqlErrorLogger.mjs';
import {
  asyncHandler,
  hashPassword,
  isValidEmail,
  QUESTION_KEYS,
  APPLICATION_SELECT_BASE,
  buildAllPermissions,
  normalizePermissions,
  sanitizeRoleNameHtml,
  formatRoleRow,
  requireAdmin,
  requireAdminAllowOfflineDb,
  requirePermission,
  requireAnyPermission,
  adminHasPermission,
  recordAdminLog,
  isValidDiscordWebhookUrl,
  getDiscordWebhookSettings,
  postDiscordWebhookPayload,
  getAllRecruitmentOffers,
  syncAllExpiredSanctions,
} from '../helpers.mjs';
import { listPublicTeamMembers, getTicketWithMessages } from './playerPortalRoutes.mjs';
import { broadcastCommunityEvent } from './communityRoutes.mjs';

const router = express.Router();

function getAdminActor(req) {
  const id = Number.isInteger(Number(req.admin?.id)) ? Number(req.admin.id) : null;
  const name = String(req.admin?.name || req.admin?.email || 'Staff').trim().slice(0, 80);
  return { id, name };
}

function sanitizeAvatarUrl(raw) {
  if (typeof raw !== 'string') return { ok: true, value: '' };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: '' };
  if (trimmed.length > 1000) {
    return { ok: false, error: "L'URL de la photo est trop longue (max 1000 caractères)." };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        ok: false,
        error: 'La photo doit être une URL valide commençant par https:// ou http://.',
      };
    }
    return { ok: true, value: trimmed };
  } catch {
    return {
      ok: false,
      error: 'La photo doit être une URL valide commençant par https:// ou http://.',
    };
  }
}

// =====================================================================
// 1. Applications Administration (/api/applications & /api/admin/applications)
// =====================================================================
const APPLICATION_SCORE_MAX_POINTS = Object.fromEntries(
  QUESTION_KEYS.map((key) => [key, 5])
);
const SCORE_PASS_THRESHOLD = 70;

function parseAndComputeApplicationScores(rawScores) {
  if (!rawScores || typeof rawScores !== 'object' || Array.isArray(rawScores)) {
    return { error: 'Format de notation invalide.' };
  }

  const sanitizedScores = {};
  let totalScore = 0;

  for (const [key, maxPoints] of Object.entries(APPLICATION_SCORE_MAX_POINTS)) {
    const rawVal = rawScores[key];
    const numericVal = typeof rawVal === 'number' ? rawVal : Number(rawVal);
    if (!Number.isInteger(numericVal) || numericVal < 0 || numericVal > maxPoints) {
      return {
        error: `La note pour le critère « ${key} » doit être un entier compris entre 0 et ${maxPoints}.`,
      };
    }
    sanitizedScores[key] = numericVal;
    totalScore += numericVal;
  }

  return {
    scoresJson: JSON.stringify(sanitizedScores),
    totalScore: Math.max(0, Math.min(100, totalScore)),
  };
}

const listAllApplicationsHandler = asyncHandler(async (_req, res) => {
  const rows = await queryAll(
    `SELECT ${APPLICATION_SELECT_BASE}, scores_json, total_score,
            appeal_message, COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply,
            created_at
     FROM applications
     ORDER BY created_at DESC, id DESC`
  );
  res.json({ applications: rows });
});

const updateApplicationStatusHandler = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant de candidature invalide.' });
  }

  const existing = await queryOne('SELECT * FROM applications WHERE id = ?', [id]);
  if (!existing) {
    return res.status(404).json({ error: 'Candidature introuvable.' });
  }

  const hasStatusPayload = req.body?.status !== undefined;
  const hasScoresPayload = req.body?.scores !== undefined;

  if (!hasStatusPayload && !hasScoresPayload) {
    return res.status(400).json({ error: 'Aucune modification à enregistrer.' });
  }

  let nextStatus = existing.status;
  let nextRefusalReason = existing.refusal_reason ?? null;
  let nextScoresJson = existing.scores_json ?? null;
  let nextTotalScore = existing.total_score ?? null;

  if (hasScoresPayload) {
    const parsedScores = parseAndComputeApplicationScores(req.body.scores);
    if (parsedScores.error) {
      return res.status(400).json({ error: parsedScores.error });
    }
    nextScoresJson = parsedScores.scoresJson;
    nextTotalScore = parsedScores.totalScore;
  }

  if (hasStatusPayload) {
    const status = typeof req.body.status === 'string' ? req.body.status.trim() : '';
    const allowedStatuses = ['En attente', 'Acceptée', 'Refusée'];
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ error: 'Statut non autorisé.' });
    }

    if (status === 'Acceptée') {
      if (nextTotalScore === null || nextTotalScore === undefined) {
        return res.status(400).json({
          error: 'Veuillez évaluer les 20 questions (score /100) avant de valider la décision.',
        });
      }
      if (Number(nextTotalScore) < SCORE_PASS_THRESHOLD) {
        return res.status(400).json({
          error: `Action bloquée : un score d'au moins 70/100 est requis pour accepter une candidature (score actuel : ${nextTotalScore}/100).`,
        });
      }
    }

    if (status === 'Refusée') {
      if (nextTotalScore === null || nextTotalScore === undefined) {
        return res.status(400).json({
          error: 'Veuillez évaluer les 20 questions (score /100) avant de valider le refus.',
        });
      }
      if (Number(nextTotalScore) >= SCORE_PASS_THRESHOLD) {
        return res.status(400).json({
          error: `Action bloquée : impossible de refuser une candidature dont le score est supérieur ou égal à 70/100 (${nextTotalScore}/100).`,
        });
      }
      const reason =
        typeof req.body?.refusal_reason === 'string' ? req.body.refusal_reason.trim() : '';
      if (reason.length < 3 || reason.length > 1000) {
        return res.status(400).json({
          error: 'Veuillez saisir un motif de refus (entre 3 et 1000 caractères).',
        });
      }
      nextRefusalReason = reason;
    } else {
      nextRefusalReason = null;
    }

    nextStatus = status;
  }

  let nextReviewedAt = existing.reviewed_at ? toMysqlDatetime(existing.reviewed_at) : null;
  if (hasStatusPayload) {
    nextReviewedAt = nextStatus === 'En attente' ? null : toMysqlDatetime(new Date());
  }

  await execSql(
    `UPDATE applications
     SET status = ?, refusal_reason = ?, scores_json = ?, total_score = ?, reviewed_at = ?
     WHERE id = ?`,
    [nextStatus, nextRefusalReason, nextScoresJson, nextTotalScore, nextReviewedAt, id]
  );

  const updated = await queryOne(
    `SELECT ${APPLICATION_SELECT_BASE}, scores_json, total_score,
            appeal_message, COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply,
            created_at
     FROM applications
     WHERE id = ?`,
    [id]
  );

  let message = 'Modifications enregistrées.';
  if (hasStatusPayload && hasScoresPayload) {
    message = `Évaluation et statut « ${nextStatus} » enregistrés.`;
  } else if (hasStatusPayload) {
    message =
      nextStatus === 'Refusée'
        ? 'Candidature refusée et enregistrée.'
        : nextStatus === 'Acceptée'
          ? 'Candidature acceptée et enregistrée.'
          : 'Statut repassé à « En attente ».';
  } else if (hasScoresPayload) {
    message = `Évaluation enregistrée (${nextTotalScore} / 100).`;
  }

  await recordAdminLog(
    req,
    'applications',
    `Candidature #${id} (${existing.pseudo}) : ${message}`,
    `Poste : ${existing.position}${nextTotalScore !== null && nextTotalScore !== undefined ? ` · Score : ${nextTotalScore}/100` : ''}`
  );

  res.json({ message, application: updated });
});

const handleAcceptAppeal = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant de candidature invalide.' });
  }

  const appealReply =
    typeof req.body?.appeal_reply === 'string' ? req.body.appeal_reply.trim() : '';
  if (appealReply.length < 3 || appealReply.length > 2000) {
    return res.status(400).json({
      error: 'Le message de réponse doit contenir entre 3 et 2000 caractères.',
    });
  }

  const existing = await queryOne('SELECT * FROM applications WHERE id = ?', [id]);
  if (!existing) {
    return res.status(404).json({ error: 'Candidature introuvable.' });
  }
  if (!existing.appeal_message || existing.appeal_status !== 'pending') {
    return res.status(400).json({ error: 'Aucune contestation en attente pour ce dossier.' });
  }

  await execSql(
    `UPDATE applications
     SET appeal_status = 'accepted', appeal_reply = ?, status = 'En attente', reviewed_at = NULL
     WHERE id = ?`,
    [appealReply, id]
  );

  const updated = await queryOne(
    `SELECT ${APPLICATION_SELECT_BASE}, scores_json, total_score,
            appeal_message, COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply,
            created_at
     FROM applications
     WHERE id = ?`,
    [id]
  );

  await recordAdminLog(
    req,
    'applications',
    `Contestation acceptée sur candidature #${id} (${existing.pseudo})`,
    `Poste : ${existing.position}`
  );

  res.json({
    message: 'Contestation acceptée et dossier repassé en attente.',
    application: updated,
  });
});

const handleRejectAppeal = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant de candidature invalide.' });
  }

  const appealReply =
    typeof req.body?.appeal_reply === 'string' ? req.body.appeal_reply.trim() : '';
  if (appealReply.length < 3 || appealReply.length > 2000) {
    return res.status(400).json({
      error: 'Le message de réponse doit contenir entre 3 et 2000 caractères.',
    });
  }

  const existing = await queryOne('SELECT * FROM applications WHERE id = ?', [id]);
  if (!existing) {
    return res.status(404).json({ error: 'Candidature introuvable.' });
  }
  if (!existing.appeal_message || existing.appeal_status !== 'pending') {
    return res.status(400).json({ error: 'Aucune contestation en attente pour ce dossier.' });
  }

  await execSql(
    `UPDATE applications
     SET appeal_status = 'rejected', appeal_reply = ?, status = 'Refusée', reviewed_at = UTC_TIMESTAMP()
     WHERE id = ?`,
    [appealReply, id]
  );

  const updated = await queryOne(
    `SELECT ${APPLICATION_SELECT_BASE}, scores_json, total_score,
            appeal_message, COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply,
            created_at
     FROM applications
     WHERE id = ?`,
    [id]
  );

  await recordAdminLog(
    req,
    'applications',
    `Contestation refusée sur candidature #${id} (${existing.pseudo})`,
    `Poste : ${existing.position}`
  );

  res.json({
    message: 'Contestation refusée et statut maintenu à Refusée.',
    application: updated,
  });
});

const deleteApplicationHandler = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant invalide.' });
  }
  const existing = await queryOne('SELECT id, pseudo, position FROM applications WHERE id = ?', [id]);
  if (!existing) {
    return res.status(404).json({ error: 'Candidature introuvable.' });
  }
  await execSql('DELETE FROM applications WHERE id = ?', [id]);
  await recordAdminLog(
    req,
    'applications',
    `Candidature #${id} (${existing.pseudo}) supprimée`,
    `Poste : ${existing.position}`
  );
  res.json({ message: 'Candidature supprimée.' });
});

router.get('/api/applications', requireAdmin, requirePermission('apps_view'), listAllApplicationsHandler);
router.patch('/api/applications/:id', requireAdmin, requirePermission('apps_review'), updateApplicationStatusHandler);
router.post('/api/applications/:id/accept-appeal', requireAdmin, requirePermission('apps_review'), handleAcceptAppeal);
router.post('/api/applications/:id/reject-appeal', requireAdmin, requirePermission('apps_review'), handleRejectAppeal);
router.delete('/api/applications/:id', requireAdmin, requirePermission('apps_delete'), deleteApplicationHandler);

router.get('/api/admin/applications', requireAdmin, requirePermission('apps_view'), listAllApplicationsHandler);
router.patch('/api/admin/applications/:id', requireAdmin, requirePermission('apps_review'), updateApplicationStatusHandler);
router.post('/api/admin/applications/:id/accept-appeal', requireAdmin, requirePermission('apps_review'), handleAcceptAppeal);
router.post('/api/admin/applications/:id/reject-appeal', requireAdmin, requirePermission('apps_review'), handleRejectAppeal);
router.delete('/api/admin/applications/:id', requireAdmin, requirePermission('apps_delete'), deleteApplicationHandler);

// =====================================================================
// 2. Tickets & Macros Administration
// =====================================================================
const listAllTicketsAdminHandler = asyncHandler(async (_req, res) => {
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
     ORDER BY CASE WHEN t.status = 'Fermé' THEN 1 ELSE 0 END ASC, t.updated_at DESC, t.id DESC`
  );
  res.json({
    tickets: rows.map((row) => ({
      ...row,
      rating: row.rating === null || row.rating === undefined ? null : Number(row.rating),
      rating_dismissed: Boolean(row.rating_dismissed),
    })),
  });
});

const getTicketAdminHandler = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant de ticket invalide.' });
  }
  const ticket = await getTicketWithMessages(id);
  if (!ticket) {
    return res.status(404).json({ error: 'Ticket introuvable.' });
  }
  res.json({ ticket });
});

const replyTicketAdminHandler = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const closeAfter = Boolean(req.body?.closeAfter);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant de ticket invalide.' });
  }
  if (closeAfter && !adminHasPermission(req.admin, 'tickets_close')) {
    return res.status(403).json({
      error: `Votre rôle « ${req.admin.role_name} » peut répondre mais ne permet pas de fermer un ticket.`,
    });
  }
  if (message.length < 2 || message.length > 5000) {
    return res.status(400).json({ error: 'La réponse doit contenir entre 2 et 5000 caractères.' });
  }

  const existing = await queryOne('SELECT * FROM tickets WHERE id = ?', [id]);
  if (!existing) {
    return res.status(404).json({ error: 'Ticket introuvable.' });
  }

  const nextStatus = closeAfter ? 'Fermé' : 'En cours';
  const senderLabel = `${req.admin.name} (${req.admin.role_name})`;

  await withTransaction(async (conn) => {
    await execSql(
      `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, admin_id, message)
       VALUES (?, 'admin', ?, ?, ?)`,
      [id, senderLabel, req.admin.id, message],
      conn
    );

    if (nextStatus === 'Fermé') {
      await execSql(
        `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
         VALUES (?, 'admin', 'Système automatique — Nocturna', ?)`,
        [id, `${req.admin.name} a clôturé ce ticket.`],
        conn
      );
      await execSql(
        `UPDATE tickets
         SET status = 'Fermé',
             handled_by_admin_id = ?,
             handled_by_admin_name = ?,
             closing_initiated_by = ?,
             auto_close_at = NULL,
             closed_at = UTC_TIMESTAMP(),
             rating_expires_at = COALESCE(rating_expires_at, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 8 HOUR)),
             rating_dismissed = CASE WHEN status != 'Fermé' THEN 0 ELSE rating_dismissed END,
             updated_at = UTC_TIMESTAMP()
         WHERE id = ?`,
        [req.admin.id, req.admin.name, req.admin.name, id],
        conn
      );
    } else {
      await execSql(
        `UPDATE tickets
         SET status = 'En cours',
             handled_by_admin_id = ?,
             handled_by_admin_name = ?,
             auto_close_at = NULL,
             closed_at = NULL,
             rating_expires_at = NULL,
             rating_dismissed = 0,
             updated_at = UTC_TIMESTAMP()
         WHERE id = ?`,
        [req.admin.id, req.admin.name, id],
        conn
      );
    }
  });

  await recordAdminLog(
    req,
    'tickets',
    closeAfter
      ? `Réponse envoyée et ticket #${id} clôturé (${existing.pseudo})`
      : `Réponse envoyée sur le ticket #${id} (${existing.pseudo})`,
    `Sujet : ${existing.subject}`
  );
  const updated = await getTicketWithMessages(id);
  res.json({
    message: closeAfter ? 'Réponse envoyée et ticket clôturé.' : 'Réponse envoyée sur le ticket.',
    ticket: updated,
  });
});

const updateTicketStatusAdminHandler = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
  const allowedStatuses = ['Ouvert', 'En cours', 'Répondu', 'Fermé'];

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant de ticket invalide.' });
  }
  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ error: 'Statut de ticket non autorisé.' });
  }

  const existing = await queryOne('SELECT * FROM tickets WHERE id = ?', [id]);
  if (!existing) {
    return res.status(404).json({ error: 'Ticket introuvable.' });
  }

  const involvesClosing = status === 'Fermé' || existing.status === 'Fermé';
  if (involvesClosing && !adminHasPermission(req.admin, 'tickets_close')) {
    return res.status(403).json({
      error: `Votre rôle « ${req.admin.role_name} » ne dispose pas de la permission pour fermer ou rouvrir un ticket.`,
    });
  }
  if (
    !involvesClosing &&
    !adminHasPermission(req.admin, 'tickets_reply') &&
    !adminHasPermission(req.admin, 'tickets_close')
  ) {
    return res.status(403).json({
      error: `Votre rôle « ${req.admin.role_name} » ne permet pas de modifier le statut d'un ticket.`,
    });
  }

  await withTransaction(async (conn) => {
    if (status === 'Fermé') {
      if (existing.status !== 'Fermé') {
        await execSql(
          `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
           VALUES (?, 'admin', 'Système automatique — Nocturna', ?)`,
          [id, `${req.admin.name} a clôturé ce ticket.`],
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
        [req.admin.id, req.admin.name, req.admin.name, id],
        conn
      );
    } else {
      await execSql(
        `UPDATE tickets
         SET status = ?,
             handled_by_admin_id = CASE WHEN ? IN ('En cours', 'Répondu') THEN COALESCE(handled_by_admin_id, ?) ELSE handled_by_admin_id END,
             handled_by_admin_name = CASE WHEN ? IN ('En cours', 'Répondu') AND handled_by_admin_name = '' THEN ? ELSE handled_by_admin_name END,
             auto_close_at = NULL,
             closed_at = NULL,
             rating_expires_at = NULL,
             rating_dismissed = 0,
             updated_at = UTC_TIMESTAMP()
         WHERE id = ?`,
        [status, status, req.admin.id, status, req.admin.name, id],
        conn
      );
    }
  });

  await recordAdminLog(
    req,
    'tickets',
    `Statut du ticket #${id} (${existing.pseudo}) passé à « ${status} »`,
    `Sujet : ${existing.subject}`
  );
  const updated = await getTicketWithMessages(id);
  res.json({
    message: `Statut du ticket mis à jour (« ${status} »).`,
    ticket: updated,
  });
});

const deleteTicketAdminHandler = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant invalide.' });
  }
  const existing = await queryOne('SELECT id, pseudo, subject FROM tickets WHERE id = ?', [id]);
  if (!existing) {
    return res.status(404).json({ error: 'Ticket introuvable.' });
  }
  await execSql('DELETE FROM tickets WHERE id = ?', [id]);
  await recordAdminLog(
    req,
    'tickets',
    `Ticket #${id} (${existing.pseudo}) supprimé`,
    `Sujet : ${existing.subject}`
  );
  res.json({ message: `Ticket #${id} supprimé.` });
});

router.get('/api/admin/tickets', requireAdmin, requirePermission('tickets_view'), listAllTicketsAdminHandler);
router.get('/api/admin/tickets/:id', requireAdmin, requirePermission('tickets_view'), getTicketAdminHandler);
router.post('/api/admin/tickets/:id/reply', requireAdmin, requirePermission('tickets_reply'), replyTicketAdminHandler);
router.patch('/api/admin/tickets/:id/status', requireAdmin, requireAnyPermission('tickets_reply', 'tickets_close'), updateTicketStatusAdminHandler);
router.delete('/api/admin/tickets/:id', requireAdmin, requirePermission('tickets_delete'), deleteTicketAdminHandler);

async function listTicketMacros() {
  return queryAll(
    `SELECT id, title, category, content, created_by_name, sort_order, created_at, updated_at
     FROM ticket_macros
     ORDER BY sort_order ASC, id ASC`
  );
}

router.get(
  '/api/admin/ticket-macros',
  requireAdmin,
  requireAnyPermission('tickets_view', 'tickets_reply'),
  asyncHandler(async (_req, res) => {
    res.json({ macros: await listTicketMacros() });
  })
);

router.post(
  '/api/admin/ticket-macros',
  requireAdmin,
  requirePermission('tickets_reply'),
  asyncHandler(async (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const category =
      typeof req.body?.category === 'string' && req.body.category.trim()
        ? req.body.category.trim().slice(0, 40)
        : 'Général';
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';

    if (title.length < 2 || title.length > 80) {
      return res.status(400).json({ error: 'Le titre du modèle doit contenir entre 2 et 80 caractères.' });
    }
    if (content.length < 5 || content.length > 4000) {
      return res.status(400).json({ error: 'Le contenu du modèle doit contenir entre 5 et 4000 caractères.' });
    }

    const nextRow = await queryOne(
      'SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM ticket_macros'
    );
    const nextOrder = Number(nextRow?.next_order || 1);
    const actor = getAdminActor(req);

    await execSql(
      `INSERT INTO ticket_macros (title, category, content, created_by_name, sort_order)
       VALUES (?, ?, ?, ?, ?)`,
      [title, category, content, actor.name, nextOrder]
    );

    await recordAdminLog(req, 'tickets', `Modèle rapide créé : « ${title} »`, `Catégorie : ${category}`);
    res.status(201).json({
      message: `Modèle rapide « ${title} » ajouté.`,
      macros: await listTicketMacros(),
    });
  })
);

router.patch(
  '/api/admin/ticket-macros/:id',
  requireAdmin,
  requirePermission('tickets_reply'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant de modèle invalide.' });
    }
    const existing = await queryOne('SELECT * FROM ticket_macros WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Modèle rapide introuvable.' });
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : existing.title;
    const category =
      typeof req.body?.category === 'string' && req.body.category.trim()
        ? req.body.category.trim().slice(0, 40)
        : existing.category;
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : existing.content;

    if (title.length < 2 || title.length > 80) {
      return res.status(400).json({ error: 'Le titre du modèle doit contenir entre 2 et 80 caractères.' });
    }
    if (content.length < 5 || content.length > 4000) {
      return res.status(400).json({ error: 'Le contenu du modèle doit contenir entre 5 et 4000 caractères.' });
    }

    await execSql(
      `UPDATE ticket_macros
       SET title = ?, category = ?, content = ?, updated_at = UTC_TIMESTAMP()
       WHERE id = ?`,
      [title, category, content, id]
    );

    await recordAdminLog(req, 'tickets', `Modèle rapide modifié : « ${title} »`);
    res.json({
      message: `Modèle « ${title} » mis à jour.`,
      macros: await listTicketMacros(),
    });
  })
);

router.delete(
  '/api/admin/ticket-macros/:id',
  requireAdmin,
  requirePermission('tickets_reply'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant de modèle invalide.' });
    }
    const existing = await queryOne('SELECT * FROM ticket_macros WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Modèle rapide introuvable.' });
    }
    await execSql('DELETE FROM ticket_macros WHERE id = ?', [id]);
    await recordAdminLog(req, 'tickets', `Modèle rapide supprimé : « ${existing.title} »`);
    res.json({
      message: `Modèle « ${existing.title} » supprimé.`,
      macros: await listTicketMacros(),
    });
  })
);

// =====================================================================
// 3. Recruitment Offers Administration
// =====================================================================
router.get(
  '/api/admin/offers',
  requireAdmin,
  requirePermission('offers_manage'),
  asyncHandler(async (_req, res) => {
    res.json({ offers: await getAllRecruitmentOffers() });
  })
);

router.post(
  '/api/admin/offers/toggle-all',
  requireAdmin,
  requirePermission('offers_manage'),
  asyncHandler(async (req, res) => {
    const isOpen = req.body?.is_open ? 1 : 0;
    await execSql('UPDATE recruitment_offers SET is_open = ?', [isOpen]);
    await recordAdminLog(
      req,
      'offers',
      isOpen ? 'Toutes les candidatures ouvertes' : 'Toutes les candidatures fermées'
    );
    res.json({
      message: isOpen
        ? 'Toutes les candidatures ont été ouvertes.'
        : 'Toutes les candidatures ont été fermées.',
      offers: await getAllRecruitmentOffers(),
    });
  })
);

router.post(
  '/api/admin/offers',
  requireAdmin,
  requirePermission('offers_manage'),
  asyncHandler(async (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const department = typeof req.body?.department === 'string' ? req.body.department.trim() : '';
    const commitment = typeof req.body?.commitment === 'string' ? req.body.commitment.trim() : '';
    const slots = typeof req.body?.slots === 'string' ? req.body.slots.trim() : '';
    const summary =
      typeof req.body?.summary === 'string' && req.body.summary.trim()
        ? req.body.summary.trim()
        : `Poste de ${title} au sein de l'équipe Nocturna.`;
    const isOpen = req.body?.is_open === false ? 0 : 1;

    if (title.length < 2 || title.length > 80) {
      return res.status(400).json({ error: 'Le nom du poste doit contenir entre 2 et 80 caractères.' });
    }
    if (department.length < 2 || department.length > 80) {
      return res.status(400).json({ error: 'Le pôle/département est requis.' });
    }
    if (commitment.length > 80) {
      return res.status(400).json({ error: 'Le champ disponibilités ne doit pas dépasser 80 caractères.' });
    }
    if (slots.length < 1 || slots.length > 60) {
      return res.status(400).json({ error: 'Veuillez indiquer le nombre de places.' });
    }

    const baseSlug =
      title
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'poste';
    let candidateId = baseSlug;
    let suffix = 2;
    while (await queryOne('SELECT id FROM recruitment_offers WHERE id = ?', [candidateId])) {
      candidateId = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const maxSort = await queryOne(
      'SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM recruitment_offers'
    );
    await execSql(
      `INSERT INTO recruitment_offers (id, title, department, commitment, slots, summary, requirements_json, is_open, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, '[]', ?, ?)`,
      [
        candidateId,
        title,
        department,
        commitment,
        slots,
        summary,
        isOpen,
        Number(maxSort?.max_sort || 0) + 1,
      ]
    );

    await recordAdminLog(req, 'offers', `Poste « ${title} » créé`, `Pôle : ${department}`);
    res.status(201).json({
      message: `Poste « ${title} » ajouté.`,
      offers: await getAllRecruitmentOffers(),
    });
  })
);

router.patch(
  '/api/admin/offers/:id',
  requireAdmin,
  requirePermission('offers_manage'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = await queryOne('SELECT * FROM recruitment_offers WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Poste introuvable.' });
    }

    const title =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim()
        : existing.title;
    const department =
      typeof req.body?.department === 'string' && req.body.department.trim()
        ? req.body.department.trim()
        : existing.department;
    const commitment =
      typeof req.body?.commitment === 'string'
        ? req.body.commitment.trim().slice(0, 80)
        : existing.commitment;
    const slots =
      typeof req.body?.slots === 'string' && req.body.slots.trim()
        ? req.body.slots.trim()
        : existing.slots;
    const isOpen =
      typeof req.body?.is_open === 'boolean' ? (req.body.is_open ? 1 : 0) : existing.is_open;

    await execSql(
      `UPDATE recruitment_offers
       SET title = ?, department = ?, commitment = ?, slots = ?, is_open = ?
       WHERE id = ?`,
      [title, department, commitment, slots, isOpen, id]
    );

    await recordAdminLog(
      req,
      'offers',
      typeof req.body?.is_open === 'boolean'
        ? isOpen
          ? `Poste « ${title} » ouvert`
          : `Poste « ${title} » fermé`
        : `Poste « ${title} » modifié`,
      `Pôle : ${department} · Places : ${slots}`
    );

    res.json({
      message:
        typeof req.body?.is_open === 'boolean'
          ? isOpen
            ? `Recrutement ouvert pour « ${title} ».`
            : `Recrutement fermé pour « ${title} ».`
          : `Poste « ${title} » mis à jour.`,
      offers: await getAllRecruitmentOffers(),
    });
  })
);

router.delete(
  '/api/admin/offers/:id',
  requireAdmin,
  requirePermission('offers_manage'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = await queryOne(
      'SELECT id, title, department FROM recruitment_offers WHERE id = ?',
      [id]
    );
    if (!existing) {
      return res.status(404).json({ error: 'Poste introuvable.' });
    }
    await execSql('DELETE FROM recruitment_offers WHERE id = ?', [id]);
    await recordAdminLog(req, 'offers', `Poste « ${existing.title} » supprimé`, `Pôle : ${existing.department}`);
    res.json({
      message: 'Poste supprimé.',
      offers: await getAllRecruitmentOffers(),
    });
  })
);

// =====================================================================
// 4. Roles, Staff Accounts & Per-Salon Role Permissions
// =====================================================================
const ALLOWED_ROLE_COLORS = ['amber', 'sky', 'emerald', 'rose', 'zinc'];

async function listRolesAndStaff() {
  const userCountRows = await queryAll(
    `SELECT COALESCE(NULLIF(TRIM(role_id), ''), 'membre') AS role_id, COUNT(*) AS count
     FROM users
     GROUP BY COALESCE(NULLIF(TRIM(role_id), ''), 'membre')`
  );
  const userCountMap = new Map(userCountRows.map((r) => [r.role_id, Number(r.count || 0)]));

  const roleRows = await queryAll('SELECT * FROM staff_roles ORDER BY sort_order ASC, name ASC');
  const roles = roleRows.map((row) => ({
    ...formatRoleRow(row),
    users_count: userCountMap.get(row.id) || 0,
  }));

  const staffRows = await queryAll(
    `SELECT a.id, a.name, a.email, a.specialty, COALESCE(a.show_on_team, 1) AS show_on_team,
            a.role_id, a.created_at,
            r.name AS role_name, r.color AS role_color, r.name_html AS role_name_html,
            r.is_founder AS is_founder
     FROM admins a
     LEFT JOIN staff_roles r ON r.id = a.role_id
     ORDER BY COALESCE(r.sort_order, 99) ASC, a.id ASC`
  );

  const staff = staffRows.map((row) => ({
    id: row.id,
    name: row.name || 'Staff Nocturna',
    email: row.email,
    specialty: row.specialty || '',
    show_on_team: Boolean(row.show_on_team),
    role_id: row.role_id,
    role_name: row.role_name || 'Helper',
    role_color: row.role_color || 'zinc',
    role_name_html: typeof row.role_name_html === 'string' ? row.role_name_html : '',
    is_founder: Boolean(row.is_founder),
    created_at: row.created_at,
  }));

  return { roles, staff };
}

router.get(
  '/api/admin/roles',
  requireAdmin,
  requirePermission('roles_manage'),
  asyncHandler(async (_req, res) => {
    res.json(await listRolesAndStaff());
  })
);

router.post(
  '/api/admin/roles',
  requireAdmin,
  requirePermission('roles_manage'),
  asyncHandler(async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const colorRaw =
      typeof req.body?.color === 'string' ? req.body.color.trim().toLowerCase() : 'amber';
    const color = ALLOWED_ROLE_COLORS.includes(colorRaw) ? colorRaw : 'amber';
    const htmlCheck = sanitizeRoleNameHtml(req.body?.name_html);
    const permissions = normalizePermissions(req.body?.permissions, false);

    if (name.length < 2 || name.length > 40) {
      return res.status(400).json({ error: 'Le nom du rôle doit contenir entre 2 et 40 caractères.' });
    }
    if (!htmlCheck.ok) {
      return res.status(400).json({ error: htmlCheck.error });
    }

    const duplicate = await queryOne('SELECT id FROM staff_roles WHERE LOWER(name) = LOWER(?)', [name]);
    if (duplicate) {
      return res.status(400).json({ error: `Le rôle « ${name} » existe déjà.` });
    }

    const baseSlug =
      name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'role';
    let roleId = baseSlug;
    let suffix = 2;
    while (await queryOne('SELECT id FROM staff_roles WHERE id = ?', [roleId])) {
      roleId = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const maxSort = await queryOne('SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM staff_roles');
    await execSql(
      `INSERT INTO staff_roles (id, name, color, name_html, permissions_json, is_founder, is_system, sort_order)
       VALUES (?, ?, ?, ?, ?, 0, 0, ?)`,
      [roleId, name, color, htmlCheck.value, JSON.stringify(permissions), Number(maxSort?.max_sort || 0) + 1]
    );

    // Seed default salon permissions for the newly created role
    await execSql(
      `INSERT IGNORE INTO social_channel_role_permissions (channel_id, role_id, can_view, can_send)
       SELECT id, ?, 1, 1 FROM social_channels`,
      [roleId]
    );

    await recordAdminLog(req, 'roles', `Groupe « ${name} » créé`);

    res.status(201).json({
      message: `Rôle « ${name} » créé avec ses permissions.`,
      ...(await listRolesAndStaff()),
    });
  })
);

router.patch(
  '/api/admin/roles/:id',
  requireAdmin,
  requirePermission('roles_manage'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = await queryOne('SELECT * FROM staff_roles WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Rôle introuvable.' });
    }

    const nextName =
      typeof req.body?.name === 'string' && req.body.name.trim()
        ? req.body.name.trim()
        : existing.name;
    if (nextName.length < 2 || nextName.length > 40) {
      return res.status(400).json({ error: 'Le nom du rôle doit contenir entre 2 et 40 caractères.' });
    }

    const duplicate = await queryOne(
      'SELECT id FROM staff_roles WHERE LOWER(name) = LOWER(?) AND id != ?',
      [nextName, id]
    );
    if (duplicate) {
      return res.status(400).json({ error: `Un autre rôle porte déjà le nom « ${nextName} ».` });
    }

    let nextNameHtml = typeof existing.name_html === 'string' ? existing.name_html : '';
    if (req.body?.name_html !== undefined) {
      const htmlCheck = sanitizeRoleNameHtml(req.body.name_html);
      if (!htmlCheck.ok) {
        return res.status(400).json({ error: htmlCheck.error });
      }
      nextNameHtml = htmlCheck.value;
    }

    const colorRaw =
      typeof req.body?.color === 'string' ? req.body.color.trim().toLowerCase() : existing.color;
    const nextColor = ALLOWED_ROLE_COLORS.includes(colorRaw) ? colorRaw : existing.color;
    const isFounder = Boolean(existing.is_founder);
    const isMemberGroup = existing.id === 'membre';
    const nextPermissions = isMemberGroup
      ? buildAllPermissions(false)
      : req.body?.permissions !== undefined
        ? normalizePermissions(req.body.permissions, isFounder)
        : normalizePermissions(existing.permissions_json, isFounder);

    await execSql(
      `UPDATE staff_roles
       SET name = ?, color = ?, name_html = ?, permissions_json = ?
       WHERE id = ?`,
      [nextName, nextColor, nextNameHtml, JSON.stringify(nextPermissions), id]
    );

    await recordAdminLog(req, 'roles', `Groupe « ${nextName} » modifié`);

    res.json({
      message: `Rôle « ${nextName} » mis à jour.`,
      ...(await listRolesAndStaff()),
    });
  })
);

router.delete(
  '/api/admin/roles/:id',
  requireAdmin,
  requirePermission('roles_manage'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = await queryOne('SELECT * FROM staff_roles WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Rôle introuvable.' });
    }
    if (existing.is_founder || existing.is_system) {
      return res.status(400).json({
        error: `Le rôle système « ${existing.name} » ne peut pas être supprimé.`,
      });
    }
    const assignedCount = await queryOne('SELECT COUNT(*) AS count FROM admins WHERE role_id = ?', [id]);
    if (assignedCount && Number(assignedCount.count) > 0) {
      return res.status(400).json({
        error: 'Réassignez les membres staff utilisant ce rôle avant de le supprimer.',
      });
    }
    const assignedPlayersCount = await queryOne(
      'SELECT COUNT(*) AS count FROM users WHERE role_id = ?',
      [id]
    );
    if (assignedPlayersCount && Number(assignedPlayersCount.count) > 0) {
      return res.status(400).json({
        error: 'Réassignez les joueurs utilisant ce groupe avant de le supprimer.',
      });
    }

    await execSql('DELETE FROM staff_roles WHERE id = ?', [id]);
    await recordAdminLog(req, 'roles', `Groupe « ${existing.name} » supprimé`);
    res.json({
      message: `Rôle « ${existing.name} » supprimé.`,
      ...(await listRolesAndStaff()),
    });
  })
);

router.post(
  '/api/admin/staff',
  requireAdmin,
  requirePermission('roles_manage'),
  asyncHandler(async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const roleId = typeof req.body?.role_id === 'string' ? req.body.role_id.trim() : '';
    const specialty =
      typeof req.body?.specialty === 'string' ? req.body.specialty.trim().slice(0, 120) : '';
    const showOnTeam = req.body?.show_on_team === false ? 0 : 1;

    if (name.length < 2 || name.length > 50) {
      return res.status(400).json({ error: 'Le nom staff doit contenir entre 2 et 50 caractères.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Adresse e-mail staff invalide.' });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' });
    }

    const roleRow = await queryOne('SELECT id, name FROM staff_roles WHERE id = ?', [roleId]);
    if (!roleRow) {
      return res.status(400).json({ error: 'Veuillez sélectionner un rôle valide.' });
    }

    const existingEmail = await queryOne('SELECT id FROM admins WHERE LOWER(email) = ?', [email]);
    if (existingEmail) {
      return res.status(400).json({ error: 'Un compte staff utilise déjà cet e-mail.' });
    }

    await execSql(
      'INSERT INTO admins (email, password_hash, name, role_id, specialty, show_on_team) VALUES (?, ?, ?, ?, ?, ?)',
      [email, hashPassword(password), name, roleRow.id, specialty, showOnTeam]
    );

    await recordAdminLog(req, 'staff', `Compte staff « ${name} » créé`, `Groupe : ${roleRow.name}`);

    res.status(201).json({
      message: `Compte staff « ${name} » créé dans le groupe ${roleRow.name}.`,
      ...(await listRolesAndStaff()),
    });
  })
);

router.patch(
  '/api/admin/staff/:id',
  requireAdmin,
  requirePermission('roles_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant staff invalide.' });
    }

    const existing = await queryOne('SELECT * FROM admins WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Compte staff introuvable.' });
    }

    const nextName =
      typeof req.body?.name === 'string' && req.body.name.trim()
        ? req.body.name.trim()
        : existing.name;
    if (nextName.length < 2 || nextName.length > 50) {
      return res.status(400).json({ error: 'Le nom staff doit contenir entre 2 et 50 caractères.' });
    }

    const nextEmail =
      typeof req.body?.email === 'string' && req.body.email.trim()
        ? req.body.email.trim().toLowerCase()
        : existing.email;
    if (!isValidEmail(nextEmail)) {
      return res.status(400).json({ error: 'Adresse e-mail invalide.' });
    }
    const duplicateEmail = await queryOne(
      'SELECT id FROM admins WHERE LOWER(email) = ? AND id != ?',
      [nextEmail, id]
    );
    if (duplicateEmail) {
      return res.status(400).json({ error: 'Un autre compte staff utilise déjà cet e-mail.' });
    }

    const nextSpecialty =
      typeof req.body?.specialty === 'string'
        ? req.body.specialty.trim().slice(0, 120)
        : existing.specialty || '';
    const nextShowOnTeam =
      typeof req.body?.show_on_team === 'boolean'
        ? req.body.show_on_team
          ? 1
          : 0
        : existing.show_on_team ?? 1;

    const nextRoleId =
      typeof req.body?.role_id === 'string' && req.body.role_id.trim()
        ? req.body.role_id.trim()
        : existing.role_id;
    const targetRole = await queryOne('SELECT * FROM staff_roles WHERE id = ?', [nextRoleId]);
    if (!targetRole) {
      return res.status(400).json({ error: 'Rôle cible introuvable.' });
    }

    const currentRole = await queryOne('SELECT * FROM staff_roles WHERE id = ?', [existing.role_id]);
    if (currentRole?.is_founder && !targetRole.is_founder) {
      if (req.admin.id === existing.id) {
        return res.status(400).json({ error: 'Vous ne pouvez pas retirer votre propre rôle Fondateur.' });
      }
      const founderCount = await queryOne(
        `SELECT COUNT(*) AS count
         FROM admins a
         JOIN staff_roles r ON r.id = a.role_id
         WHERE r.is_founder = 1`
      );
      if (!founderCount || Number(founderCount.count) <= 1) {
        return res.status(400).json({
          error: 'Impossible de rétrograder le dernier Fondateur du serveur.',
        });
      }
    }

    const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    if (newPassword) {
      if (newPassword.length < 6 || newPassword.length > 128) {
        return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' });
      }
      await execSql(
        'UPDATE admins SET name = ?, email = ?, role_id = ?, specialty = ?, show_on_team = ?, password_hash = ? WHERE id = ?',
        [nextName, nextEmail, targetRole.id, nextSpecialty, nextShowOnTeam, hashPassword(newPassword), id]
      );
    } else {
      await execSql(
        'UPDATE admins SET name = ?, email = ?, role_id = ?, specialty = ?, show_on_team = ? WHERE id = ?',
        [nextName, nextEmail, targetRole.id, nextSpecialty, nextShowOnTeam, id]
      );
    }

    await recordAdminLog(
      req,
      'staff',
      `Compte staff « ${nextName} » modifié`,
      `Groupe : ${targetRole.name}${newPassword ? ' · Mot de passe modifié' : ''}`
    );

    res.json({
      message: `Membre « ${nextName} » mis à jour (${targetRole.name}).`,
      ...(await listRolesAndStaff()),
    });
  })
);

router.delete(
  '/api/admin/staff/:id',
  requireAdmin,
  requirePermission('roles_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant staff invalide.' });
    }
    if (req.admin.id === id) {
      return res.status(400).json({ error: 'Vous ne pouvez pas supprimer votre propre compte connecté.' });
    }

    const existing = await queryOne('SELECT * FROM admins WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Compte staff introuvable.' });
    }

    const role = await queryOne('SELECT is_founder FROM staff_roles WHERE id = ?', [existing.role_id]);
    if (role?.is_founder) {
      const founderCount = await queryOne(
        `SELECT COUNT(*) AS count
         FROM admins a
         JOIN staff_roles r ON r.id = a.role_id
         WHERE r.is_founder = 1`
      );
      if (!founderCount || Number(founderCount.count) <= 1) {
        return res.status(400).json({ error: 'Impossible de supprimer le dernier Fondateur.' });
      }
    }

    await execSql("DELETE FROM sessions WHERE user_id = ? AND role = 'admin'", [id]);
    await execSql('DELETE FROM admins WHERE id = ?', [id]);

    await recordAdminLog(req, 'staff', `Compte staff « ${existing.name || existing.email} » supprimé`);

    res.json({
      message: `Compte staff « ${existing.name || existing.email} » supprimé.`,
      ...(await listRolesAndStaff()),
    });
  })
);

// --- Per-Salon Role Permissions Matrix ---
async function buildChannelPermissionsPayload() {
  const channels = await queryAll(
    `SELECT id, category, name, description, channel_type, is_horror,
            COALESCE(is_closed, 0) AS is_closed, sort_order
     FROM social_channels
     ORDER BY sort_order ASC`
  );
  const roleRows = await queryAll('SELECT * FROM staff_roles ORDER BY sort_order ASC, name ASC');
  const permRows = await queryAll(
    'SELECT channel_id, role_id, can_view, can_send FROM social_channel_role_permissions'
  );
  const permMap = new Map(permRows.map((p) => [`${p.channel_id}::${p.role_id}`, p]));

  const normalizedPermissions = [];
  for (const ch of channels) {
    for (const r of roleRows) {
      const isFounder = Boolean(r.is_founder);
      const found = permMap.get(`${ch.id}::${r.id}`);
      const canView = isFounder ? true : found ? Boolean(found.can_view) : true;
      const canSend = isFounder ? true : found ? canView && Boolean(found.can_send) : true;
      normalizedPermissions.push({
        channel_id: ch.id,
        role_id: r.id,
        can_view: canView,
        can_send: canSend,
      });
    }
  }

  return {
    channels: channels.map((c) => ({
      ...c,
      is_horror: Boolean(c.is_horror),
      is_closed: Boolean(c.is_closed),
    })),
    roles: roleRows.map((r) => formatRoleRow(r)),
    permissions: normalizedPermissions,
  };
}

router.get(
  '/api/admin/channel-permissions',
  requireAdmin,
  requireAnyPermission('roles_manage', 'channels_manage'),
  asyncHandler(async (_req, res) => {
    res.json(await buildChannelPermissionsPayload());
  })
);

router.put(
  '/api/admin/channel-permissions',
  requireAdmin,
  requireAnyPermission('roles_manage', 'channels_manage'),
  asyncHandler(async (req, res) => {
    const entries = Array.isArray(req.body?.permissions) ? req.body.permissions : null;
    if (!entries || entries.length === 0) {
      return res.status(400).json({ error: 'Liste de permissions de salons invalide.' });
    }

    const channelRows = await queryAll('SELECT id FROM social_channels');
    const roleRows = await queryAll('SELECT id, is_founder FROM staff_roles');
    const validChannels = new Set(channelRows.map((c) => c.id));
    const roleFounderMap = new Map(roleRows.map((r) => [r.id, Boolean(r.is_founder)]));

    await withTransaction(async (conn) => {
      for (const item of entries) {
        const channelId = typeof item?.channel_id === 'string' ? item.channel_id.trim() : '';
        const roleId = typeof item?.role_id === 'string' ? item.role_id.trim() : '';
        if (!validChannels.has(channelId) || !roleFounderMap.has(roleId)) continue;

        const isFounder = Boolean(roleFounderMap.get(roleId));
        const canView = isFounder ? true : Boolean(item.can_view);
        const canSend = isFounder ? true : canView && Boolean(item.can_send);

        await execSql(
          `INSERT INTO social_channel_role_permissions (channel_id, role_id, can_view, can_send)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             can_view = VALUES(can_view),
             can_send = VALUES(can_send),
             updated_at = UTC_TIMESTAMP()`,
          [channelId, roleId, canView ? 1 : 0, canSend ? 1 : 0],
          conn
        );
      }
    });

    await recordAdminLog(
      req,
      'roles',
      'Permissions des salons mises à jour',
      `${entries.length} règle(s) salon × rôle enregistrée(s)`
    );
    broadcastCommunityEvent('channel:permissions', { updated: true });

    res.json({
      message: 'Permissions des salons enregistrées avec succès.',
      ...(await buildChannelPermissionsPayload()),
    });
  })
);

// =====================================================================
// 5. Public Team Cards Manager
// =====================================================================
async function listAdminTeamPayload() {
  const roleRows = await queryAll(
    'SELECT id, name, color, name_html, is_founder, is_system, sort_order, permissions_json FROM staff_roles ORDER BY sort_order ASC, name ASC'
  );
  return {
    members: await listPublicTeamMembers(),
    roles: roleRows.map(formatRoleRow),
  };
}

router.get(
  '/api/admin/team',
  requireAdmin,
  requireAnyPermission('team_manage', 'team_add', 'team_edit', 'team_delete'),
  asyncHandler(async (_req, res) => {
    res.json(await listAdminTeamPayload());
  })
);

router.post(
  '/api/admin/team',
  requireAdmin,
  requireAnyPermission('team_manage', 'team_add'),
  asyncHandler(async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const roleId = typeof req.body?.role_id === 'string' ? req.body.role_id.trim() : '';
    const specialty =
      typeof req.body?.specialty === 'string' ? req.body.specialty.trim().slice(0, 120) : '';
    const avatarCheck = sanitizeAvatarUrl(req.body?.avatar_url);

    if (name.length < 2 || name.length > 50) {
      return res.status(400).json({ error: 'Le nom doit contenir entre 2 et 50 caractères.' });
    }
    const roleRow = await queryOne('SELECT id, name FROM staff_roles WHERE id = ?', [roleId]);
    if (!roleRow) {
      return res.status(400).json({ error: 'Veuillez sélectionner un rôle valide.' });
    }
    if (!avatarCheck.ok) {
      return res.status(400).json({ error: avatarCheck.error });
    }

    const maxSort = await queryOne('SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM team_members');
    await execSql(
      `INSERT INTO team_members (name, role_id, specialty, avatar_url, sort_order)
       VALUES (?, ?, ?, ?, ?)`,
      [name, roleRow.id, specialty, avatarCheck.value, Number(maxSort?.max_sort || 0) + 1]
    );

    await recordAdminLog(req, 'team', `Membre « ${name} » ajouté à la page Équipe`, `Groupe : ${roleRow.name}`);

    res.status(201).json({
      message: `Membre « ${name} » ajouté à la page Équipe.`,
      ...(await listAdminTeamPayload()),
    });
  })
);

router.patch(
  '/api/admin/team/:id',
  requireAdmin,
  requireAnyPermission('team_manage', 'team_edit'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant membre invalide.' });
    }
    const existing = await queryOne('SELECT * FROM team_members WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Membre introuvable.' });
    }

    const nextName =
      typeof req.body?.name === 'string' && req.body.name.trim()
        ? req.body.name.trim()
        : existing.name;
    if (nextName.length < 2 || nextName.length > 50) {
      return res.status(400).json({ error: 'Le nom doit contenir entre 2 et 50 caractères.' });
    }

    const nextRoleId =
      typeof req.body?.role_id === 'string' && req.body.role_id.trim()
        ? req.body.role_id.trim()
        : existing.role_id;
    const roleRow = await queryOne('SELECT id, name FROM staff_roles WHERE id = ?', [nextRoleId]);
    if (!roleRow) {
      return res.status(400).json({ error: 'Rôle introuvable.' });
    }

    const nextSpecialty =
      typeof req.body?.specialty === 'string'
        ? req.body.specialty.trim().slice(0, 120)
        : existing.specialty || '';

    let nextAvatarUrl = existing.avatar_url || '';
    if (req.body?.avatar_url !== undefined) {
      const avatarCheck = sanitizeAvatarUrl(req.body.avatar_url);
      if (!avatarCheck.ok) {
        return res.status(400).json({ error: avatarCheck.error });
      }
      nextAvatarUrl = avatarCheck.value;
    }

    await execSql(
      `UPDATE team_members
       SET name = ?, role_id = ?, specialty = ?, avatar_url = ?
       WHERE id = ?`,
      [nextName, roleRow.id, nextSpecialty, nextAvatarUrl, id]
    );

    await recordAdminLog(req, 'team', `Fiche équipe « ${nextName} » modifiée`, `Groupe : ${roleRow.name}`);

    res.json({
      message: `Membre « ${nextName} » mis à jour.`,
      ...(await listAdminTeamPayload()),
    });
  })
);

router.delete(
  '/api/admin/team/:id',
  requireAdmin,
  requireAnyPermission('team_manage', 'team_delete'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant membre invalide.' });
    }
    const existing = await queryOne('SELECT id, name FROM team_members WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Membre introuvable.' });
    }
    await execSql('DELETE FROM team_members WHERE id = ?', [id]);
    await recordAdminLog(req, 'team', `Membre « ${existing.name} » retiré de la page Équipe`);
    res.json({
      message: 'Membre retiré de la page Équipe.',
      ...(await listAdminTeamPayload()),
    });
  })
);

// =====================================================================
// 6. Dynamic Rules (Public + Admin CRUD)
// =====================================================================
function slugifyRuleId(text, prefix = 'item') {
  const base = String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || prefix}-${suffix}`;
}

async function touchRulesMeta(actor, conn = null) {
  await execSql(
    `INSERT INTO rules_meta (id, updated_at, updated_by_id, updated_by_name)
     VALUES (1, UTC_TIMESTAMP(), ?, ?)
     ON DUPLICATE KEY UPDATE
       updated_at = VALUES(updated_at),
       updated_by_id = VALUES(updated_by_id),
       updated_by_name = VALUES(updated_by_name)`,
    [actor.id, actor.name],
    conn
  );
}

async function listRulesPayload() {
  const sectionRows = await queryAll(
    `SELECT
       s.id, s.title, s.subtitle, s.sort_order, s.updated_at,
       COALESCE(a.name, s.updated_by_name) AS updated_by_name,
       COALESCE(r.name, '') AS updated_by_role_name,
       COALESCE(r.name_html, '') AS updated_by_role_html
     FROM rule_sections s
     LEFT JOIN admins a ON a.id = s.updated_by_id
     LEFT JOIN staff_roles r ON r.id = a.role_id
     ORDER BY s.sort_order ASC, s.id ASC`
  );

  const ruleRows = await queryAll(
    `SELECT
       i.id, i.section_id, i.title, i.short_desc, i.details, i.sanction, i.sort_order, i.updated_at,
       COALESCE(a.name, i.updated_by_name) AS updated_by_name,
       COALESCE(r.name, '') AS updated_by_role_name,
       COALESCE(r.name_html, '') AS updated_by_role_html
     FROM rule_items i
     LEFT JOIN admins a ON a.id = i.updated_by_id
     LEFT JOIN staff_roles r ON r.id = a.role_id
     ORDER BY i.sort_order ASC, i.id ASC`
  );

  const rulesBySection = new Map();
  for (const row of ruleRows) {
    if (!rulesBySection.has(row.section_id)) {
      rulesBySection.set(row.section_id, []);
    }
    rulesBySection.get(row.section_id).push({
      id: row.id,
      section_id: row.section_id,
      title: row.title,
      shortDesc: row.short_desc,
      details: row.details,
      sanction: row.sanction,
      sort_order: row.sort_order,
      updated_at: row.updated_at,
      updated_by_name: row.updated_by_name,
      updated_by_role_name: row.updated_by_role_name,
      updated_by_role_html: row.updated_by_role_html,
    });
  }

  const categories = sectionRows.map((s, idx) => ({
    id: s.id,
    index: String(idx + 1).padStart(2, '0'),
    title: s.title,
    subtitle: s.subtitle,
    sort_order: s.sort_order,
    updated_at: s.updated_at,
    updated_by_name: s.updated_by_name,
    updated_by_role_name: s.updated_by_role_name,
    updated_by_role_html: s.updated_by_role_html,
    rules: rulesBySection.get(s.id) || [],
  }));

  const metaRow = await queryOne(
    `SELECT
       m.updated_at,
       COALESCE(a.name, m.updated_by_name) AS updated_by_name,
       COALESCE(r.name, '') AS updated_by_role_name,
       COALESCE(r.name_html, '') AS updated_by_role_html
     FROM rules_meta m
     LEFT JOIN admins a ON a.id = m.updated_by_id
     LEFT JOIN staff_roles r ON r.id = a.role_id
     WHERE m.id = 1`
  );

  return {
    categories,
    last_modified: metaRow
      ? {
          updated_at: metaRow.updated_at,
          updated_by_name: metaRow.updated_by_name,
          updated_by_role_name: metaRow.updated_by_role_name,
          updated_by_role_html: metaRow.updated_by_role_html,
        }
      : null,
  };
}

router.get(
  '/api/rules',
  asyncHandler(async (_req, res) => {
    res.json(await listRulesPayload());
  })
);

router.get(
  '/api/admin/rules',
  requireAdmin,
  requirePermission('rules_manage'),
  asyncHandler(async (_req, res) => {
    res.json(await listRulesPayload());
  })
);

router.post(
  '/api/admin/rules/sections',
  requireAdmin,
  requirePermission('rules_manage'),
  asyncHandler(async (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const subtitle = typeof req.body?.subtitle === 'string' ? req.body.subtitle.trim() : '';

    if (title.length < 2 || title.length > 80) {
      return res
        .status(400)
        .json({ error: 'Le titre de la section doit contenir entre 2 et 80 caractères.' });
    }
    if (subtitle.length > 260) {
      return res
        .status(400)
        .json({ error: 'La description de la section ne doit pas dépasser 260 caractères.' });
    }

    const maxOrder = await queryOne('SELECT COALESCE(MAX(sort_order), 0) AS m FROM rule_sections');
    const nextOrder = Number(maxOrder?.m || 0) + 1;
    const id = slugifyRuleId(title, 'section');
    const actor = getAdminActor(req);

    await execSql(
      `INSERT INTO rule_sections (id, title, subtitle, sort_order, updated_at, updated_by_id, updated_by_name)
       VALUES (?, ?, ?, ?, UTC_TIMESTAMP(), ?, ?)`,
      [id, title, subtitle, nextOrder, actor.id, actor.name]
    );
    await touchRulesMeta(actor);
    await recordAdminLog(req, 'rules', `Section « ${title} » créée`);

    res.status(201).json({
      message: `Section « ${title} » créée.`,
      created_id: id,
      ...(await listRulesPayload()),
    });
  })
);

router.patch(
  '/api/admin/rules/sections/:id',
  requireAdmin,
  requirePermission('rules_manage'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = await queryOne('SELECT * FROM rule_sections WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Section introuvable.' });
    }

    const actor = getAdminActor(req);
    const move = req.body?.move;
    if (move === 'up' || move === 'down') {
      const all = await queryAll('SELECT id FROM rule_sections ORDER BY sort_order ASC, id ASC');
      const idx = all.findIndex((s) => s.id === id);
      const swapIdx = move === 'up' ? idx - 1 : idx + 1;
      if (idx !== -1 && swapIdx >= 0 && swapIdx < all.length) {
        const reordered = all.map((s) => s.id);
        [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
        await withTransaction(async (conn) => {
          for (let i = 0; i < reordered.length; i += 1) {
            await execSql(
              'UPDATE rule_sections SET sort_order = ? WHERE id = ?',
              [i + 1, reordered[i]],
              conn
            );
          }
          await touchRulesMeta(actor, conn);
        });
      }
      return res.json({
        message: 'Ordre des sections mis à jour.',
        ...(await listRulesPayload()),
      });
    }

    const nextTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : existing.title;
    const nextSubtitle =
      typeof req.body?.subtitle === 'string' ? req.body.subtitle.trim() : existing.subtitle;

    if (nextTitle.length < 2 || nextTitle.length > 80) {
      return res
        .status(400)
        .json({ error: 'Le titre de la section doit contenir entre 2 et 80 caractères.' });
    }
    if (nextSubtitle.length > 260) {
      return res
        .status(400)
        .json({ error: 'La description de la section ne doit pas dépasser 260 caractères.' });
    }

    await execSql(
      `UPDATE rule_sections
       SET title = ?, subtitle = ?, updated_at = UTC_TIMESTAMP(), updated_by_id = ?, updated_by_name = ?
       WHERE id = ?`,
      [nextTitle, nextSubtitle, actor.id, actor.name, id]
    );
    await touchRulesMeta(actor);
    await recordAdminLog(req, 'rules', `Section « ${nextTitle} » modifiée`);

    res.json({
      message: `Section « ${nextTitle} » mise à jour.`,
      ...(await listRulesPayload()),
    });
  })
);

router.delete(
  '/api/admin/rules/sections/:id',
  requireAdmin,
  requirePermission('rules_manage'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = await queryOne('SELECT id, title FROM rule_sections WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Section introuvable.' });
    }
    const actor = getAdminActor(req);
    await withTransaction(async (conn) => {
      await execSql('DELETE FROM rule_items WHERE section_id = ?', [id], conn);
      await execSql('DELETE FROM rule_sections WHERE id = ?', [id], conn);
      const remaining = await queryAll(
        'SELECT id FROM rule_sections ORDER BY sort_order ASC, id ASC',
        [],
        conn
      );
      for (let i = 0; i < remaining.length; i += 1) {
        await execSql(
          'UPDATE rule_sections SET sort_order = ? WHERE id = ?',
          [i + 1, remaining[i].id],
          conn
        );
      }
      await touchRulesMeta(actor, conn);
    });
    await recordAdminLog(req, 'rules', `Section « ${existing.title} » supprimée`);

    res.json({
      message: `Section « ${existing.title} » supprimée.`,
      ...(await listRulesPayload()),
    });
  })
);

router.post(
  '/api/admin/rules/items',
  requireAdmin,
  requirePermission('rules_manage'),
  asyncHandler(async (req, res) => {
    const sectionId = typeof req.body?.section_id === 'string' ? req.body.section_id.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const shortDesc = typeof req.body?.shortDesc === 'string' ? req.body.shortDesc.trim() : '';
    const details = typeof req.body?.details === 'string' ? req.body.details.trim() : '';
    const sanction = typeof req.body?.sanction === 'string' ? req.body.sanction.trim() : '';

    const section = await queryOne('SELECT id FROM rule_sections WHERE id = ?', [sectionId]);
    if (!section) {
      return res.status(400).json({ error: 'Section cible introuvable.' });
    }
    if (title.length < 2 || title.length > 140) {
      return res
        .status(400)
        .json({ error: 'Le titre de la règle doit contenir entre 2 et 140 caractères.' });
    }
    if (shortDesc.length > 300) {
      return res
        .status(400)
        .json({ error: 'Le résumé court ne doit pas dépasser 300 caractères.' });
    }
    if (details.length < 2 || details.length > 4000) {
      return res
        .status(400)
        .json({ error: 'Le détail de la règle doit contenir entre 2 et 4000 caractères.' });
    }
    if (sanction.length > 500) {
      return res.status(400).json({ error: 'La sanction ne doit pas dépasser 500 caractères.' });
    }

    const maxOrder = await queryOne(
      'SELECT COALESCE(MAX(sort_order), 0) AS m FROM rule_items WHERE section_id = ?',
      [sectionId]
    );
    const nextOrder = Number(maxOrder?.m || 0) + 1;
    const id = slugifyRuleId(title, 'regle');
    const actor = getAdminActor(req);

    await withTransaction(async (conn) => {
      await execSql(
        `INSERT INTO rule_items (id, section_id, title, short_desc, details, sanction, sort_order, updated_at, updated_by_id, updated_by_name)
         VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(), ?, ?)`,
        [id, sectionId, title, shortDesc, details, sanction, nextOrder, actor.id, actor.name],
        conn
      );
      await execSql(
        `UPDATE rule_sections
         SET updated_at = UTC_TIMESTAMP(), updated_by_id = ?, updated_by_name = ?
         WHERE id = ?`,
        [actor.id, actor.name, sectionId],
        conn
      );
      await touchRulesMeta(actor, conn);
    });
    await recordAdminLog(req, 'rules', `Règle « ${title} » ajoutée`);

    res.status(201).json({
      message: `Règle « ${title} » ajoutée.`,
      created_id: id,
      ...(await listRulesPayload()),
    });
  })
);

router.patch(
  '/api/admin/rules/items/:id',
  requireAdmin,
  requirePermission('rules_manage'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = await queryOne('SELECT * FROM rule_items WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Règle introuvable.' });
    }

    const actor = getAdminActor(req);
    const move = req.body?.move;
    if (move === 'up' || move === 'down') {
      const siblings = await queryAll(
        'SELECT id FROM rule_items WHERE section_id = ? ORDER BY sort_order ASC, id ASC',
        [existing.section_id]
      );
      const idx = siblings.findIndex((r) => r.id === id);
      const swapIdx = move === 'up' ? idx - 1 : idx + 1;
      if (idx !== -1 && swapIdx >= 0 && swapIdx < siblings.length) {
        const reordered = siblings.map((r) => r.id);
        [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
        await withTransaction(async (conn) => {
          for (let i = 0; i < reordered.length; i += 1) {
            await execSql(
              'UPDATE rule_items SET sort_order = ? WHERE id = ?',
              [i + 1, reordered[i]],
              conn
            );
          }
          await touchRulesMeta(actor, conn);
        });
      }
      return res.json({
        message: 'Ordre des règles mis à jour.',
        ...(await listRulesPayload()),
      });
    }

    const nextSectionId =
      typeof req.body?.section_id === 'string' && req.body.section_id.trim()
        ? req.body.section_id.trim()
        : existing.section_id;
    const targetSection = await queryOne('SELECT id FROM rule_sections WHERE id = ?', [nextSectionId]);
    if (!targetSection) {
      return res.status(400).json({ error: 'Section cible introuvable.' });
    }

    const nextTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : existing.title;
    const nextShortDesc =
      typeof req.body?.shortDesc === 'string' ? req.body.shortDesc.trim() : existing.short_desc;
    const nextDetails =
      typeof req.body?.details === 'string' ? req.body.details.trim() : existing.details;
    const nextSanction =
      typeof req.body?.sanction === 'string' ? req.body.sanction.trim() : existing.sanction;

    if (nextTitle.length < 2 || nextTitle.length > 140) {
      return res
        .status(400)
        .json({ error: 'Le titre de la règle doit contenir entre 2 et 140 caractères.' });
    }
    if (nextShortDesc.length > 300) {
      return res
        .status(400)
        .json({ error: 'Le résumé court ne doit pas dépasser 300 caractères.' });
    }
    if (nextDetails.length < 2 || nextDetails.length > 4000) {
      return res
        .status(400)
        .json({ error: 'Le détail de la règle doit contenir entre 2 et 4000 caractères.' });
    }
    if (nextSanction.length > 500) {
      return res.status(400).json({ error: 'La sanction ne doit pas dépasser 500 caractères.' });
    }

    const sectionChanged = nextSectionId !== existing.section_id;
    let nextSortOrder = existing.sort_order;
    if (sectionChanged) {
      const maxOrder = await queryOne(
        'SELECT COALESCE(MAX(sort_order), 0) AS m FROM rule_items WHERE section_id = ?',
        [nextSectionId]
      );
      nextSortOrder = Number(maxOrder?.m || 0) + 1;
    }

    await withTransaction(async (conn) => {
      await execSql(
        `UPDATE rule_items
         SET section_id = ?, title = ?, short_desc = ?, details = ?, sanction = ?, sort_order = ?,
             updated_at = UTC_TIMESTAMP(), updated_by_id = ?, updated_by_name = ?
         WHERE id = ?`,
        [
          nextSectionId,
          nextTitle,
          nextShortDesc,
          nextDetails,
          nextSanction,
          nextSortOrder,
          actor.id,
          actor.name,
          id,
        ],
        conn
      );
      await execSql(
        `UPDATE rule_sections
         SET updated_at = UTC_TIMESTAMP(), updated_by_id = ?, updated_by_name = ?
         WHERE id = ?`,
        [actor.id, actor.name, nextSectionId],
        conn
      );
      if (sectionChanged) {
        await execSql(
          `UPDATE rule_sections
           SET updated_at = UTC_TIMESTAMP(), updated_by_id = ?, updated_by_name = ?
           WHERE id = ?`,
          [actor.id, actor.name, existing.section_id],
          conn
        );
      }
      await touchRulesMeta(actor, conn);
    });
    await recordAdminLog(req, 'rules', `Règle « ${nextTitle} » modifiée`);

    res.json({
      message: `Règle « ${nextTitle} » mise à jour.`,
      ...(await listRulesPayload()),
    });
  })
);

router.delete(
  '/api/admin/rules/items/:id',
  requireAdmin,
  requirePermission('rules_manage'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = await queryOne('SELECT id, section_id, title FROM rule_items WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Règle introuvable.' });
    }
    const actor = getAdminActor(req);
    await withTransaction(async (conn) => {
      await execSql('DELETE FROM rule_items WHERE id = ?', [id], conn);
      const remaining = await queryAll(
        'SELECT id FROM rule_items WHERE section_id = ? ORDER BY sort_order ASC, id ASC',
        [existing.section_id],
        conn
      );
      for (let i = 0; i < remaining.length; i += 1) {
        await execSql(
          'UPDATE rule_items SET sort_order = ? WHERE id = ?',
          [i + 1, remaining[i].id],
          conn
        );
      }
      await execSql(
        `UPDATE rule_sections
         SET updated_at = UTC_TIMESTAMP(), updated_by_id = ?, updated_by_name = ?
         WHERE id = ?`,
        [actor.id, actor.name, existing.section_id],
        conn
      );
      await touchRulesMeta(actor, conn);
    });
    await recordAdminLog(req, 'rules', `Règle « ${existing.title} » supprimée`);

    res.json({
      message: `Règle « ${existing.title} » supprimée.`,
      ...(await listRulesPayload()),
    });
  })
);

// =====================================================================
// 7. Webhooks, Summary KPIs & Audit Logs
// =====================================================================
router.get(
  '/api/admin/webhooks',
  requireAdmin,
  requirePermission('roles_manage'),
  asyncHandler(async (_req, res) => {
    res.json({ settings: await getDiscordWebhookSettings() });
  })
);

router.put(
  '/api/admin/webhooks',
  requireAdmin,
  requirePermission('roles_manage'),
  asyncHandler(async (req, res) => {
    const current = await getDiscordWebhookSettings();
    const enabled = typeof req.body?.enabled === 'boolean' ? req.body.enabled : current.enabled;
    const defaultUrl =
      typeof req.body?.default_webhook_url === 'string'
        ? req.body.default_webhook_url.trim()
        : current.default_webhook_url;
    const applicationsUrl =
      typeof req.body?.applications_webhook_url === 'string'
        ? req.body.applications_webhook_url.trim()
        : current.applications_webhook_url;
    const ticketsUrl =
      typeof req.body?.tickets_webhook_url === 'string'
        ? req.body.tickets_webhook_url.trim()
        : current.tickets_webhook_url;
    const sanctionsUrl =
      typeof req.body?.sanctions_webhook_url === 'string'
        ? req.body.sanctions_webhook_url.trim()
        : current.sanctions_webhook_url;

    const urlsToCheck = [
      ['Webhook par défaut', defaultUrl],
      ['Webhook Candidatures', applicationsUrl],
      ['Webhook Tickets', ticketsUrl],
      ['Webhook Sanctions', sanctionsUrl],
    ];
    for (const [label, url] of urlsToCheck) {
      if (!isValidDiscordWebhookUrl(url)) {
        return res.status(400).json({
          error: `${label} invalide. Utilisez une URL Discord officielle (https://discord.com/api/webhooks/...).`,
        });
      }
    }

    const notifyApps =
      typeof req.body?.notify_applications === 'boolean'
        ? req.body.notify_applications
        : current.notify_applications;
    const notifyTickets =
      typeof req.body?.notify_tickets === 'boolean'
        ? req.body.notify_tickets
        : current.notify_tickets;
    const notifySanctions =
      typeof req.body?.notify_sanctions === 'boolean'
        ? req.body.notify_sanctions
        : current.notify_sanctions;

    await execSql(
      `UPDATE discord_webhook_settings
       SET enabled = ?,
           default_webhook_url = ?,
           applications_webhook_url = ?,
           tickets_webhook_url = ?,
           sanctions_webhook_url = ?,
           notify_applications = ?,
           notify_tickets = ?,
           notify_sanctions = ?,
           updated_at = UTC_TIMESTAMP()
       WHERE id = 1`,
      [
        enabled ? 1 : 0,
        defaultUrl,
        applicationsUrl,
        ticketsUrl,
        sanctionsUrl,
        notifyApps ? 1 : 0,
        notifyTickets ? 1 : 0,
        notifySanctions ? 1 : 0,
      ]
    );

    await recordAdminLog(
      req,
      'roles',
      `Configuration Webhooks Discord mise à jour (${enabled ? 'Activés' : 'Désactivés'})`
    );

    res.json({
      message: 'Paramètres des webhooks Discord enregistrés.',
      settings: await getDiscordWebhookSettings(),
    });
  })
);

router.post(
  '/api/admin/webhooks/test',
  requireAdmin,
  requirePermission('roles_manage'),
  asyncHandler(async (req, res) => {
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'default';
    const overrideUrl =
      typeof req.body?.webhook_url === 'string' ? req.body.webhook_url.trim() : '';
    const settings = await getDiscordWebhookSettings();

    const resolvedUrl =
      overrideUrl ||
      (category === 'applications'
        ? settings.applications_webhook_url || settings.default_webhook_url
        : category === 'tickets'
          ? settings.tickets_webhook_url || settings.default_webhook_url
          : category === 'sanctions'
            ? settings.sanctions_webhook_url || settings.default_webhook_url
            : settings.default_webhook_url);

    if (!resolvedUrl) {
      return res.status(400).json({
        error: 'Aucune URL de webhook Discord renseignée pour ce canal.',
      });
    }
    if (!isValidDiscordWebhookUrl(resolvedUrl)) {
      return res.status(400).json({
        error:
          'URL de webhook Discord invalide (doit commencer par https://discord.com/api/webhooks/...).',
      });
    }

    const actor = getAdminActor(req);
    try {
      await postDiscordWebhookPayload(
        resolvedUrl,
        {
          title: 'Test de connexion Webhook — Nocturna',
          description:
            'Ce message confirme que votre webhook Discord est correctement connecté au panel d’administration.',
          color: 0x10b981,
          fields: [
            { name: 'Canal testé', value: category || 'default', inline: true },
            { name: 'Déclenché par', value: actor.name, inline: true },
          ],
        },
        { throwOnError: true }
      );
      res.json({ message: 'Message de test envoyé sur Discord avec succès.' });
    } catch (err) {
      res.status(502).json({
        error: `Échec de l’envoi vers Discord : ${err?.message || 'Erreur réseau'}`,
      });
    }
  })
);

router.get(
  '/api/admin/summary',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    await syncAllExpiredSanctions();
    const pendingApplications = Number(
      (await queryOne("SELECT COUNT(*) AS count FROM applications WHERE status = 'En attente'"))?.count || 0
    );
    const pendingAppAppeals = Number(
      (await queryOne("SELECT COUNT(*) AS count FROM applications WHERE appeal_status = 'pending'"))?.count || 0
    );
    const openTickets = Number(
      (await queryOne("SELECT COUNT(*) AS count FROM tickets WHERE status != 'Fermé'"))?.count || 0
    );
    const playersTotal = Number(
      (await queryOne('SELECT COUNT(*) AS count FROM users'))?.count || 0
    );
    const playersSuspended = Number(
      (await queryOne('SELECT COUNT(*) AS count FROM users WHERE is_suspended = 1'))?.count || 0
    );
    const playersWarned = Number(
      (await queryOne('SELECT COUNT(DISTINCT user_id) AS count FROM user_warnings WHERE is_active = 1'))?.count || 0
    );
    const pendingWarnAppeals = Number(
      (await queryOne("SELECT COUNT(*) AS count FROM user_warnings WHERE is_active = 1 AND appeal_status = 'pending'"))?.count || 0
    );
    const pendingSuspensionAppeals = Number(
      (await queryOne("SELECT COUNT(*) AS count FROM users WHERE is_suspended = 1 AND COALESCE(suspension_appeal_status, 'none') = 'pending'"))?.count || 0
    );
    const openOffers = Number(
      (await queryOne('SELECT COUNT(*) AS count FROM recruitment_offers WHERE is_open = 1'))?.count || 0
    );
    const totalOffers = Number(
      (await queryOne('SELECT COUNT(*) AS count FROM recruitment_offers'))?.count || 0
    );

    res.json({
      summary: {
        pending_applications: pendingApplications,
        pending_app_appeals: pendingAppAppeals,
        open_tickets: openTickets,
        players_total: playersTotal,
        players_suspended: playersSuspended,
        players_warned: playersWarned,
        pending_sanction_appeals: pendingWarnAppeals + pendingSuspensionAppeals,
        open_offers: openOffers,
        total_offers: totalOffers,
      },
    });
  })
);

const LOG_CATEGORIES = new Set([
  'applications',
  'tickets',
  'offers',
  'rules',
  'team',
  'players',
  'badges',
  'roles',
  'staff',
]);

router.get(
  '/api/admin/logs',
  requireAdmin,
  requirePermission('logs_view'),
  asyncHandler(async (req, res) => {
    const categoryRaw = typeof req.query?.category === 'string' ? req.query.category.trim() : '';
    const queryRaw = typeof req.query?.q === 'string' ? req.query.q.trim() : '';

    const where = [];
    const params = [];

    if (categoryRaw && LOG_CATEGORIES.has(categoryRaw)) {
      where.push('l.category = ?');
      params.push(categoryRaw);
    }

    if (queryRaw) {
      const escaped = queryRaw.replace(/[|%\_]/g, '|$&');
      const likeTerm = `%${escaped}%`;
      where.push(
        "(COALESCE(a.name, l.actor_name) LIKE ? ESCAPE '|' OR COALESCE(r.name, l.actor_role_name) LIKE ? ESCAPE '|' OR l.action LIKE ? ESCAPE '|' OR l.details LIKE ? ESCAPE '|')"
      );
      params.push(likeTerm, likeTerm, likeTerm, likeTerm);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await queryAll(
      `SELECT
         l.id,
         l.actor_id,
         COALESCE(a.name, l.actor_name) AS actor_name,
         COALESCE(r.name, l.actor_role_name, '') AS actor_role_name,
         COALESCE(r.name_html, '') AS actor_role_html,
         l.category,
         l.action,
         l.details,
         l.created_at
       FROM admin_logs l
       LEFT JOIN admins a ON a.id = l.actor_id
       LEFT JOIN staff_roles r ON r.id = a.role_id
       ${whereSql}
       ORDER BY l.id DESC
       LIMIT 200`,
      params
    );

    res.json({ logs: rows });
  })
);

router.get(
  '/api/admin/mysql-errors',
  requireAdminAllowOfflineDb,
  requireAnyPermission('logs_view', 'roles_manage'),
  asyncHandler(async (req, res) => {
    const code = typeof req.query?.code === 'string' ? req.query.code.trim() : '';
    const search = typeof req.query?.q === 'string' ? req.query.q.trim() : '';
    const limit = Number(req.query?.limit || 200);
    res.json({
      errors: getMysqlErrors({ limit, code, search }),
      stats: getMysqlErrorStats(),
      db_status: getDbStatus(),
      db_offline_cache_auth: Boolean(req.dbOffline),
    });
  })
);

router.post(
  '/api/admin/mysql-errors/ping',
  requireAdminAllowOfflineDb,
  requireAnyPermission('logs_view', 'roles_manage'),
  asyncHandler(async (_req, res) => {
    const ping = await pingMysql();
    if (ping.ok && !getDbStatus().ready) {
      await ensureDatabaseReady({ force: true }).catch(() => null);
    }
    res.json({
      ping,
      db_status: getDbStatus(),
      stats: getMysqlErrorStats(),
      errors: getMysqlErrors({ limit: 200 }),
    });
  })
);

router.delete(
  '/api/admin/mysql-errors',
  requireAdminAllowOfflineDb,
  requireAnyPermission('logs_view', 'roles_manage'),
  asyncHandler(async (_req, res) => {
    clearMysqlErrors();
    res.json({
      message: 'Historique des erreurs MySQL effacé.',
      errors: [],
      stats: getMysqlErrorStats(),
      db_status: getDbStatus(),
    });
  })
);

export default router;
