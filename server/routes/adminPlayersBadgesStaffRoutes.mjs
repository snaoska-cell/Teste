import express from 'express';
import {
  queryAll,
  queryOne,
  execSql,
  withTransaction,
  toMysqlDatetime,
} from '../db.mjs';
import {
  asyncHandler,
  AUTO_SUSPEND_WARN_THRESHOLD,
  hashPassword,
  isValidEmail,
  sendMailFromDb,
  buildEmailLayout,
  computeWarnExpiresAtMysql,
  parseDbDateMs,
  parseEndOfDateMs,
  syncExpiredUserWarnings,
  syncUserSuspensionExpiry,
  syncAllExpiredSanctions,
  computeAccountStanding,
  listUserWarnings,
  listUserStaffNotes,
  BADGE_ICON_KEYS,
  BADGE_COLOR_KEYS,
  BADGE_ATTRIBUTION_MODES,
  BADGE_RULE_TYPES,
  slugifyBadgeName,
  formatBadgeRuleSummary,
  formatBadgeDefinitionRow,
  syncAutomaticBadgeForAllUsers,
  listBadgesStatusForUser,
  listAllBadgesAdmin,
  listBadgeHolders,
  formatRoleRow,
  syncExpiredStaffSanctions,
  requireAdmin,
  requirePermission,
  requireAnyPermission,
  recordAdminLog,
  sendDiscordWebhook,
} from '../helpers.mjs';

const router = express.Router();

function getAdminActor(req) {
  const id = Number.isInteger(Number(req.admin?.id)) ? Number(req.admin.id) : null;
  const name = String(req.admin?.name || req.admin?.email || 'Staff').trim().slice(0, 80);
  return { id, name };
}

// =====================================================================
// 1. Admin Player Accounts Management
// =====================================================================
const ALLOWED_WARNING_SEVERITIES = new Set(['Mineur', 'Modéré', 'Grave']);

function computeSuspensionUntilMysql(durationKey) {
  const now = Date.now();
  const mapMs = {
    '24h': 24 * 60 * 60 * 1000,
    '3d': 3 * 24 * 60 * 60 * 1000,
    '7d': 7 * 24 * 60 * 60 * 1000,
    '14d': 14 * 24 * 60 * 60 * 1000,
    '30d': 30 * 24 * 60 * 60 * 1000,
    '90d': 90 * 24 * 60 * 60 * 1000,
    '180d': 180 * 24 * 60 * 60 * 1000,
    '365d': 365 * 24 * 60 * 60 * 1000,
  };
  const delta = mapMs[durationKey];
  if (!delta) return null;
  return toMysqlDatetime(now + delta);
}

async function formatAdminPlayerRow(rawRow) {
  const row = await syncUserSuspensionExpiry(rawRow);
  const activeWarnings = Number(row.active_warnings_count || 0);
  const totalWarnings = Number(row.total_warnings_count || 0);
  const isSuspended = Boolean(row.is_suspended);
  const standing = computeAccountStanding(isSuspended, activeWarnings);
  return {
    id: row.id,
    pseudo: row.pseudo,
    email: row.email,
    role_id: row.role_id || 'membre',
    role_name: row.role_name || 'Membre',
    role_name_html: typeof row.role_name_html === 'string' ? row.role_name_html : '',
    is_verified: Boolean(row.is_verified),
    is_suspended: isSuspended,
    self_suspended: Boolean(isSuspended && row.self_suspended),
    two_factor_enabled: Boolean(row.two_factor_enabled),
    suspension_reason: row.suspension_reason || '',
    suspended_until: row.suspended_until || null,
    suspended_at: row.suspended_at || null,
    suspended_by_name: row.suspended_by_name || '',
    suspension_appeal_status: row.suspension_appeal_status || 'none',
    suspension_appeal_message: row.suspension_appeal_message || '',
    suspension_appeal_reply: row.suspension_appeal_reply || '',
    suspension_appeal_created_at: row.suspension_appeal_created_at || null,
    suspension_appeal_reviewed_by: row.suspension_appeal_reviewed_by || '',
    suspension_appeal_reviewed_at: row.suspension_appeal_reviewed_at || null,
    active_warnings_count: activeWarnings,
    total_warnings_count: totalWarnings,
    pending_appeals_count: Number(row.pending_appeals_count || 0),
    notes_count: Number(row.notes_count || 0),
    badges_count: Number(row.badges_count || 0),
    warn_threshold: AUTO_SUSPEND_WARN_THRESHOLD,
    standing_status: standing.status,
    standing_label: isSuspended && row.self_suspended ? 'En pause (auto-suspendu)' : standing.label,
    created_at: row.created_at,
  };
}

async function listAdminPlayersPayload() {
  await syncAllExpiredSanctions();
  const playerRows = await queryAll(
    `SELECT
       u.id,
       u.pseudo,
       u.email,
       COALESCE(NULLIF(TRIM(u.role_id), ''), 'membre') AS role_id,
       COALESCE(r.name, 'Membre') AS role_name,
       COALESCE(r.name_html, '') AS role_name_html,
       u.is_verified,
       u.is_suspended,
       COALESCE(u.self_suspended, 0) AS self_suspended,
       COALESCE(u.two_factor_enabled, 0) AS two_factor_enabled,
       u.suspension_reason,
       u.suspended_until,
       u.suspended_at,
       u.suspended_by_name,
       COALESCE(NULLIF(TRIM(u.suspension_appeal_status), ''), 'none') AS suspension_appeal_status,
       COALESCE(u.suspension_appeal_message, '') AS suspension_appeal_message,
       COALESCE(u.suspension_appeal_reply, '') AS suspension_appeal_reply,
       u.suspension_appeal_created_at,
       COALESCE(u.suspension_appeal_reviewed_by, '') AS suspension_appeal_reviewed_by,
       u.suspension_appeal_reviewed_at,
       u.created_at,
       (SELECT COUNT(*) FROM user_warnings w WHERE w.user_id = u.id AND w.is_active = 1) AS active_warnings_count,
       (SELECT COUNT(*) FROM user_warnings w WHERE w.user_id = u.id) AS total_warnings_count,
       (
         (SELECT COUNT(*) FROM user_warnings w WHERE w.user_id = u.id AND w.is_active = 1 AND w.appeal_status = 'pending')
         + CASE WHEN u.is_suspended = 1 AND COALESCE(u.suspension_appeal_status, 'none') = 'pending' THEN 1 ELSE 0 END
       ) AS pending_appeals_count,
       (SELECT COUNT(*) FROM user_staff_notes n WHERE n.user_id = u.id) AS notes_count,
       (SELECT COUNT(*) FROM user_badges ub WHERE ub.user_id = u.id) AS badges_count
     FROM users u
     LEFT JOIN staff_roles r ON r.id = COALESCE(NULLIF(TRIM(u.role_id), ''), 'membre')
     ORDER BY u.id DESC`
  );

  const groupRows = await queryAll(
    `SELECT
       r.id,
       r.name,
       COALESCE(r.name_html, '') AS name_html,
       (SELECT COUNT(*) FROM users u WHERE COALESCE(NULLIF(TRIM(u.role_id), ''), 'membre') = r.id) AS users_count
     FROM staff_roles r
     WHERE r.is_founder = 0
     ORDER BY CASE WHEN r.id = 'membre' THEN 0 ELSE 1 END, r.sort_order ASC, r.name ASC`
  );

  return {
    players: await Promise.all(playerRows.map(formatAdminPlayerRow)),
    groups: groupRows.map((g) => ({
      id: g.id,
      name: g.name,
      name_html: typeof g.name_html === 'string' ? g.name_html : '',
      users_count: Number(g.users_count || 0),
    })),
  };
}

async function getAdminPlayerDetail(playerId) {
  const rawRow = await queryOne('SELECT * FROM users WHERE id = ?', [playerId]);
  if (!rawRow) return null;
  await syncUserSuspensionExpiry(rawRow);
  await syncExpiredUserWarnings(playerId);

  const row = await queryOne(
    `SELECT
       u.id,
       u.pseudo,
       u.email,
       COALESCE(NULLIF(TRIM(u.role_id), ''), 'membre') AS role_id,
       COALESCE(r.name, 'Membre') AS role_name,
       COALESCE(r.name_html, '') AS role_name_html,
       u.is_verified,
       u.is_suspended,
       COALESCE(u.self_suspended, 0) AS self_suspended,
       COALESCE(u.two_factor_enabled, 0) AS two_factor_enabled,
       u.suspension_reason,
       u.suspended_until,
       u.suspended_at,
       u.suspended_by_name,
       COALESCE(NULLIF(TRIM(u.suspension_appeal_status), ''), 'none') AS suspension_appeal_status,
       COALESCE(u.suspension_appeal_message, '') AS suspension_appeal_message,
       COALESCE(u.suspension_appeal_reply, '') AS suspension_appeal_reply,
       u.suspension_appeal_created_at,
       COALESCE(u.suspension_appeal_reviewed_by, '') AS suspension_appeal_reviewed_by,
       u.suspension_appeal_reviewed_at,
       u.created_at,
       (SELECT COUNT(*) FROM user_warnings w WHERE w.user_id = u.id AND w.is_active = 1) AS active_warnings_count,
       (SELECT COUNT(*) FROM user_warnings w WHERE w.user_id = u.id) AS total_warnings_count,
       (
         (SELECT COUNT(*) FROM user_warnings w WHERE w.user_id = u.id AND w.is_active = 1 AND w.appeal_status = 'pending')
         + CASE WHEN u.is_suspended = 1 AND COALESCE(u.suspension_appeal_status, 'none') = 'pending' THEN 1 ELSE 0 END
       ) AS pending_appeals_count,
       (SELECT COUNT(*) FROM user_staff_notes n WHERE n.user_id = u.id) AS notes_count,
       (SELECT COUNT(*) FROM user_badges ub WHERE ub.user_id = u.id) AS badges_count
     FROM users u
     LEFT JOIN staff_roles r ON r.id = COALESCE(NULLIF(TRIM(u.role_id), ''), 'membre')
     WHERE u.id = ?`,
    [playerId]
  );
  if (!row) return null;

  return {
    player: await formatAdminPlayerRow(row),
    warnings: await listUserWarnings(playerId),
    notes: await listUserStaffNotes(playerId),
    badges: await listBadgesStatusForUser(playerId, true),
  };
}

router.get(
  '/api/admin/players',
  requireAdmin,
  requirePermission('players_manage'),
  asyncHandler(async (_req, res) => {
    res.json(await listAdminPlayersPayload());
  })
);

router.get(
  '/api/admin/players/:id',
  requireAdmin,
  requirePermission('players_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant joueur invalide.' });
    }
    const detail = await getAdminPlayerDetail(id);
    if (!detail) {
      return res.status(404).json({ error: 'Compte joueur introuvable.' });
    }
    res.json(detail);
  })
);

router.patch(
  '/api/admin/players/:id',
  requireAdmin,
  requirePermission('players_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant joueur invalide.' });
    }

    const existing = await queryOne('SELECT * FROM users WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Compte joueur introuvable.' });
    }

    const nextPseudo =
      typeof req.body?.pseudo === 'string' ? req.body.pseudo.trim() : existing.pseudo;
    if (nextPseudo.length < 2 || nextPseudo.length > 32) {
      return res.status(400).json({ error: 'Le pseudo doit contenir entre 2 et 32 caractères.' });
    }

    const nextEmail =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : existing.email;
    if (!isValidEmail(nextEmail)) {
      return res.status(400).json({ error: 'Adresse e-mail invalide.' });
    }
    const duplicateEmail = await queryOne('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?', [
      nextEmail,
      id,
    ]);
    if (duplicateEmail) {
      return res.status(400).json({ error: 'Un autre compte joueur utilise déjà cet e-mail.' });
    }

    const nextRoleId =
      typeof req.body?.role_id === 'string' && req.body.role_id.trim()
        ? req.body.role_id.trim()
        : existing.role_id || 'membre';
    const targetRole = await queryOne('SELECT id, name, is_founder FROM staff_roles WHERE id = ?', [
      nextRoleId,
    ]);
    if (!targetRole || targetRole.is_founder) {
      return res.status(400).json({ error: 'Groupe joueur invalide.' });
    }

    const nextVerified =
      typeof req.body?.is_verified === 'boolean'
        ? req.body.is_verified
          ? 1
          : 0
        : existing.is_verified;

    const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    if (newPassword && (newPassword.length < 6 || newPassword.length > 128)) {
      return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' });
    }

    if (newPassword) {
      await execSql(
        `UPDATE users
         SET pseudo = ?, email = ?, role_id = ?, is_verified = ?, password_hash = ?
         WHERE id = ?`,
        [nextPseudo, nextEmail, targetRole.id, nextVerified, hashPassword(newPassword), id]
      );
    } else {
      await execSql(
        `UPDATE users
         SET pseudo = ?, email = ?, role_id = ?, is_verified = ?
         WHERE id = ?`,
        [nextPseudo, nextEmail, targetRole.id, nextVerified, id]
      );
    }

    const changes = [];
    if (nextPseudo !== existing.pseudo) changes.push(`Pseudo : ${existing.pseudo} → ${nextPseudo}`);
    if (nextEmail !== existing.email) changes.push(`E-mail modifié`);
    if (targetRole.id !== (existing.role_id || 'membre')) changes.push(`Groupe : ${targetRole.name}`);
    if (nextVerified !== existing.is_verified) {
      changes.push(nextVerified ? 'Compte vérifié' : 'Compte non vérifié');
    }
    if (newPassword) changes.push('Mot de passe modifié');

    await recordAdminLog(
      req,
      'players',
      `Joueur « ${nextPseudo} » mis à jour`,
      changes.length > 0 ? changes.join(' · ') : `Groupe : ${targetRole.name}`
    );

    res.json({
      message: `Joueur « ${nextPseudo} » mis à jour.`,
      ...(await listAdminPlayersPayload()),
      detail: await getAdminPlayerDetail(id),
    });
  })
);

router.post(
  '/api/admin/players/:id/warnings',
  requireAdmin,
  requirePermission('players_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant joueur invalide.' });
    }
    const existingRaw = await queryOne('SELECT * FROM users WHERE id = ?', [id]);
    if (!existingRaw) {
      return res.status(404).json({ error: 'Compte joueur introuvable.' });
    }
    const existing = await syncUserSuspensionExpiry(existingRaw);
    await syncExpiredUserWarnings(id);

    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    const severityRaw =
      typeof req.body?.severity === 'string' ? req.body.severity.trim() : 'Modéré';
    const severity = ALLOWED_WARNING_SEVERITIES.has(severityRaw) ? severityRaw : 'Modéré';
    const notifyEmail = Boolean(req.body?.notify_email);

    if (reason.length < 3 || reason.length > 500) {
      return res
        .status(400)
        .json({ error: 'Le motif de l’avertissement doit contenir entre 3 et 500 caractères.' });
    }

    const actor = getAdminActor(req);
    const warnExpiresAt = computeWarnExpiresAtMysql();
    let activeCount = 0;
    let autoSuspended = false;

    await withTransaction(async (conn) => {
      await execSql(
        `INSERT INTO user_warnings (user_id, admin_id, admin_name, severity, reason, is_active, expires_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)`,
        [id, actor.id, actor.name, severity, reason, warnExpiresAt],
        conn
      );

      const cntRow = await queryOne(
        'SELECT COUNT(*) AS count FROM user_warnings WHERE user_id = ? AND is_active = 1',
        [id],
        conn
      );
      activeCount = Number(cntRow?.count || 0);

      if (activeCount >= AUTO_SUSPEND_WARN_THRESHOLD && !existing.is_suspended) {
        autoSuspended = true;
        const autoUntil = computeSuspensionUntilMysql('14d');
        const autoReason = `Suspension automatique (14 jours) suite à ${activeCount} avertissements actifs (${reason})`;
        await execSql(
          `UPDATE users
           SET is_suspended = 1,
               self_suspended = 0,
               suspension_reason = ?,
               suspended_until = ?,
               suspended_at = UTC_TIMESTAMP(),
               suspended_by_name = ?,
               suspension_appeal_status = 'none',
               suspension_appeal_message = '',
               suspension_appeal_reply = '',
               suspension_appeal_created_at = NULL,
               suspension_appeal_reviewed_by = '',
               suspension_appeal_reviewed_at = NULL
           WHERE id = ?`,
          [autoReason.slice(0, 500), autoUntil, 'Système automatique', id],
          conn
        );
      }
    });

    await recordAdminLog(
      req,
      'players',
      `Avertissement (${severity}) donné à « ${existing.pseudo} » (7 jours)`,
      `Motif : ${reason} · Avertissements actifs : ${activeCount}/${AUTO_SUSPEND_WARN_THRESHOLD}`
    );

    if (autoSuspended) {
      await recordAdminLog(
        req,
        'players',
        `Compte « ${existing.pseudo} » suspendu automatiquement (14 jours)`,
        `Seuil de ${AUTO_SUSPEND_WARN_THRESHOLD} avertissements actifs atteint`
      );
    }

    sendDiscordWebhook('sanctions', {
      title: autoSuspended
        ? `Avertissement + Suspension auto (14j) — ${existing.pseudo}`
        : `Nouvel avertissement (${severity}) — ${existing.pseudo}`,
      color: autoSuspended ? 0xf43f5e : 0xf59e0b,
      fields: [
        { name: 'Membre', value: `${existing.pseudo} (#${existing.id})`, inline: true },
        { name: 'Staff', value: actor.name, inline: true },
        { name: 'Avertissements actifs', value: `${activeCount}/${AUTO_SUSPEND_WARN_THRESHOLD}`, inline: true },
        { name: 'Motif', value: reason.slice(0, 700), inline: false },
      ],
    });

    let emailWarning = '';
    if (notifyEmail) {
      try {
        await sendMailFromDb({
          to: existing.email,
          subject: autoSuspended
            ? 'Nocturna — Compte suspendu suite à plusieurs avertissements'
            : 'Nocturna — Avertissement reçu sur votre compte',
          text: `Bonjour ${existing.pseudo},\n\nVous avez reçu un avertissement (${severity}) de l'équipe d'administration :\nMotif : ${reason}\n\nCet avertissement expire automatiquement après 7 jours.\nAvertissements actifs : ${activeCount}/${AUTO_SUSPEND_WARN_THRESHOLD}${
            autoSuspended
              ? '\n\nVotre compte a été automatiquement suspendu pour 14 jours suite à ce seuil.'
              : ''
          }\n\nConsultez l'onglet « Statut du compte » dans votre Espace Membre.\nL'équipe Nocturna`,
          html: buildEmailLayout({
            title: autoSuspended ? 'Compte suspendu (14 jours)' : 'Avertissement sur votre compte',
            intro: `Bonjour ${existing.pseudo}, un membre du staff (${actor.name}) a enregistré un avertissement (${severity}, valable 7 jours) : ${reason}${
              autoSuspended
                ? ` — Suite à ${activeCount} avertissements actifs, votre compte a été automatiquement suspendu pour 14 jours.`
                : ''
            }`,
            code: `${activeCount}/${AUTO_SUSPEND_WARN_THRESHOLD} WARN`,
            footerNote:
              'Chaque avertissement est automatiquement retiré après 7 jours. Consultez votre statut dans l’onglet « Statut du compte ».',
          }),
        });
      } catch (err) {
        console.error('Warn email failed:', err?.message || err);
        emailWarning = ' (avertissement enregistré, mais échec d’envoi de l’e-mail)';
      }
    }

    res.status(201).json({
      message: autoSuspended
        ? `Avertissement ajouté à « ${existing.pseudo} » — compte suspendu automatiquement (14 jours) après ${activeCount} avertissements.${emailWarning}`
        : `Avertissement (${severity}) enregistré pour « ${existing.pseudo} » (${activeCount}/${AUTO_SUSPEND_WARN_THRESHOLD}, expire dans 7 jours).${emailWarning}`,
      auto_suspended: autoSuspended,
      ...(await listAdminPlayersPayload()),
      detail: await getAdminPlayerDetail(id),
    });
  })
);

router.patch(
  '/api/admin/players/:id/warnings/:warningId',
  requireAdmin,
  requirePermission('players_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const warningId = Number(req.params.warningId);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(warningId) || warningId <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }
    const user = await queryOne('SELECT id, pseudo FROM users WHERE id = ?', [id]);
    const warning = await queryOne('SELECT * FROM user_warnings WHERE id = ? AND user_id = ?', [
      warningId,
      id,
    ]);
    if (!user || !warning) {
      return res.status(404).json({ error: 'Avertissement introuvable.' });
    }

    const nextActive =
      typeof req.body?.is_active === 'boolean'
        ? req.body.is_active
          ? 1
          : 0
        : warning.is_active
          ? 0
          : 1;

    if (nextActive) {
      await execSql(
        'UPDATE user_warnings SET is_active = 1, expires_at = ? WHERE id = ? AND user_id = ?',
        [computeWarnExpiresAtMysql(), warningId, id]
      );
    } else {
      await execSql('UPDATE user_warnings SET is_active = 0 WHERE id = ? AND user_id = ?', [
        warningId,
        id,
      ]);
    }

    await recordAdminLog(
      req,
      'players',
      nextActive
        ? `Avertissement #${warningId} réactivé pour « ${user.pseudo} » (7 jours)`
        : `Avertissement #${warningId} classé résolu pour « ${user.pseudo} »`,
      warning.reason
    );

    res.json({
      message: nextActive ? 'Avertissement réactivé.' : 'Avertissement classé comme résolu.',
      ...(await listAdminPlayersPayload()),
      detail: await getAdminPlayerDetail(id),
    });
  })
);

router.delete(
  '/api/admin/players/:id/warnings/:warningId',
  requireAdmin,
  requirePermission('players_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const warningId = Number(req.params.warningId);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(warningId) || warningId <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }
    const user = await queryOne('SELECT id, pseudo FROM users WHERE id = ?', [id]);
    const warning = await queryOne('SELECT * FROM user_warnings WHERE id = ? AND user_id = ?', [
      warningId,
      id,
    ]);
    if (!user || !warning) {
      return res.status(404).json({ error: 'Avertissement introuvable.' });
    }

    await execSql('DELETE FROM user_warnings WHERE id = ? AND user_id = ?', [warningId, id]);
    await recordAdminLog(
      req,
      'players',
      `Avertissement #${warningId} supprimé pour « ${user.pseudo} »`,
      warning.reason
    );

    res.json({
      message: 'Avertissement supprimé.',
      ...(await listAdminPlayersPayload()),
      detail: await getAdminPlayerDetail(id),
    });
  })
);

router.post(
  '/api/admin/players/:id/suspend',
  requireAdmin,
  requirePermission('players_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant joueur invalide.' });
    }
    const existing = await queryOne('SELECT * FROM users WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Compte joueur introuvable.' });
    }

    const action = req.body?.action === 'unsuspend' ? 'unsuspend' : 'suspend';
    const notifyEmail = Boolean(req.body?.notify_email);
    const actor = getAdminActor(req);

    if (action === 'unsuspend') {
      const clearWarnings = Boolean(req.body?.clear_warnings);
      await withTransaction(async (conn) => {
        await execSql(
          `UPDATE users
           SET is_suspended = 0, self_suspended = 0, suspension_reason = '', suspended_until = NULL, suspended_at = NULL, suspended_by_name = ''
           WHERE id = ?`,
          [id],
          conn
        );
        if (clearWarnings) {
          await execSql('UPDATE user_warnings SET is_active = 0 WHERE user_id = ?', [id], conn);
        }
      });

      await recordAdminLog(
        req,
        'players',
        `Suspension levée pour « ${existing.pseudo} »`,
        clearWarnings ? 'Avertissements actifs classés résolus' : ''
      );

      sendDiscordWebhook('sanctions', {
        title: `Suspension levée — ${existing.pseudo}`,
        color: 0x10b981,
        fields: [
          { name: 'Membre', value: `${existing.pseudo} (#${existing.id})`, inline: true },
          { name: 'Staff', value: actor.name, inline: true },
          {
            name: 'Avertissements',
            value: clearWarnings ? 'Classés résolus' : 'Conservés',
            inline: true,
          },
        ],
      });

      let emailWarning = '';
      if (notifyEmail) {
        try {
          await sendMailFromDb({
            to: existing.email,
            subject: 'Nocturna — Suspension levée sur votre compte',
            text: `Bonjour ${existing.pseudo},\n\nLa suspension de votre compte Nocturna a été levée par l'équipe d'administration.\n\nL'équipe Nocturna`,
            html: buildEmailLayout({
              title: 'Suspension levée',
              intro: `Bonjour ${existing.pseudo}, votre compte a été rétabli par ${actor.name}. Vous pouvez de nouveau utiliser toutes les fonctionnalités de votre Espace Membre.`,
              code: 'ACTIF',
              footerNote: 'Consultez votre statut de compte dans votre Espace Membre.',
            }),
          });
        } catch (err) {
          console.error('Unsuspend email failed:', err?.message || err);
          emailWarning = ' (statut mis à jour, mais échec d’envoi de l’e-mail)';
        }
      }

      return res.json({
        message: `Suspension levée pour « ${existing.pseudo} ».${emailWarning}`,
        ...(await listAdminPlayersPayload()),
        detail: await getAdminPlayerDetail(id),
      });
    }

    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    const duration = typeof req.body?.duration === 'string' ? req.body.duration.trim() : '7d';
    if (reason.length < 3 || reason.length > 500) {
      return res
        .status(400)
        .json({ error: 'Le motif de suspension doit contenir entre 3 et 500 caractères.' });
    }

    const untilMysql = computeSuspensionUntilMysql(duration);
    const durationLabels = {
      '24h': '24 heures',
      '3d': '3 jours',
      '7d': '7 jours',
      '14d': '14 jours',
      '30d': '30 jours (1 mois)',
      '90d': '90 jours (3 mois)',
      '180d': '180 jours (6 mois)',
      '365d': '365 jours (1 an)',
      permanent: 'Permanente',
    };
    const safeDuration = durationLabels[duration] ? duration : 'permanent';
    const durationLabel = durationLabels[safeDuration];

    await execSql(
      `UPDATE users
       SET is_suspended = 1,
           self_suspended = 0,
           suspension_reason = ?,
           suspended_until = ?,
           suspended_at = UTC_TIMESTAMP(),
           suspended_by_name = ?,
           suspension_appeal_status = 'none',
           suspension_appeal_message = '',
           suspension_appeal_reply = '',
           suspension_appeal_created_at = NULL,
           suspension_appeal_reviewed_by = '',
           suspension_appeal_reviewed_at = NULL
       WHERE id = ?`,
      [reason, untilMysql, actor.name, id]
    );

    await recordAdminLog(
      req,
      'players',
      `Compte « ${existing.pseudo} » suspendu (${durationLabel})`,
      `Motif : ${reason}`
    );

    sendDiscordWebhook('sanctions', {
      title: `Compte suspendu (${durationLabel}) — ${existing.pseudo}`,
      color: 0xf43f5e,
      fields: [
        { name: 'Membre', value: `${existing.pseudo} (#${existing.id})`, inline: true },
        { name: 'Staff', value: actor.name, inline: true },
        { name: 'Durée', value: durationLabel, inline: true },
        { name: 'Motif', value: reason.slice(0, 700), inline: false },
      ],
    });

    let emailWarning = '';
    if (notifyEmail) {
      try {
        await sendMailFromDb({
          to: existing.email,
          subject: 'Nocturna — Votre compte a été suspendu',
          text: `Bonjour ${existing.pseudo},\n\nVotre compte a été suspendu (${durationLabel}) par ${actor.name}.\nMotif : ${reason}\n\nConsultez l'onglet « Statut du compte » dans votre Espace Membre.\nL'équipe Nocturna`,
          html: buildEmailLayout({
            title: `Compte suspendu (${durationLabel})`,
            intro: `Bonjour ${existing.pseudo}, votre compte a été suspendu par ${actor.name} pour le motif suivant : ${reason}`,
            code: safeDuration === 'permanent' ? 'PERMANENT' : safeDuration.toUpperCase(),
            footerNote: 'Vous pouvez consulter le détail de cette sanction dans votre Espace Membre.',
          }),
        });
      } catch (err) {
        console.error('Suspend email failed:', err?.message || err);
        emailWarning = ' (compte suspendu, mais échec d’envoi de l’e-mail)';
      }
    }

    res.json({
      message: `Compte « ${existing.pseudo} » suspendu (${durationLabel}).${emailWarning}`,
      ...(await listAdminPlayersPayload()),
      detail: await getAdminPlayerDetail(id),
    });
  })
);

router.post(
  '/api/admin/players/:id/warnings/:warningId/appeal-review',
  requireAdmin,
  requirePermission('players_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const warningId = Number(req.params.warningId);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(warningId) || warningId <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }
    const decision =
      req.body?.decision === 'accept' ? 'accept' : req.body?.decision === 'reject' ? 'reject' : '';
    const reply = typeof req.body?.reply === 'string' ? req.body.reply.trim() : '';
    const notifyEmail = Boolean(req.body?.notify_email);

    if (!decision) {
      return res.status(400).json({ error: 'Décision invalide (accept ou reject).' });
    }
    if (reply.length < 3 || reply.length > 1500) {
      return res.status(400).json({
        error: 'La réponse au joueur doit contenir entre 3 et 1500 caractères.',
      });
    }

    const user = await queryOne('SELECT id, pseudo, email FROM users WHERE id = ?', [id]);
    const warning = await queryOne('SELECT * FROM user_warnings WHERE id = ? AND user_id = ?', [
      warningId,
      id,
    ]);
    if (!user || !warning) {
      return res.status(404).json({ error: 'Avertissement introuvable.' });
    }
    if (warning.appeal_status !== 'pending') {
      return res.status(400).json({ error: 'Aucune contestation en attente sur cet avertissement.' });
    }

    const actor = getAdminActor(req);
    const nextAppealStatus = decision === 'accept' ? 'accepted' : 'rejected';
    const nextActive = decision === 'accept' ? 0 : warning.is_active;

    await execSql(
      `UPDATE user_warnings
       SET appeal_status = ?,
           appeal_reply = ?,
           appeal_reviewed_by = ?,
           appeal_reviewed_at = UTC_TIMESTAMP(),
           is_active = ?
       WHERE id = ? AND user_id = ?`,
      [nextAppealStatus, reply, actor.name, nextActive, warningId, id]
    );

    await recordAdminLog(
      req,
      'players',
      decision === 'accept'
        ? `Contestation acceptée sur avertissement #${warningId} de « ${user.pseudo} »`
        : `Contestation refusée sur avertissement #${warningId} de « ${user.pseudo} »`,
      reply
    );

    sendDiscordWebhook('sanctions', {
      title: `Contestation d'avertissement ${decision === 'accept' ? 'acceptée' : 'refusée'} — ${user.pseudo}`,
      color: decision === 'accept' ? 0x10b981 : 0xf43f5e,
      fields: [
        { name: 'Membre', value: `${user.pseudo} (#${user.id})`, inline: true },
        { name: 'Staff', value: actor.name, inline: true },
        { name: 'Avertissement', value: `#${warningId}`, inline: true },
        { name: 'Réponse', value: reply.slice(0, 700), inline: false },
      ],
    });

    let emailWarning = '';
    if (notifyEmail) {
      try {
        await sendMailFromDb({
          to: user.email,
          subject:
            decision === 'accept'
              ? 'Nocturna — Votre contestation d’avertissement a été acceptée'
              : 'Nocturna — Réponse à votre contestation d’avertissement',
          text: `Bonjour ${user.pseudo},\n\nVotre contestation concernant l'avertissement #${warningId} a été ${
            decision === 'accept' ? 'acceptée (avertissement résolu)' : 'refusée'
          } par ${actor.name}.\n\nRéponse du staff :\n${reply}\n\nL'équipe Nocturna`,
          html: buildEmailLayout({
            title: decision === 'accept' ? 'Contestation acceptée' : 'Contestation examinée',
            intro: `Bonjour ${user.pseudo}, ${actor.name} a ${
              decision === 'accept' ? 'accepté' : 'refusé'
            } votre contestation sur l'avertissement #${warningId} : ${reply}`,
            code: decision === 'accept' ? 'ACCEPTÉE' : 'REFUSÉE',
            footerNote: 'Consultez votre onglet « Statut du compte » dans votre Espace Membre.',
          }),
        });
      } catch (err) {
        console.error('Warn appeal email failed:', err?.message || err);
        emailWarning = ' (décision enregistrée, mais échec d’envoi de l’e-mail)';
      }
    }

    res.json({
      message: `${
        decision === 'accept'
          ? 'Contestation acceptée et avertissement classé résolu'
          : 'Contestation refusée'
      }.${emailWarning}`,
      ...(await listAdminPlayersPayload()),
      detail: await getAdminPlayerDetail(id),
    });
  })
);

router.post(
  '/api/admin/players/:id/suspension/appeal-review',
  requireAdmin,
  requirePermission('players_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant joueur invalide.' });
    }
    const decision =
      req.body?.decision === 'accept' ? 'accept' : req.body?.decision === 'reject' ? 'reject' : '';
    const reply = typeof req.body?.reply === 'string' ? req.body.reply.trim() : '';
    const clearWarnings = Boolean(req.body?.clear_warnings);
    const notifyEmail = Boolean(req.body?.notify_email);

    if (!decision) {
      return res.status(400).json({ error: 'Décision invalide (accept ou reject).' });
    }
    if (reply.length < 3 || reply.length > 1500) {
      return res.status(400).json({
        error: 'La réponse au joueur doit contenir entre 3 et 1500 caractères.',
      });
    }

    const existing = await queryOne('SELECT * FROM users WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Compte joueur introuvable.' });
    }
    if (existing.suspension_appeal_status !== 'pending') {
      return res.status(400).json({ error: 'Aucune contestation de suspension en attente.' });
    }

    const actor = getAdminActor(req);
    await withTransaction(async (conn) => {
      if (decision === 'accept') {
        await execSql(
          `UPDATE users
           SET is_suspended = 0,
               self_suspended = 0,
               suspension_reason = '',
               suspended_until = NULL,
               suspended_at = NULL,
               suspended_by_name = '',
               suspension_appeal_status = 'accepted',
               suspension_appeal_reply = ?,
               suspension_appeal_reviewed_by = ?,
               suspension_appeal_reviewed_at = UTC_TIMESTAMP()
           WHERE id = ?`,
          [reply, actor.name, id],
          conn
        );
        if (clearWarnings) {
          await execSql('UPDATE user_warnings SET is_active = 0 WHERE user_id = ?', [id], conn);
        }
      } else {
        await execSql(
          `UPDATE users
           SET suspension_appeal_status = 'rejected',
               suspension_appeal_reply = ?,
               suspension_appeal_reviewed_by = ?,
               suspension_appeal_reviewed_at = UTC_TIMESTAMP()
           WHERE id = ?`,
          [reply, actor.name, id],
          conn
        );
      }
    });

    await recordAdminLog(
      req,
      'players',
      decision === 'accept'
        ? `Contestation de suspension acceptée pour « ${existing.pseudo} » (suspension levée)`
        : `Contestation de suspension refusée pour « ${existing.pseudo} »`,
      reply
    );

    sendDiscordWebhook('sanctions', {
      title: `Contestation de suspension ${decision === 'accept' ? 'acceptée' : 'refusée'} — ${existing.pseudo}`,
      color: decision === 'accept' ? 0x10b981 : 0xf43f5e,
      fields: [
        { name: 'Membre', value: `${existing.pseudo} (#${existing.id})`, inline: true },
        { name: 'Staff', value: actor.name, inline: true },
        { name: 'Réponse', value: reply.slice(0, 700), inline: false },
      ],
    });

    let emailWarning = '';
    if (notifyEmail) {
      try {
        await sendMailFromDb({
          to: existing.email,
          subject:
            decision === 'accept'
              ? 'Nocturna — Votre contestation de suspension a été acceptée'
              : 'Nocturna — Réponse à votre contestation de suspension',
          text: `Bonjour ${existing.pseudo},\n\nVotre contestation de suspension a été ${
            decision === 'accept' ? 'acceptée (votre compte est rétabli)' : 'refusée'
          } par ${actor.name}.\n\nRéponse du staff :\n${reply}\n\nL'équipe Nocturna`,
          html: buildEmailLayout({
            title:
              decision === 'accept' ? 'Suspension levée — Contestation acceptée' : 'Contestation refusée',
            intro: `Bonjour ${existing.pseudo}, ${actor.name} a ${
              decision === 'accept' ? 'accepté' : 'refusé'
            } votre contestation de suspension : ${reply}`,
            code: decision === 'accept' ? 'ACTIF' : 'MAINTENUE',
            footerNote: 'Consultez votre onglet « Statut du compte » dans votre Espace Membre.',
          }),
        });
      } catch (err) {
        console.error('Suspension appeal email failed:', err?.message || err);
        emailWarning = ' (décision enregistrée, mais échec d’envoi de l’e-mail)';
      }
    }

    res.json({
      message: `${
        decision === 'accept'
          ? 'Contestation acceptée et suspension levée'
          : 'Contestation refusée — suspension maintenue'
      }.${emailWarning}`,
      ...(await listAdminPlayersPayload()),
      detail: await getAdminPlayerDetail(id),
    });
  })
);

router.post(
  '/api/admin/players/:id/notes',
  requireAdmin,
  requirePermission('players_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant joueur invalide.' });
    }
    const existing = await queryOne('SELECT id, pseudo FROM users WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Compte joueur introuvable.' });
    }

    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (content.length < 3 || content.length > 2000) {
      return res
        .status(400)
        .json({ error: 'La note interne doit contenir entre 3 et 2000 caractères.' });
    }

    const actor = getAdminActor(req);
    await execSql(
      `INSERT INTO user_staff_notes (user_id, admin_id, admin_name, content)
       VALUES (?, ?, ?, ?)`,
      [id, actor.id, actor.name, content]
    );

    await recordAdminLog(
      req,
      'players',
      `Note staff ajoutée sur « ${existing.pseudo} »`,
      content.slice(0, 180)
    );

    res.status(201).json({
      message: `Note privée ajoutée sur « ${existing.pseudo} ».`,
      ...(await listAdminPlayersPayload()),
      detail: await getAdminPlayerDetail(id),
    });
  })
);

router.delete(
  '/api/admin/players/:id/notes/:noteId',
  requireAdmin,
  requirePermission('players_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const noteId = Number(req.params.noteId);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(noteId) || noteId <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }
    const existing = await queryOne('SELECT id, pseudo FROM users WHERE id = ?', [id]);
    const note = await queryOne(
      'SELECT id, content FROM user_staff_notes WHERE id = ? AND user_id = ?',
      [noteId, id]
    );
    if (!existing || !note) {
      return res.status(404).json({ error: 'Note interne introuvable.' });
    }

    await execSql('DELETE FROM user_staff_notes WHERE id = ? AND user_id = ?', [noteId, id]);
    await recordAdminLog(
      req,
      'players',
      `Note staff #${noteId} supprimée sur « ${existing.pseudo} »`,
      note.content.slice(0, 120)
    );

    res.json({
      message: 'Note staff supprimée.',
      ...(await listAdminPlayersPayload()),
      detail: await getAdminPlayerDetail(id),
    });
  })
);

router.post(
  '/api/admin/players/:id/email',
  requireAdmin,
  requirePermission('players_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant joueur invalide.' });
    }
    const existing = await queryOne('SELECT id, pseudo, email FROM users WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Compte joueur introuvable.' });
    }

    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (subject.length < 3 || subject.length > 140) {
      return res.status(400).json({ error: 'L’objet doit contenir entre 3 et 140 caractères.' });
    }
    if (message.length < 5 || message.length > 3000) {
      return res.status(400).json({ error: 'Le message doit contenir entre 5 et 3000 caractères.' });
    }

    const actor = getAdminActor(req);
    try {
      await sendMailFromDb({
        to: existing.email,
        subject: `Nocturna — ${subject}`,
        text: `Bonjour ${existing.pseudo},\n\nMessage de l'équipe d'administration (${actor.name}) :\n\n${message}\n\nL'équipe Nocturna`,
        html: buildEmailLayout({
          title: subject,
          intro: `Bonjour ${existing.pseudo}, message de ${actor.name} (${req.admin?.role_name || 'Administration'}) :`,
          bodyHtml: `<div style="background-color:#050507;border:1px solid #1f1f26;border-radius:8px;padding:16px;color:#e4e4ec;white-space:pre-line;line-height:1.6;">${message
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')}</div>`,
          footerNote: 'Message envoyé depuis l’administration Nocturna.',
        }),
      });
    } catch (err) {
      console.error('Direct player email failed:', err?.message || err);
      return res
        .status(500)
        .json({ error: 'Impossible d’envoyer l’e-mail au joueur (vérifiez la configuration SMTP).' });
    }

    await recordAdminLog(req, 'players', `E-mail envoyé à « ${existing.pseudo} »`, `Objet : ${subject}`);
    res.json({ message: `E-mail envoyé à « ${existing.pseudo} » (${existing.email}).` });
  })
);

router.delete(
  '/api/admin/players/:id',
  requireAdmin,
  requirePermission('players_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant joueur invalide.' });
    }

    const existing = await queryOne('SELECT id, pseudo, email FROM users WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Compte joueur introuvable.' });
    }

    await withTransaction(async (conn) => {
      await execSql("DELETE FROM sessions WHERE user_id = ? AND role = 'user'", [id], conn);
      await execSql('DELETE FROM user_warnings WHERE user_id = ?', [id], conn);
      await execSql('DELETE FROM user_staff_notes WHERE user_id = ?', [id], conn);
      await execSql('DELETE FROM user_badges WHERE user_id = ?', [id], conn);
      await execSql('DELETE FROM applications WHERE user_id = ?', [id], conn);
      await execSql('DELETE FROM tickets WHERE user_id = ?', [id], conn);
      await execSql('DELETE FROM users WHERE id = ?', [id], conn);
    });

    await recordAdminLog(req, 'players', `Compte joueur « ${existing.pseudo} » supprimé`, existing.email);

    res.json({
      message: `Compte joueur « ${existing.pseudo} » supprimé.`,
      ...(await listAdminPlayersPayload()),
    });
  })
);

// =====================================================================
// 2. Admin Badges Management
// =====================================================================
router.get(
  '/api/admin/badges',
  requireAdmin,
  requireAnyPermission('badges_manage', 'players_manage'),
  asyncHandler(async (_req, res) => {
    res.json({ badges: await listAllBadgesAdmin() });
  })
);

router.get(
  '/api/admin/badges/:id/holders',
  requireAdmin,
  requireAnyPermission('badges_manage', 'players_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant de badge invalide.' });
    }
    const row = await queryOne(
      `SELECT b.*, (SELECT COUNT(*) FROM user_badges ub WHERE ub.badge_id = b.id) AS holders_count
       FROM badges b WHERE b.id = ?`,
      [id]
    );
    if (!row) {
      return res.status(404).json({ error: 'Badge introuvable.' });
    }
    res.json({
      badge: formatBadgeDefinitionRow(row),
      holders: await listBadgeHolders(id),
    });
  })
);

router.post(
  '/api/admin/badges',
  requireAdmin,
  requirePermission('badges_manage'),
  asyncHandler(async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const icon = typeof req.body?.icon === 'string' ? req.body.icon.trim() : 'award';
    const color = typeof req.body?.color === 'string' ? req.body.color.trim() : 'amber';
    const attributionMode =
      typeof req.body?.attribution_mode === 'string' ? req.body.attribution_mode.trim() : 'manual';
    const rawRuleType =
      typeof req.body?.rule_type === 'string' ? req.body.rule_type.trim() : 'manual';
    const ruleType = attributionMode === 'manual' ? 'manual' : rawRuleType;
    const ruleValue = Number.isFinite(Number(req.body?.rule_value))
      ? Math.max(0, Math.min(3650, Math.floor(Number(req.body.rule_value))))
      : 0;
    const ruleRefDate =
      typeof req.body?.rule_ref_date === 'string' ? req.body.rule_ref_date.trim().slice(0, 32) : '';
    const ruleEndDate =
      typeof req.body?.rule_end_date === 'string' ? req.body.rule_end_date.trim().slice(0, 32) : '';
    const isActive = req.body?.is_active !== false;
    const autoApplyNow = req.body?.auto_apply_now !== false;

    if (!name || name.length < 2 || name.length > 64) {
      return res.status(400).json({ error: 'Le nom du badge doit contenir entre 2 et 64 caractères.' });
    }
    if (description.length > 320) {
      return res.status(400).json({ error: 'La description ne peut pas dépasser 320 caractères.' });
    }
    if (!BADGE_ICON_KEYS.has(icon)) {
      return res.status(400).json({ error: 'Icône de badge invalide.' });
    }
    if (!BADGE_COLOR_KEYS.has(color)) {
      return res.status(400).json({ error: 'Couleur de badge invalide.' });
    }
    if (!BADGE_ATTRIBUTION_MODES.has(attributionMode)) {
      return res.status(400).json({ error: 'Mode d’attribution invalide.' });
    }
    if (!BADGE_RULE_TYPES.has(ruleType)) {
      return res.status(400).json({ error: 'Type de règle invalide.' });
    }
    if (attributionMode !== 'manual' && ruleType === 'manual') {
      return res.status(400).json({
        error: 'Choisissez une condition d’éligibilité pour un badge réclamable ou automatique.',
      });
    }
    if (
      (ruleType === 'account_before_date' || ruleType === 'event_claim_window') &&
      !parseEndOfDateMs(ruleEndDate || ruleRefDate)
    ) {
      return res.status(400).json({
        error: 'Veuillez saisir une date limite valide (AAAA-MM-JJ) pour cette règle.',
      });
    }
    if (
      (ruleType === 'account_before_date' || ruleType === 'event_claim_window') &&
      ruleRefDate &&
      ruleEndDate &&
      parseDbDateMs(ruleRefDate) &&
      parseEndOfDateMs(ruleEndDate) &&
      parseDbDateMs(ruleRefDate) > parseEndOfDateMs(ruleEndDate)
    ) {
      return res.status(400).json({
        error: 'La date de début doit être antérieure à la date limite.',
      });
    }
    if (ruleType === 'account_early_weeks' && ruleRefDate && !parseDbDateMs(ruleRefDate)) {
      return res.status(400).json({ error: 'Date de départ invalide (format AAAA-MM-JJ).' });
    }

    let slug = slugifyBadgeName(name);
    let suffix = 2;
    while (await queryOne('SELECT id FROM badges WHERE slug = ?', [slug])) {
      slug = `${slugifyBadgeName(name)}-${suffix}`;
      suffix += 1;
    }

    const maxSortRow = await queryOne('SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM badges');
    const nextSort = Number(maxSortRow?.max_sort || 0) + 1;
    const finalRuleVal =
      ruleType === 'account_early_weeks' || ruleType === 'account_age_days' || ruleType === 'tickets_rated'
        ? Math.max(1, ruleValue || 1)
        : 0;

    const insertInfo = await execSql(
      `INSERT INTO badges (
         slug, name, description, icon, color, attribution_mode, rule_type,
         rule_value, rule_ref_date, rule_end_date, is_active, sort_order, created_by_name
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        slug,
        name,
        description,
        icon,
        color,
        attributionMode,
        ruleType,
        finalRuleVal,
        ruleRefDate,
        ruleEndDate,
        isActive ? 1 : 0,
        nextSort,
        req.admin.name,
      ]
    );

    const createdId = Number(insertInfo.insertId);
    let autoAwardedCount = 0;
    if (isActive && attributionMode === 'automatic' && autoApplyNow) {
      autoAwardedCount = await syncAutomaticBadgeForAllUsers(createdId);
    }

    await recordAdminLog(
      req,
      'badges',
      `Badge « ${name} » créé`,
      `Mode : ${attributionMode} · Règle : ${formatBadgeRuleSummary({
        attribution_mode: attributionMode,
        rule_type: ruleType,
        rule_value: finalRuleVal,
        rule_ref_date: ruleRefDate,
        rule_end_date: ruleEndDate,
      })}${autoAwardedCount > 0 ? ` · ${autoAwardedCount} joueur(s) crédité(s)` : ''}`
    );

    res.status(201).json({
      message:
        autoAwardedCount > 0
          ? `Badge « ${name} » créé et attribué automatiquement à ${autoAwardedCount} joueur(s).`
          : `Badge « ${name} » créé avec succès.`,
      badges: await listAllBadgesAdmin(),
    });
  })
);

router.patch(
  '/api/admin/badges/:id',
  requireAdmin,
  requirePermission('badges_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant de badge invalide.' });
    }
    const existing = await queryOne('SELECT * FROM badges WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Badge introuvable.' });
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : existing.name;
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : existing.description;
    const icon = typeof req.body?.icon === 'string' ? req.body.icon.trim() : existing.icon;
    const color = typeof req.body?.color === 'string' ? req.body.color.trim() : existing.color;
    const attributionMode =
      typeof req.body?.attribution_mode === 'string'
        ? req.body.attribution_mode.trim()
        : existing.attribution_mode;
    const rawRuleType =
      typeof req.body?.rule_type === 'string' ? req.body.rule_type.trim() : existing.rule_type;
    const ruleType = attributionMode === 'manual' ? 'manual' : rawRuleType;
    const ruleValue =
      req.body?.rule_value !== undefined
        ? Math.max(0, Math.min(3650, Math.floor(Number(req.body.rule_value) || 0)))
        : existing.rule_value;
    const ruleRefDate =
      typeof req.body?.rule_ref_date === 'string'
        ? req.body.rule_ref_date.trim().slice(0, 32)
        : existing.rule_ref_date;
    const ruleEndDate =
      typeof req.body?.rule_end_date === 'string'
        ? req.body.rule_end_date.trim().slice(0, 32)
        : existing.rule_end_date || '';
    const isActive =
      typeof req.body?.is_active === 'boolean' ? req.body.is_active : Boolean(existing.is_active);

    if (!name || name.length < 2 || name.length > 64) {
      return res.status(400).json({ error: 'Le nom du badge doit contenir entre 2 et 64 caractères.' });
    }
    if (description.length > 320) {
      return res.status(400).json({ error: 'La description ne peut pas dépasser 320 caractères.' });
    }
    if (!BADGE_ICON_KEYS.has(icon) || !BADGE_COLOR_KEYS.has(color)) {
      return res.status(400).json({ error: 'Icône ou couleur invalide.' });
    }
    if (!BADGE_ATTRIBUTION_MODES.has(attributionMode) || !BADGE_RULE_TYPES.has(ruleType)) {
      return res.status(400).json({ error: 'Mode ou type de règle invalide.' });
    }
    if (attributionMode !== 'manual' && ruleType === 'manual') {
      return res.status(400).json({
        error: 'Choisissez une condition d’éligibilité pour un badge réclamable ou automatique.',
      });
    }
    if (
      (ruleType === 'account_before_date' || ruleType === 'event_claim_window') &&
      !parseEndOfDateMs(ruleEndDate || ruleRefDate)
    ) {
      return res.status(400).json({
        error: 'Veuillez saisir une date limite valide (AAAA-MM-JJ) pour cette règle.',
      });
    }
    if (
      (ruleType === 'account_before_date' || ruleType === 'event_claim_window') &&
      ruleRefDate &&
      ruleEndDate &&
      parseDbDateMs(ruleRefDate) &&
      parseEndOfDateMs(ruleEndDate) &&
      parseDbDateMs(ruleRefDate) > parseEndOfDateMs(ruleEndDate)
    ) {
      return res.status(400).json({
        error: 'La date de début doit être antérieure à la date limite.',
      });
    }
    if (ruleType === 'account_early_weeks' && ruleRefDate && !parseDbDateMs(ruleRefDate)) {
      return res.status(400).json({ error: 'Date de départ invalide (format AAAA-MM-JJ).' });
    }

    const finalRuleVal =
      ruleType === 'account_early_weeks' || ruleType === 'account_age_days' || ruleType === 'tickets_rated'
        ? Math.max(1, ruleValue || 1)
        : 0;

    await execSql(
      `UPDATE badges
       SET name = ?, description = ?, icon = ?, color = ?, attribution_mode = ?,
           rule_type = ?, rule_value = ?, rule_ref_date = ?, rule_end_date = ?, is_active = ?,
           updated_at = UTC_TIMESTAMP()
       WHERE id = ?`,
      [
        name,
        description,
        icon,
        color,
        attributionMode,
        ruleType,
        finalRuleVal,
        ruleRefDate,
        ruleEndDate,
        isActive ? 1 : 0,
        id,
      ]
    );

    let autoAwardedCount = 0;
    if (isActive && attributionMode === 'automatic' && req.body?.auto_apply_now === true) {
      autoAwardedCount = await syncAutomaticBadgeForAllUsers(id);
    }

    await recordAdminLog(
      req,
      'badges',
      `Badge « ${name} » modifié`,
      `Statut : ${isActive ? 'Actif' : 'Inactif'} · Mode : ${attributionMode}`
    );

    res.json({
      message:
        autoAwardedCount > 0
          ? `Badge « ${name} » mis à jour et attribué à ${autoAwardedCount} joueur(s).`
          : `Badge « ${name} » mis à jour.`,
      badges: await listAllBadgesAdmin(),
    });
  })
);

router.delete(
  '/api/admin/badges/:id',
  requireAdmin,
  requirePermission('badges_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant de badge invalide.' });
    }
    const existing = await queryOne('SELECT id, name FROM badges WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Badge introuvable.' });
    }

    await execSql('DELETE FROM badges WHERE id = ?', [id]);
    await recordAdminLog(req, 'badges', `Badge « ${existing.name} » supprimé`, '');

    res.json({
      message: `Badge « ${existing.name} » supprimé.`,
      badges: await listAllBadgesAdmin(),
    });
  })
);

router.post(
  '/api/admin/badges/:id/sync-auto',
  requireAdmin,
  requirePermission('badges_manage'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant de badge invalide.' });
    }
    const existing = await queryOne('SELECT * FROM badges WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Badge introuvable.' });
    }
    if (!existing.is_active) {
      return res.status(400).json({ error: 'Activez ce badge avant de lancer une attribution automatique.' });
    }
    if (existing.rule_type === 'manual') {
      return res.status(400).json({
        error: 'Ce badge ne possède aucune règle automatique à évaluer.',
      });
    }

    const awardedCount = await syncAutomaticBadgeForAllUsers(id);
    await recordAdminLog(
      req,
      'badges',
      `Synchronisation auto du badge « ${existing.name} »`,
      `${awardedCount} nouveau(x) titulaire(s)`
    );

    res.json({
      message:
        awardedCount > 0
          ? `${awardedCount} joueur(s) éligible(s) viennent de recevoir « ${existing.name} ».`
          : `Aucun nouveau joueur éligible à attribuer pour « ${existing.name} ».`,
      awarded_count: awardedCount,
      badges: await listAllBadgesAdmin(),
      holders: await listBadgeHolders(id),
    });
  })
);

router.post(
  '/api/admin/players/:id/badges',
  requireAdmin,
  requireAnyPermission('badges_manage', 'players_manage'),
  asyncHandler(async (req, res) => {
    const playerId = Number(req.params.id);
    const badgeId = Number(req.body?.badge_id);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 240) : '';

    if (!Number.isInteger(playerId) || playerId <= 0 || !Number.isInteger(badgeId) || badgeId <= 0) {
      return res.status(400).json({ error: 'Identifiant joueur ou badge invalide.' });
    }

    const playerRow = await queryOne('SELECT id, pseudo FROM users WHERE id = ?', [playerId]);
    if (!playerRow) {
      return res.status(404).json({ error: 'Compte joueur introuvable.' });
    }
    const badgeRow = await queryOne('SELECT id, name FROM badges WHERE id = ?', [badgeId]);
    if (!badgeRow) {
      return res.status(404).json({ error: 'Badge introuvable.' });
    }

    const existingAward = await queryOne(
      'SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ?',
      [playerId, badgeId]
    );
    if (existingAward) {
      return res.status(409).json({
        error: `${playerRow.pseudo} possède déjà le badge « ${badgeRow.name} ».`,
      });
    }

    await execSql(
      `INSERT INTO user_badges (
         user_id, badge_id, awarded_source, awarded_by_admin_id, awarded_by_name, award_note
       ) VALUES (?, ?, 'manual', ?, ?, ?)`,
      [
        playerId,
        badgeId,
        req.admin.id,
        req.admin.name,
        note || `Attribué manuellement par ${req.admin.name}`,
      ]
    );

    await recordAdminLog(
      req,
      'badges',
      `Badge « ${badgeRow.name} » attribué à ${playerRow.pseudo}`,
      note || 'Attribution manuelle staff'
    );

    res.status(201).json({
      message: `Badge « ${badgeRow.name} » attribué à ${playerRow.pseudo}.`,
      ...(await listAdminPlayersPayload()),
      detail: await getAdminPlayerDetail(playerId),
      badges: await listAllBadgesAdmin(),
      holders: await listBadgeHolders(badgeId),
    });
  })
);

router.delete(
  '/api/admin/players/:id/badges/:badgeId',
  requireAdmin,
  requireAnyPermission('badges_manage', 'players_manage'),
  asyncHandler(async (req, res) => {
    const playerId = Number(req.params.id);
    const badgeId = Number(req.params.badgeId);
    if (!Number.isInteger(playerId) || playerId <= 0 || !Number.isInteger(badgeId) || badgeId <= 0) {
      return res.status(400).json({ error: 'Identifiant joueur ou badge invalide.' });
    }

    const playerRow = await queryOne('SELECT id, pseudo FROM users WHERE id = ?', [playerId]);
    const badgeRow = await queryOne('SELECT id, name FROM badges WHERE id = ?', [badgeId]);
    if (!playerRow || !badgeRow) {
      return res.status(404).json({ error: 'Joueur ou badge introuvable.' });
    }

    const info = await execSql('DELETE FROM user_badges WHERE user_id = ? AND badge_id = ?', [
      playerId,
      badgeId,
    ]);
    if (info.affectedRows === 0) {
      return res.status(404).json({ error: 'Ce joueur ne possède pas ce badge.' });
    }

    await recordAdminLog(
      req,
      'badges',
      `Badge « ${badgeRow.name} » retiré à ${playerRow.pseudo}`,
      ''
    );

    res.json({
      message: `Badge « ${badgeRow.name} » retiré à ${playerRow.pseudo}.`,
      ...(await listAdminPlayersPayload()),
      detail: await getAdminPlayerDetail(playerId),
      badges: await listAllBadgesAdmin(),
      holders: await listBadgeHolders(badgeId),
    });
  })
);

// =====================================================================
// 3. Staff Dossiers & Sanctions Management
// =====================================================================
function formatStaffSanctionRow(row) {
  return {
    id: row.id,
    staff_admin_id: row.staff_admin_id,
    type: row.type,
    severity: row.severity || 'Modéré',
    reason: row.reason,
    duration_label: row.duration_label || '',
    expires_at: row.expires_at || null,
    is_active: Boolean(row.is_active),
    issued_by_id: row.issued_by_id ?? null,
    issued_by_name: row.issued_by_name || 'Direction',
    resolved_by_name: row.resolved_by_name || '',
    resolved_at: row.resolved_at || null,
    created_at: row.created_at,
  };
}

async function listStaffDossiersPayload() {
  await syncExpiredStaffSanctions();
  const rows = await queryAll(
    `SELECT
       a.id, a.name, a.email, a.specialty, COALESCE(a.show_on_team, 1) AS show_on_team,
       a.role_id, a.created_at,
       r.name AS role_name, r.color AS role_color, r.name_html AS role_name_html,
       COALESCE(r.is_founder, 0) AS is_founder,
       (
         SELECT COUNT(DISTINCT t.id)
         FROM tickets t
         WHERE t.handled_by_admin_id = a.id
            OR EXISTS (SELECT 1 FROM ticket_messages tm WHERE tm.ticket_id = t.id AND tm.admin_id = a.id)
       ) AS tickets_handled_count,
       (
         SELECT COUNT(DISTINCT t.id)
         FROM tickets t
         WHERE t.status = 'Fermé'
           AND (
             t.handled_by_admin_id = a.id
             OR EXISTS (SELECT 1 FROM ticket_messages tm WHERE tm.ticket_id = t.id AND tm.admin_id = a.id)
           )
       ) AS tickets_closed_count,
       (
         SELECT COUNT(DISTINCT t.id)
         FROM tickets t
         WHERE (
             t.handled_by_admin_id = a.id
             OR EXISTS (SELECT 1 FROM ticket_messages tm WHERE tm.ticket_id = t.id AND tm.admin_id = a.id)
           )
           AND t.updated_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 DAY)
       ) AS tickets_7d_count,
       (SELECT COUNT(*) FROM ticket_messages tm WHERE tm.admin_id = a.id) AS messages_sent_count,
       (
         SELECT AVG(GREATEST(0, TIMESTAMPDIFF(MINUTE, t2.created_at, first_msg.first_at)))
         FROM (
           SELECT tm2.ticket_id, MIN(tm2.created_at) AS first_at
           FROM ticket_messages tm2
           WHERE tm2.admin_id = a.id
           GROUP BY tm2.ticket_id
         ) first_msg
         JOIN tickets t2 ON t2.id = first_msg.ticket_id
       ) AS avg_response_minutes,
       (SELECT COUNT(*) FROM ticket_ratings tr WHERE tr.staff_admin_id = a.id) AS ratings_count,
       (SELECT COUNT(*) FROM ticket_ratings tr WHERE tr.staff_admin_id = a.id AND tr.rating >= 4) AS positive_ratings_count,
       (SELECT AVG(tr.rating) FROM ticket_ratings tr WHERE tr.staff_admin_id = a.id) AS average_rating,
       (SELECT COUNT(*) FROM admin_logs al WHERE al.actor_id = a.id) AS actions_count,
       (SELECT COUNT(*) FROM admin_logs al WHERE al.actor_id = a.id AND al.created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 DAY)) AS actions_7d_count,
       (SELECT COUNT(*) FROM staff_sanctions ss WHERE ss.staff_admin_id = a.id AND ss.is_active = 1) AS active_sanctions_count,
       (SELECT COUNT(*) FROM staff_sanctions ss WHERE ss.staff_admin_id = a.id) AS total_sanctions_count,
       (SELECT COUNT(*) FROM staff_sanctions ss WHERE ss.staff_admin_id = a.id AND ss.type = 'Suspension' AND ss.is_active = 1) AS active_suspensions_count,
       (SELECT COUNT(*) FROM staff_dossier_notes sn WHERE sn.staff_admin_id = a.id) AS notes_count
     FROM admins a
     LEFT JOIN staff_roles r ON r.id = a.role_id
     ORDER BY COALESCE(r.sort_order, 99) ASC, a.id ASC`
  );

  const staff = rows.map((row) => ({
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
    tickets_handled_count: Number(row.tickets_handled_count || 0),
    tickets_closed_count: Number(row.tickets_closed_count || 0),
    tickets_7d_count: Number(row.tickets_7d_count || 0),
    messages_sent_count: Number(row.messages_sent_count || 0),
    avg_response_minutes:
      row.avg_response_minutes === null || row.avg_response_minutes === undefined
        ? null
        : Math.round(Number(row.avg_response_minutes)),
    ratings_count: Number(row.ratings_count || 0),
    positive_ratings_count: Number(row.positive_ratings_count || 0),
    average_rating:
      row.average_rating === null || row.average_rating === undefined
        ? null
        : Math.round(Number(row.average_rating) * 10) / 10,
    actions_count: Number(row.actions_count || 0),
    actions_7d_count: Number(row.actions_7d_count || 0),
    active_sanctions_count: Number(row.active_sanctions_count || 0),
    total_sanctions_count: Number(row.total_sanctions_count || 0),
    is_staff_suspended: Number(row.active_suspensions_count || 0) > 0,
    notes_count: Number(row.notes_count || 0),
  }));

  const roleRows = await queryAll('SELECT * FROM staff_roles ORDER BY sort_order ASC, name ASC');

  return {
    staff,
    roles: roleRows.map((row) => formatRoleRow(row)),
  };
}

async function getStaffDossierDetail(staffAdminId) {
  const payload = await listStaffDossiersPayload();
  const staff = payload.staff.find((s) => Number(s.id) === Number(staffAdminId));
  if (!staff) return null;

  const ratingRows = await queryAll(
    `SELECT tr.id, tr.ticket_id, COALESCE(t.subject, '') AS ticket_subject,
            COALESCE(t.category, '') AS ticket_category,
            tr.staff_admin_id, tr.staff_name, tr.user_id, tr.player_pseudo,
            tr.rating, tr.comment, tr.created_at
     FROM ticket_ratings tr
     LEFT JOIN tickets t ON t.id = tr.ticket_id
     WHERE tr.staff_admin_id = ?
     ORDER BY tr.id DESC`,
    [staffAdminId]
  );
  const ratings = ratingRows.map((r) => ({ ...r, rating: Number(r.rating) }));

  const sanctionRows = await queryAll(
    `SELECT *
     FROM staff_sanctions
     WHERE staff_admin_id = ?
     ORDER BY is_active DESC, id DESC`,
    [staffAdminId]
  );
  const sanctions = sanctionRows.map(formatStaffSanctionRow);

  const notes = await queryAll(
    `SELECT id, staff_admin_id, author_admin_id, author_name, content, created_at
     FROM staff_dossier_notes
     WHERE staff_admin_id = ?
     ORDER BY id DESC`,
    [staffAdminId]
  );

  const recentLogs = await queryAll(
    `SELECT l.id, l.actor_id, l.actor_name, l.actor_role_name,
            COALESCE(r.name_html, '') AS actor_role_html,
            l.category, l.action, l.details, l.created_at
     FROM admin_logs l
     LEFT JOIN admins a ON a.id = l.actor_id
     LEFT JOIN staff_roles r ON r.id = a.role_id
     WHERE l.actor_id = ?
     ORDER BY l.id DESC
     LIMIT 25`,
    [staffAdminId]
  );

  return {
    staff,
    ratings,
    sanctions,
    notes,
    recent_logs: recentLogs,
  };
}

router.get(
  '/api/admin/staff-dossiers',
  requireAdmin,
  requireAnyPermission('staff_dossiers_view', 'staff_dossiers_sanction'),
  asyncHandler(async (_req, res) => {
    res.json(await listStaffDossiersPayload());
  })
);

router.get(
  '/api/admin/staff-dossiers/:id',
  requireAdmin,
  requireAnyPermission('staff_dossiers_view', 'staff_dossiers_sanction'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant staff invalide.' });
    }
    const detail = await getStaffDossierDetail(id);
    if (!detail) {
      return res.status(404).json({ error: 'Dossier staff introuvable.' });
    }
    res.json(detail);
  })
);

router.post(
  '/api/admin/staff-dossiers/:id/sanctions',
  requireAdmin,
  requirePermission('staff_dossiers_sanction'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant staff invalide.' });
    }

    const type = typeof req.body?.type === 'string' ? req.body.type.trim() : '';
    const severity = typeof req.body?.severity === 'string' ? req.body.severity.trim() : 'Modéré';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    const duration = typeof req.body?.duration === 'string' ? req.body.duration.trim() : '7d';
    const demoteToRoleId =
      typeof req.body?.demote_to_role_id === 'string' ? req.body.demote_to_role_id.trim() : '';

    const allowedTypes = ['Avertissement', 'Blâme', 'Rétrogradation', 'Suspension'];
    const allowedSeverities = ['Mineur', 'Modéré', 'Grave'];
    if (!allowedTypes.includes(type)) {
      return res.status(400).json({ error: 'Type de sanction staff invalide.' });
    }
    if (!allowedSeverities.includes(severity)) {
      return res.status(400).json({ error: 'Gravité invalide.' });
    }
    if (reason.length < 3 || reason.length > 1000) {
      return res.status(400).json({
        error: 'Le motif de la sanction doit contenir entre 3 et 1000 caractères.',
      });
    }

    const target = await queryOne('SELECT * FROM admins WHERE id = ?', [id]);
    if (!target) {
      return res.status(404).json({ error: 'Membre staff introuvable.' });
    }
    if (Number(target.id) === Number(req.admin.id)) {
      return res.status(400).json({
        error: 'Vous ne pouvez pas appliquer une sanction sur votre propre dossier staff.',
      });
    }
    const targetRole = await queryOne('SELECT * FROM staff_roles WHERE id = ?', [target.role_id]);
    if (targetRole?.is_founder && !req.admin.is_founder) {
      return res.status(403).json({
        error: 'Seul un Fondateur peut sanctionner un autre Fondateur.',
      });
    }

    let expiresAt = null;
    let durationLabel = '';
    if (type === 'Suspension') {
      const durationMap = {
        '24h': { ms: 24 * 60 * 60 * 1000, label: '24 heures' },
        '3d': { ms: 3 * 24 * 60 * 60 * 1000, label: '3 jours' },
        '7d': { ms: 7 * 24 * 60 * 60 * 1000, label: '7 jours' },
        '14d': { ms: 14 * 24 * 60 * 60 * 1000, label: '14 jours' },
        '30d': { ms: 30 * 24 * 60 * 60 * 1000, label: '30 jours' },
        permanent: { ms: null, label: 'Permanente' },
      };
      const chosen = durationMap[duration] || durationMap['7d'];
      durationLabel = chosen.label;
      if (chosen.ms) {
        expiresAt = toMysqlDatetime(Date.now() + chosen.ms);
      }
    }

    let nextRoleRow = null;
    if (type === 'Rétrogradation' && demoteToRoleId) {
      nextRoleRow = await queryOne('SELECT * FROM staff_roles WHERE id = ?', [demoteToRoleId]);
      if (!nextRoleRow) {
        return res.status(400).json({ error: 'Rôle cible de rétrogradation introuvable.' });
      }
      if (nextRoleRow.is_founder && !req.admin.is_founder) {
        return res.status(403).json({ error: 'Rôle cible non autorisé.' });
      }
    }

    const actor = getAdminActor(req);
    await withTransaction(async (conn) => {
      await execSql(
        `INSERT INTO staff_sanctions (staff_admin_id, type, severity, reason, duration_label, expires_at, is_active, issued_by_id, issued_by_name)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [target.id, type, severity, reason, durationLabel, expiresAt, req.admin.id, actor.name],
        conn
      );

      if (type === 'Suspension') {
        await execSql("DELETE FROM sessions WHERE role = 'admin' AND user_id = ?", [target.id], conn);
      }

      if (type === 'Rétrogradation' && nextRoleRow) {
        await execSql('UPDATE admins SET role_id = ? WHERE id = ?', [nextRoleRow.id, target.id], conn);
        await execSql(
          'UPDATE team_members SET role_id = ? WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))',
          [nextRoleRow.id, target.name],
          conn
        );
      }
    });

    const detailLabel = nextRoleRow
      ? `${type} (${severity}) — Nouveau rôle : ${nextRoleRow.name} · ${reason}`
      : durationLabel
        ? `${type} (${durationLabel}) · ${reason}`
        : `${type} (${severity}) · ${reason}`;

    await recordAdminLog(
      req,
      'staff',
      `Sanction staff [${type}] appliquée à « ${target.name} »`,
      detailLabel
    );

    sendDiscordWebhook('sanctions', {
      title: `Sanction staff — ${target.name}`,
      color: type === 'Suspension' ? 0xf43f5e : 0xd97706,
      fields: [
        { name: 'Membre staff', value: target.name, inline: true },
        { name: 'Type', value: type, inline: true },
        { name: 'Par', value: actor.name, inline: true },
        { name: 'Motif', value: reason.slice(0, 700), inline: false },
      ],
    });

    res.status(201).json({
      message: `Sanction « ${type} » enregistrée sur le dossier de ${target.name}.`,
      ...(await listStaffDossiersPayload()),
      detail: await getStaffDossierDetail(target.id),
    });
  })
);

router.patch(
  '/api/admin/staff-dossiers/:id/sanctions/:sanctionId',
  requireAdmin,
  requirePermission('staff_dossiers_sanction'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const sanctionId = Number(req.params.sanctionId);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(sanctionId) || sanctionId <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }
    const existing = await queryOne(
      'SELECT * FROM staff_sanctions WHERE id = ? AND staff_admin_id = ?',
      [sanctionId, id]
    );
    const target = await queryOne('SELECT id, name FROM admins WHERE id = ?', [id]);
    if (!existing || !target) {
      return res.status(404).json({ error: 'Sanction staff introuvable.' });
    }

    const nextActive =
      typeof req.body?.is_active === 'boolean'
        ? req.body.is_active
          ? 1
          : 0
        : existing.is_active
          ? 0
          : 1;
    const actor = getAdminActor(req);

    await execSql(
      `UPDATE staff_sanctions
       SET is_active = ?,
           resolved_by_name = ?,
           resolved_at = CASE WHEN ? = 0 THEN UTC_TIMESTAMP() ELSE NULL END
       WHERE id = ? AND staff_admin_id = ?`,
      [nextActive, nextActive ? '' : actor.name, nextActive, sanctionId, id]
    );

    await recordAdminLog(
      req,
      'staff',
      nextActive
        ? `Sanction staff #${sanctionId} réactivée pour « ${target.name} »`
        : `Sanction staff #${sanctionId} levée/classée résolue pour « ${target.name} »`,
      existing.type
    );

    res.json({
      message: nextActive ? 'Sanction réactivée.' : 'Sanction levée / classée résolue.',
      ...(await listStaffDossiersPayload()),
      detail: await getStaffDossierDetail(id),
    });
  })
);

router.delete(
  '/api/admin/staff-dossiers/:id/sanctions/:sanctionId',
  requireAdmin,
  requirePermission('staff_dossiers_sanction'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const sanctionId = Number(req.params.sanctionId);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(sanctionId) || sanctionId <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }
    const existing = await queryOne(
      'SELECT * FROM staff_sanctions WHERE id = ? AND staff_admin_id = ?',
      [sanctionId, id]
    );
    const target = await queryOne('SELECT id, name FROM admins WHERE id = ?', [id]);
    if (!existing || !target) {
      return res.status(404).json({ error: 'Sanction introuvable.' });
    }

    await execSql('DELETE FROM staff_sanctions WHERE id = ? AND staff_admin_id = ?', [
      sanctionId,
      id,
    ]);
    await recordAdminLog(
      req,
      'staff',
      `Sanction staff #${sanctionId} supprimée du dossier de « ${target.name} »`
    );

    res.json({
      message: 'Sanction supprimée du dossier staff.',
      ...(await listStaffDossiersPayload()),
      detail: await getStaffDossierDetail(id),
    });
  })
);

router.post(
  '/api/admin/staff-dossiers/:id/notes',
  requireAdmin,
  requirePermission('staff_dossiers_sanction'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant staff invalide.' });
    }
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (content.length < 3 || content.length > 2000) {
      return res.status(400).json({
        error: 'La note doit contenir entre 3 et 2000 caractères.',
      });
    }
    const target = await queryOne('SELECT id, name FROM admins WHERE id = ?', [id]);
    if (!target) {
      return res.status(404).json({ error: 'Membre staff introuvable.' });
    }

    const actor = getAdminActor(req);
    await execSql(
      `INSERT INTO staff_dossier_notes (staff_admin_id, author_admin_id, author_name, content)
       VALUES (?, ?, ?, ?)`,
      [id, req.admin.id, actor.name, content]
    );

    await recordAdminLog(req, 'staff', `Note ajoutée au dossier staff de « ${target.name} »`);

    res.status(201).json({
      message: 'Note ajoutée au dossier staff.',
      ...(await listStaffDossiersPayload()),
      detail: await getStaffDossierDetail(id),
    });
  })
);

router.delete(
  '/api/admin/staff-dossiers/:id/notes/:noteId',
  requireAdmin,
  requirePermission('staff_dossiers_sanction'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const noteId = Number(req.params.noteId);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(noteId) || noteId <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }
    const existing = await queryOne(
      'SELECT id FROM staff_dossier_notes WHERE id = ? AND staff_admin_id = ?',
      [noteId, id]
    );
    if (!existing) {
      return res.status(404).json({ error: 'Note introuvable.' });
    }
    await execSql('DELETE FROM staff_dossier_notes WHERE id = ? AND staff_admin_id = ?', [
      noteId,
      id,
    ]);
    res.json({
      message: 'Note supprimée.',
      ...(await listStaffDossiersPayload()),
      detail: await getStaffDossierDetail(id),
    });
  })
);

export default router;
