import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import {
  queryAll,
  queryOne,
  execSql,
  toMysqlDatetime,
  isDbConnectionError,
} from './db.mjs';

export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const AUTO_SUSPEND_WARN_THRESHOLD = 3;
export const WARN_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

// --- Password & Recovery Key Crypto ---
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string' || !storedHash.includes(':')) {
    return false;
  }
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuffer = Buffer.from(keyHex, 'hex');
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

const RECOVERY_KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRecoveryKey() {
  const groups = [];
  for (let g = 0; g < 4; g += 1) {
    let chunk = '';
    for (let i = 0; i < 4; i += 1) {
      chunk += RECOVERY_KEY_ALPHABET[crypto.randomInt(0, RECOVERY_KEY_ALPHABET.length)];
    }
    groups.push(chunk);
  }
  return `NOC-${groups.join('-')}`;
}

export function normalizeRecoveryKey(rawKey) {
  if (typeof rawKey !== 'string') return '';
  const cleaned = rawKey.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length === 16) {
    return `NOC${cleaned}`;
  }
  return cleaned;
}

export function hashRecoveryKey(rawKey) {
  const normalized = normalizeRecoveryKey(rawKey);
  if (!normalized || normalized.length < 16) {
    throw new Error('Clé de sécurité invalide.');
  }
  return hashPassword(normalized);
}

export function verifyRecoveryKey(rawKey, storedHash) {
  const normalized = normalizeRecoveryKey(rawKey);
  if (!normalized || !storedHash) return false;
  return verifyPassword(normalized, storedHash);
}

export function generateSixDigitCode() {
  return crypto.randomInt(100000, 1000000).toString();
}

export function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// --- Permissions & Staff Roles ---
export const PERMISSION_KEYS = [
  'tickets_view',
  'tickets_reply',
  'tickets_close',
  'tickets_delete',
  'apps_view',
  'apps_review',
  'apps_delete',
  'offers_manage',
  'team_manage',
  'team_add',
  'team_edit',
  'team_delete',
  'rules_manage',
  'players_manage',
  'badges_manage',
  'channels_manage',
  'logs_view',
  'roles_manage',
  'staff_dossiers_view',
  'staff_dossiers_sanction',
];

export function buildAllPermissions(defaultVal = false) {
  return Object.fromEntries(PERMISSION_KEYS.map((k) => [k, Boolean(defaultVal)]));
}

export function normalizePermissions(raw, forceFounder = false) {
  if (forceFounder) {
    return buildAllPermissions(true);
  }
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = {};
    }
  }
  const source = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  return Object.fromEntries(PERMISSION_KEYS.map((k) => [k, Boolean(source[k])]));
}

export const DEFAULT_ADMIN_PERMISSIONS = {
  tickets_view: true,
  tickets_reply: true,
  tickets_close: true,
  tickets_delete: true,
  apps_view: true,
  apps_review: true,
  apps_delete: true,
  offers_manage: true,
  team_manage: true,
  team_add: true,
  team_edit: true,
  team_delete: true,
  rules_manage: true,
  players_manage: true,
  badges_manage: true,
  channels_manage: true,
  logs_view: true,
  roles_manage: false,
  staff_dossiers_view: true,
  staff_dossiers_sanction: true,
};

export const DEFAULT_STAFF_ROLES = [
  {
    id: 'fondateur',
    name: 'Fondateur',
    color: 'amber',
    name_html:
      '<span style="color: #ff5600; background: transparent url(/assets/sparkles.gif); text-shadow: 0 0 8px currentColor;">{name}</span>',
    is_founder: 1,
    is_system: 1,
    sort_order: 1,
    permissions: buildAllPermissions(true),
  },
  {
    id: 'co_fondateur',
    name: 'Co-Fondateur',
    color: 'zinc',
    name_html:
      '<span style="color: #101315; background: transparent url(/assets/sparkles.gif); text-shadow: 0 0 8px currentColor;">{name}</span>',
    is_founder: 0,
    is_system: 1,
    sort_order: 2,
    permissions: buildAllPermissions(true),
  },
  {
    id: 'directeur_general',
    name: 'Directeur Général',
    color: 'sky',
    name_html:
      '<span style="color: #5d02ff; background: transparent url(/assets/sparkles.gif); text-shadow: 0 0 8px currentColor;">{name}</span>',
    is_founder: 0,
    is_system: 1,
    sort_order: 3,
    permissions: { ...DEFAULT_ADMIN_PERMISSIONS, roles_manage: true },
  },
  {
    id: 'administrateur',
    name: 'Administrateur',
    color: 'rose',
    name_html:
      '<span style="color: #ff00ec; background: transparent url(/assets/sparkles.gif); text-shadow: 0 0 8px currentColor;">{name}</span>',
    is_founder: 0,
    is_system: 1,
    sort_order: 4,
    permissions: { ...DEFAULT_ADMIN_PERMISSIONS },
  },
  {
    id: 'moderateur',
    name: 'Modérateur',
    color: 'emerald',
    name_html:
      '<span style="color: #a600ff; background: transparent url(/assets/sparkles.gif); text-shadow: 0 0 8px currentColor;">{name}</span>',
    is_founder: 0,
    is_system: 1,
    sort_order: 5,
    permissions: {
      tickets_view: true,
      tickets_reply: true,
      tickets_close: true,
      tickets_delete: false,
      apps_view: true,
      apps_review: true,
      apps_delete: false,
      offers_manage: false,
      team_manage: false,
      team_add: false,
      team_edit: false,
      team_delete: false,
      rules_manage: false,
      players_manage: false,
      badges_manage: false,
      channels_manage: true,
      logs_view: false,
      roles_manage: false,
      staff_dossiers_view: false,
      staff_dossiers_sanction: false,
    },
  },
  {
    id: 'helper',
    name: 'Helper',
    color: 'zinc',
    name_html:
      '<span style="color: #da5ad2; background: transparent url(/assets/sparkles.gif); text-shadow: 0 0 8px currentColor;">{name}</span>',
    is_founder: 0,
    is_system: 1,
    sort_order: 6,
    permissions: {
      tickets_view: true,
      tickets_reply: true,
      tickets_close: false,
      tickets_delete: false,
      apps_view: true,
      apps_review: false,
      apps_delete: false,
      offers_manage: false,
      team_manage: false,
      team_add: false,
      team_edit: false,
      team_delete: false,
      rules_manage: false,
      players_manage: false,
      badges_manage: false,
      channels_manage: false,
      logs_view: false,
      roles_manage: false,
      staff_dossiers_view: false,
      staff_dossiers_sanction: false,
    },
  },
  {
    id: 'membre',
    name: 'Membre',
    color: 'zinc',
    name_html: '',
    is_founder: 0,
    is_system: 1,
    sort_order: 7,
    permissions: buildAllPermissions(false),
  },
];

// --- Application Fields ---
export const QUESTION_KEYS = [
  'q1_motivation',
  'q2_why_you',
  'q3_qualities',
  'q4_flaws',
  'q5_server_interest',
  'q6_team_contribution',
  'q7_composure',
  'q8_teamwork',
  'q9_helper_role',
  'q10_ambition',
  'q11_insults',
  'q12_sanction_error',
  'q13_staff_abuse',
  'q14_deathmatch',
  'q15_combat_log',
  'q16_friend_impartiality',
  'q17_aggressive_player',
  'q18_ticket_surge',
  'q19_new_player',
  'q20_colleague_disagreement',
];

export const QUESTION_COLUMNS_SQL = QUESTION_KEYS.join(', ');
export const APPLICATION_SELECT_BASE = `id, user_id, pseudo, email, position, age, discord, has_microphone, was_staff_before,
  rp_seniority, rules_read, availability, experience, conflict_situation, impartiality_situation,
  urgency_situation, why_aetheria, strengths_weaknesses, motivation, ${QUESTION_COLUMNS_SQL},
  status, refusal_reason`;

// --- Sessions ---
export async function createSession(userId, role) {
  const now = Date.now();
  await execSql('DELETE FROM sessions WHERE expires_at < ?', [now]);
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = now + SESSION_TTL_MS;
  await execSql(
    'INSERT INTO sessions (token, user_id, role, expires_at) VALUES (?, ?, ?, ?)',
    [token, userId, role, expiresAt]
  );
  return token;
}

export async function getValidSession(token, expectedRole) {
  if (!token || typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token)) {
    return null;
  }
  const session = await queryOne(
    'SELECT token, user_id, role, expires_at FROM sessions WHERE token = ? AND role = ?',
    [token, expectedRole]
  );
  if (!session) return null;
  if (!session.expires_at || Number(session.expires_at) < Date.now()) {
    await execSql('DELETE FROM sessions WHERE token = ?', [token]);
    return null;
  }
  return session;
}

const verifiedAdminSessionCache = new Map();

export function cacheVerifiedAdminSession(token, adminProfile, expiresAt) {
  if (!token || !adminProfile) return;
  if (verifiedAdminSessionCache.size >= 500) {
    const firstKey = verifiedAdminSessionCache.keys().next().value;
    if (firstKey) verifiedAdminSessionCache.delete(firstKey);
  }
  verifiedAdminSessionCache.set(token, {
    admin: adminProfile,
    expiresAt: Number(expiresAt || Date.now() + SESSION_TTL_MS),
  });
}

export async function deleteSession(token) {
  if (!token || typeof token !== 'string') return;
  verifiedAdminSessionCache.delete(token);
  await execSql('DELETE FROM sessions WHERE token = ?', [token]);
}

export function extractBearer(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

// --- Rate Limiters ---
export function createRateLimiter({ windowMs = 60 * 1000, max = 5, keyPrefix = 'global' } = {}) {
  const buckets = new Map();

  return (req, res, next) => {
    const forwarded = req.headers['x-forwarded-for'];
    const clientIp =
      (typeof forwarded === 'string' && forwarded.split(',')[0].trim()) ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';
    const bucketKey = `${keyPrefix}:${req.path}:${clientIp}`;
    const now = Date.now();

    if (buckets.size > 1000) {
      for (const [k, entry] of buckets.entries()) {
        if (entry.resetAt <= now) buckets.delete(k);
      }
    }

    const current = buckets.get(bucketKey);
    if (!current || current.resetAt <= now) {
      buckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (current.count >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: `Trop de tentatives. Veuillez patienter ${retryAfterSec} secondes avant de réessayer.`,
      });
    }

    current.count += 1;
    return next();
  };
}

export const authRateLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 8, keyPrefix: 'auth' });
export const emailRateLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 5, keyPrefix: 'email' });
export const contactRateLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 5, keyPrefix: 'contact' });
export const apiRateLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 20, keyPrefix: 'community' });

// --- Email Helpers ---
export async function sendMailFromDb({ to, subject, html, text }) {
  const config = await queryOne('SELECT smtp_email, smtp_pass FROM smtp_config WHERE id = 1');
  if (!config || !config.smtp_email || !config.smtp_pass) {
    throw new Error('Configuration SMTP introuvable dans la base de données.');
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: config.smtp_email,
      pass: config.smtp_pass,
    },
  });

  await transporter.sendMail({
    from: `"Nocturna" <${config.smtp_email}>`,
    to,
    subject,
    text,
    html,
  });
}

export function buildEmailLayout({ title, intro, code, footerNote, bodyHtml }) {
  return `
    <div style="background-color:#050507;color:#f4f4f7;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;padding:32px 16px;">
      <div style="max-width:560px;margin:0 auto;background-color:#0c0c0f;border:1px solid #1f1f26;border-radius:12px;padding:32px;">
        <div style="font-size:18px;font-weight:700;color:#d97706;letter-spacing:0.02em;margin-bottom:20px;">
          Nocturna
        </div>
        <h1 style="font-size:22px;font-weight:600;color:#ffffff;margin:0 0 12px 0;">
          ${escapeHtml(title)}
        </h1>
        <p style="font-size:15px;line-height:1.6;color:#c2c2d1;margin:0 0 24px 0;">
          ${escapeHtml(intro)}
        </p>
        ${
          code
            ? `<div style="background-color:#050507;border:1px solid #d97706;border-radius:8px;padding:18px;text-align:center;margin-bottom:24px;">
                 <span style="font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:0.22em;color:#d97706;">${escapeHtml(code)}</span>
               </div>`
            : ''
        }
        ${bodyHtml || ''}
        <p style="font-size:13px;line-height:1.5;color:#8e8ea3;margin:20px 0 0 0;border-top:1px solid #1f1f26;padding-top:16px;">
          ${escapeHtml(footerNote)}
        </p>
      </div>
    </div>
  `;
}

// --- Date & Sanction Sync Helpers ---
export function computeWarnExpiresAtMysql() {
  return toMysqlDatetime(Date.now() + WARN_DURATION_MS);
}

export function parseDbDateMs(rawStr) {
  if (!rawStr) return null;
  if (rawStr instanceof Date) {
    const ms = rawStr.getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof rawStr !== 'string') return null;
  const trimmed = rawStr.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const ms = Date.parse(`${trimmed}T00:00:00.000Z`);
    return Number.isNaN(ms) ? null : ms;
  }
  const isoLike = trimmed.includes('T')
    ? trimmed
    : `${trimmed.replace(' ', 'T')}${trimmed.endsWith('Z') ? '' : 'Z'}`;
  const ms = Date.parse(isoLike);
  return Number.isNaN(ms) ? null : ms;
}

export function parseEndOfDateMs(rawStr) {
  if (!rawStr) return null;
  if (rawStr instanceof Date) {
    const ms = rawStr.getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof rawStr !== 'string') return null;
  const trimmed = rawStr.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const ms = Date.parse(`${trimmed}T23:59:59.999Z`);
    return Number.isNaN(ms) ? null : ms;
  }
  return parseDbDateMs(trimmed);
}

export function formatBadgeFrDate(rawStrOrMs) {
  const ms = typeof rawStrOrMs === 'number' ? rawStrOrMs : parseDbDateMs(rawStrOrMs);
  if (!ms) return '';
  return new Date(ms).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export async function syncExpiredUserWarnings(userId = null) {
  const rows = userId
    ? await queryAll(
        'SELECT id, expires_at, created_at FROM user_warnings WHERE user_id = ? AND is_active = 1',
        [userId]
      )
    : await queryAll('SELECT id, expires_at, created_at FROM user_warnings WHERE is_active = 1');

  const now = Date.now();
  for (const row of rows) {
    let expiresMs = parseDbDateMs(row.expires_at);
    if (expiresMs === null) {
      const createdMs = parseDbDateMs(row.created_at);
      if (createdMs !== null) {
        expiresMs = createdMs + WARN_DURATION_MS;
        await execSql('UPDATE user_warnings SET expires_at = ? WHERE id = ?', [
          toMysqlDatetime(expiresMs),
          row.id,
        ]);
      }
    }
    if (expiresMs !== null && now >= expiresMs) {
      await execSql('UPDATE user_warnings SET is_active = 0 WHERE id = ?', [row.id]);
    }
  }
}

export async function syncUserSuspensionExpiry(userRow) {
  if (!userRow || !userRow.is_suspended || !userRow.suspended_until) {
    return userRow;
  }
  const expiresMs = parseDbDateMs(userRow.suspended_until);
  if (expiresMs !== null && Date.now() >= expiresMs) {
    const nextAppealStatus =
      userRow.suspension_appeal_status === 'pending'
        ? 'none'
        : userRow.suspension_appeal_status || 'none';
    await execSql(
      `UPDATE users
       SET is_suspended = 0, self_suspended = 0, suspension_reason = '', suspended_until = NULL, suspended_at = NULL, suspended_by_name = '',
           suspension_appeal_status = ?
       WHERE id = ?`,
      [nextAppealStatus, userRow.id]
    );
    return {
      ...userRow,
      is_suspended: 0,
      self_suspended: 0,
      suspension_reason: '',
      suspended_until: null,
      suspended_at: null,
      suspended_by_name: '',
      suspension_appeal_status: nextAppealStatus,
    };
  }
  return userRow;
}

export async function syncAllExpiredSanctions() {
  await syncExpiredUserWarnings();
  const suspendedRows = await queryAll(
    'SELECT * FROM users WHERE is_suspended = 1 AND suspended_until IS NOT NULL'
  );
  for (const row of suspendedRows) {
    await syncUserSuspensionExpiry(row);
  }
}

export function computeAccountStanding(isSuspended, activeWarningsCount) {
  if (isSuspended) {
    return { status: 'suspended', label: 'Suspendu' };
  }
  if (activeWarningsCount >= 2) {
    return { status: 'very_at_risk', label: 'Très à risque' };
  }
  if (activeWarningsCount === 1) {
    return { status: 'limited', label: 'Limité' };
  }
  return { status: 'good', label: 'Tout va bien' };
}

export async function listUserWarnings(userId) {
  await syncExpiredUserWarnings(userId);
  const rows = await queryAll(
    `SELECT id, user_id, admin_id, admin_name, severity, reason, is_active, expires_at,
            COALESCE(NULLIF(TRIM(appeal_status), ''), 'none') AS appeal_status,
            COALESCE(appeal_message, '') AS appeal_message,
            COALESCE(appeal_reply, '') AS appeal_reply,
            appeal_created_at,
            COALESCE(appeal_reviewed_by, '') AS appeal_reviewed_by,
            appeal_reviewed_at,
            created_at
     FROM user_warnings
     WHERE user_id = ?
     ORDER BY id DESC`,
    [userId]
  );
  return rows.map((w) => ({
    id: w.id,
    user_id: w.user_id,
    admin_id: w.admin_id ?? null,
    admin_name: w.admin_name || 'Staff',
    severity: w.severity || 'Modéré',
    reason: w.reason,
    is_active: Boolean(w.is_active),
    expires_at: w.expires_at || null,
    appeal_status: w.appeal_status || 'none',
    appeal_message: w.appeal_message || '',
    appeal_reply: w.appeal_reply || '',
    appeal_created_at: w.appeal_created_at || null,
    appeal_reviewed_by: w.appeal_reviewed_by || '',
    appeal_reviewed_at: w.appeal_reviewed_at || null,
    created_at: w.created_at,
  }));
}

export async function listUserStaffNotes(userId) {
  const rows = await queryAll(
    `SELECT id, user_id, admin_id, admin_name, content, created_at
     FROM user_staff_notes
     WHERE user_id = ?
     ORDER BY id DESC`,
    [userId]
  );
  return rows.map((n) => ({
    id: n.id,
    user_id: n.user_id,
    admin_id: n.admin_id ?? null,
    admin_name: n.admin_name || 'Staff',
    content: n.content,
    created_at: n.created_at,
  }));
}

// --- Badges Helpers ---
export const BADGE_ICON_KEYS = new Set([
  'award',
  'crown',
  'flame',
  'shield',
  'star',
  'sparkles',
  'heart',
  'ticket',
  'clock',
  'check',
]);
export const BADGE_COLOR_KEYS = new Set(['amber', 'emerald', 'sky', 'rose', 'violet']);
export const BADGE_ATTRIBUTION_MODES = new Set(['manual', 'claimable', 'automatic']);
export const BADGE_RULE_TYPES = new Set([
  'manual',
  'event_claim_window',
  'account_early_weeks',
  'account_before_date',
  'account_age_days',
  'verified_account',
  'clean_record',
  'tickets_rated',
  'application_accepted',
]);

export function slugifyBadgeName(value) {
  const base = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || 'badge';
}

export function formatBadgeRuleSummary(badge) {
  const ruleType = badge?.rule_type || 'manual';
  const mode = badge?.attribution_mode || 'manual';
  const val = Number(badge?.rule_value || 0);
  const ref = String(badge?.rule_ref_date || '').trim();
  const end = String(badge?.rule_end_date || '').trim();

  if (mode === 'manual' || ruleType === 'manual') {
    return 'Attribution manuelle par le staff';
  }
  switch (ruleType) {
    case 'event_claim_window': {
      const endTarget = end || ref;
      if (ref && end) {
        return `Période : disponible du ${formatBadgeFrDate(ref)} au ${formatBadgeFrDate(end)}`;
      }
      return endTarget
        ? `Date limite : disponible jusqu’au ${formatBadgeFrDate(endTarget)}`
        : 'Date limite non définie';
    }
    case 'account_early_weeks': {
      const weeks = Math.max(1, val || 1);
      const refText = ref ? ` (à partir du ${formatBadgeFrDate(ref)})` : " (dès l'ouverture)";
      return `Compte créé dans les ${weeks} première${weeks > 1 ? 's' : ''} semaine${weeks > 1 ? 's' : ''}${refText}`;
    }
    case 'account_before_date': {
      const cutoff = end || ref;
      if (ref && end) {
        return `Compte créé entre le ${formatBadgeFrDate(ref)} et le ${formatBadgeFrDate(end)}`;
      }
      return cutoff ? `Compte créé jusqu’au ${formatBadgeFrDate(cutoff)}` : 'Date limite non définie';
    }
    case 'account_age_days': {
      const days = Math.max(1, val || 1);
      return `Ancienneté du compte d’au moins ${days} jour${days > 1 ? 's' : ''}`;
    }
    case 'verified_account':
      return 'Compte vérifié par e-mail';
    case 'clean_record':
      return 'Compte vérifié, non suspendu et 0 avertissement actif';
    case 'tickets_rated': {
      const count = Math.max(1, val || 1);
      return `Avoir évalué au moins ${count} ticket${count > 1 ? 's' : ''} support`;
    }
    case 'application_accepted':
      return 'Avoir au moins une candidature acceptée';
    default:
      return 'Condition personnalisée';
  }
}

export function formatBadgeDefinitionRow(row) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description || '',
    icon: BADGE_ICON_KEYS.has(row.icon) ? row.icon : 'award',
    color: BADGE_COLOR_KEYS.has(row.color) ? row.color : 'amber',
    attribution_mode: BADGE_ATTRIBUTION_MODES.has(row.attribution_mode)
      ? row.attribution_mode
      : 'manual',
    rule_type: BADGE_RULE_TYPES.has(row.rule_type) ? row.rule_type : 'manual',
    rule_value: Number(row.rule_value || 0),
    rule_ref_date: row.rule_ref_date || '',
    rule_end_date: row.rule_end_date || '',
    rule_summary: formatBadgeRuleSummary(row),
    is_active: Boolean(row.is_active),
    sort_order: Number(row.sort_order || 0),
    holders_count: Number(row.holders_count || 0),
    created_by_name: row.created_by_name || 'Direction',
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function getBadgeEvaluationContextForUser(userId, earliestUserMsOverride = null) {
  const userRow = await queryOne(
    'SELECT id, is_verified, is_suspended, created_at FROM users WHERE id = ?',
    [userId]
  );
  if (!userRow) return null;

  const warningsRow = await queryOne(
    'SELECT COUNT(*) AS count FROM user_warnings WHERE user_id = ? AND is_active = 1',
    [userId]
  );
  const ratedRow = await queryOne(
    'SELECT COUNT(*) AS count FROM ticket_ratings WHERE user_id = ?',
    [userId]
  );
  const acceptedRow = await queryOne(
    "SELECT COUNT(*) AS count FROM applications WHERE user_id = ? AND status = 'Acceptée'",
    [userId]
  );

  let earliestUserMs = earliestUserMsOverride;
  if (earliestUserMs === null) {
    const earliestRow = await queryOne('SELECT MIN(created_at) AS earliest FROM users');
    earliestUserMs = parseDbDateMs(earliestRow?.earliest) ?? Date.now();
  }

  return {
    userRow,
    activeWarningsCount: Number(warningsRow?.count || 0),
    ratedTicketsCount: Number(ratedRow?.count || 0),
    acceptedAppsCount: Number(acceptedRow?.count || 0),
    earliestUserMs,
  };
}

export function evaluateBadgeEligibilityWithContext(ctx, badgeRow) {
  if (!ctx || !badgeRow) {
    return { eligible: false, reason: 'Compte ou badge introuvable.' };
  }
  if (!badgeRow.is_active) {
    return { eligible: false, reason: 'Ce badge est actuellement désactivé.' };
  }
  if (badgeRow.attribution_mode === 'manual' || badgeRow.rule_type === 'manual') {
    return {
      eligible: false,
      reason: 'Attribué uniquement manuellement par un membre du staff.',
    };
  }

  const { userRow, activeWarningsCount, ratedTicketsCount, acceptedAppsCount, earliestUserMs } = ctx;
  const userCreatedMs = parseDbDateMs(userRow.created_at);

  switch (badgeRow.rule_type) {
    case 'event_claim_window': {
      if (!userRow.is_verified) {
        return { eligible: false, reason: 'Votre compte doit être vérifié par e-mail.' };
      }
      if (userRow.is_suspended) {
        return { eligible: false, reason: 'Indisponible pendant une suspension active.' };
      }
      const startMs =
        badgeRow.rule_ref_date && badgeRow.rule_end_date
          ? parseDbDateMs(badgeRow.rule_ref_date)
          : null;
      const endMs = parseEndOfDateMs(badgeRow.rule_end_date || badgeRow.rule_ref_date);
      if (!endMs) {
        return { eligible: false, reason: 'Date limite non configurée.' };
      }
      const now = Date.now();
      if (startMs && now < startMs) {
        return {
          eligible: false,
          reason: `Disponible à partir du ${formatBadgeFrDate(startMs)}.`,
        };
      }
      if (now > endMs) {
        return {
          eligible: false,
          reason: `Date limite dépassée (jusqu’au ${formatBadgeFrDate(endMs)}).`,
        };
      }
      return {
        eligible: true,
        reason: `Événement en cours — réclamable jusqu’au ${formatBadgeFrDate(endMs)}.`,
      };
    }
    case 'account_early_weeks': {
      const weeks = Math.max(1, Number(badgeRow.rule_value || 1));
      const refMs =
        parseDbDateMs(badgeRow.rule_ref_date) ??
        earliestUserMs ??
        parseDbDateMs(badgeRow.created_at) ??
        Date.now();
      const cutoffMs = refMs + weeks * 7 * 24 * 60 * 60 * 1000;
      if (!userCreatedMs || userCreatedMs > cutoffMs) {
        return {
          eligible: false,
          reason: `Réservé aux comptes créés jusqu’au ${formatBadgeFrDate(cutoffMs)}.`,
        };
      }
      return {
        eligible: true,
        reason: `Compte créé pendant la fenêtre des ${weeks} première${weeks > 1 ? 's' : ''} semaine${weeks > 1 ? 's' : ''}.`,
      };
    }
    case 'account_before_date': {
      const hasRange = Boolean(badgeRow.rule_ref_date && badgeRow.rule_end_date);
      const startMs = hasRange ? parseDbDateMs(badgeRow.rule_ref_date) : null;
      const cutoffMs = parseEndOfDateMs(badgeRow.rule_end_date || badgeRow.rule_ref_date);
      if (!cutoffMs) {
        return { eligible: false, reason: 'Date limite non configurée.' };
      }
      if (!userCreatedMs || (startMs && userCreatedMs < startMs) || userCreatedMs > cutoffMs) {
        return {
          eligible: false,
          reason: startMs
            ? `Réservé aux comptes créés entre le ${formatBadgeFrDate(startMs)} et le ${formatBadgeFrDate(cutoffMs)}.`
            : `Réservé aux comptes créés jusqu’au ${formatBadgeFrDate(cutoffMs)}.`,
        };
      }
      return {
        eligible: true,
        reason: startMs
          ? `Compte créé entre le ${formatBadgeFrDate(startMs)} et le ${formatBadgeFrDate(cutoffMs)}.`
          : `Compte créé jusqu’au ${formatBadgeFrDate(cutoffMs)}.`,
      };
    }
    case 'account_age_days': {
      const reqDays = Math.max(1, Number(badgeRow.rule_value || 1));
      const ageDays = userCreatedMs ? Math.max(0, Math.floor((Date.now() - userCreatedMs) / 86400000)) : 0;
      if (ageDays < reqDays) {
        return {
          eligible: false,
          reason: `Ancienneté actuelle : ${ageDays}/${reqDays} jour${reqDays > 1 ? 's' : ''}.`,
        };
      }
      return {
        eligible: true,
        reason: `Ancienneté atteinte (${ageDays} jour${ageDays > 1 ? 's' : ''}).`,
      };
    }
    case 'verified_account':
      return userRow.is_verified
        ? { eligible: true, reason: 'Compte vérifié.' }
        : { eligible: false, reason: 'Votre compte doit être vérifié par e-mail.' };
    case 'clean_record': {
      if (!userRow.is_verified) {
        return { eligible: false, reason: 'Votre compte doit d’abord être vérifié par e-mail.' };
      }
      if (userRow.is_suspended) {
        return { eligible: false, reason: 'Indisponible pendant une suspension active.' };
      }
      if (activeWarningsCount > 0) {
        return {
          eligible: false,
          reason: `Requiert 0 avertissement actif (${activeWarningsCount} actuellement).`,
        };
      }
      return { eligible: true, reason: 'Dossier sans sanction active.' };
    }
    case 'tickets_rated': {
      const minRatings = Math.max(1, Number(badgeRow.rule_value || 1));
      if (ratedTicketsCount < minRatings) {
        return {
          eligible: false,
          reason: `Progression : ${ratedTicketsCount}/${minRatings} ticket${minRatings > 1 ? 's' : ''} évalué${minRatings > 1 ? 's' : ''}.`,
        };
      }
      return {
        eligible: true,
        reason: `${ratedTicketsCount} ticket${ratedTicketsCount > 1 ? 's' : ''} évalué${ratedTicketsCount > 1 ? 's' : ''}.`,
      };
    }
    case 'application_accepted':
      return acceptedAppsCount > 0
        ? { eligible: true, reason: 'Candidature acceptée confirmée.' }
        : { eligible: false, reason: 'Requiert au moins une candidature acceptée.' };
    default:
      return { eligible: false, reason: 'Règle non reconnue.' };
  }
}

export async function syncAutomaticBadgesForUser(userId) {
  const autoBadges = await queryAll(
    `SELECT b.*
     FROM badges b
     WHERE b.is_active = 1
       AND b.attribution_mode = 'automatic'
       AND b.rule_type != 'manual'
       AND NOT EXISTS (
         SELECT 1 FROM user_badges ub WHERE ub.user_id = ? AND ub.badge_id = b.id
       )`,
    [userId]
  );
  if (autoBadges.length === 0) return 0;

  const ctx = await getBadgeEvaluationContextForUser(userId);
  if (!ctx) return 0;

  let awarded = 0;
  for (const badge of autoBadges) {
    const evalRes = evaluateBadgeEligibilityWithContext(ctx, badge);
    if (evalRes.eligible) {
      const res = await execSql(
        `INSERT IGNORE INTO user_badges (user_id, badge_id, awarded_source, awarded_by_name, award_note)
         VALUES (?, ?, 'auto', 'Système automatique', ?)`,
        [userId, badge.id, formatBadgeRuleSummary(badge)]
      );
      if (res.affectedRows > 0) awarded += 1;
    }
  }
  return awarded;
}

export async function syncAutomaticBadgeForAllUsers(badgeId) {
  const badgeRow = await queryOne('SELECT * FROM badges WHERE id = ?', [badgeId]);
  if (!badgeRow || !badgeRow.is_active || badgeRow.rule_type === 'manual') {
    return 0;
  }
  const earliestRow = await queryOne('SELECT MIN(created_at) AS earliest FROM users');
  const earliestUserMs = parseDbDateMs(earliestRow?.earliest) ?? Date.now();

  const candidateUsers = await queryAll(
    `SELECT u.id
     FROM users u
     WHERE NOT EXISTS (
       SELECT 1 FROM user_badges ub WHERE ub.user_id = u.id AND ub.badge_id = ?
     )`,
    [badgeId]
  );
  if (candidateUsers.length === 0) return 0;

  let awarded = 0;
  const summaryNote = formatBadgeRuleSummary(badgeRow);
  for (const row of candidateUsers) {
    const ctx = await getBadgeEvaluationContextForUser(row.id, earliestUserMs);
    const evalRes = evaluateBadgeEligibilityWithContext(ctx, badgeRow);
    if (evalRes.eligible) {
      const info = await execSql(
        `INSERT IGNORE INTO user_badges (user_id, badge_id, awarded_source, awarded_by_name, award_note)
         VALUES (?, ?, 'auto', 'Système automatique', ?)`,
        [row.id, badgeId, summaryNote]
      );
      if (info.affectedRows > 0) awarded += 1;
    }
  }
  return awarded;
}

export async function listEarnedBadgesForUser(userId) {
  const rows = await queryAll(
    `SELECT
       b.id,
       b.slug,
       b.name,
       b.description,
       b.icon,
       b.color,
       b.attribution_mode,
       b.rule_type,
       ub.awarded_source,
       ub.awarded_by_name,
       ub.award_note,
       ub.awarded_at
     FROM user_badges ub
     INNER JOIN badges b ON b.id = ub.badge_id
     WHERE ub.user_id = ? AND b.is_active = 1
     ORDER BY b.sort_order ASC, ub.id DESC`,
    [userId]
  );

  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description || '',
    icon: BADGE_ICON_KEYS.has(row.icon) ? row.icon : 'award',
    color: BADGE_COLOR_KEYS.has(row.color) ? row.color : 'amber',
    attribution_mode: BADGE_ATTRIBUTION_MODES.has(row.attribution_mode)
      ? row.attribution_mode
      : 'manual',
    rule_type: BADGE_RULE_TYPES.has(row.rule_type) ? row.rule_type : 'manual',
    awarded_source:
      row.awarded_source === 'claim' || row.awarded_source === 'auto'
        ? row.awarded_source
        : 'manual',
    awarded_by_name: row.awarded_by_name || '',
    award_note: row.award_note || '',
    awarded_at: row.awarded_at,
  }));
}

export async function listBadgesStatusForUser(userId, includeInactive = false) {
  await syncAutomaticBadgesForUser(userId);
  const ctx = await getBadgeEvaluationContextForUser(userId);
  if (!ctx) return [];

  const badgeRows = await queryAll(
    `SELECT
       b.*,
       (SELECT COUNT(*) FROM user_badges ub2 WHERE ub2.badge_id = b.id) AS holders_count
     FROM badges b
     ${includeInactive ? '' : 'WHERE b.is_active = 1'}
     ORDER BY b.sort_order ASC, b.id ASC`
  );

  const earnedRows = await queryAll(
    'SELECT badge_id, awarded_source, awarded_by_name, award_note, awarded_at FROM user_badges WHERE user_id = ?',
    [userId]
  );
  const earnedMap = new Map(earnedRows.map((r) => [r.badge_id, r]));

  return badgeRows.map((row) => {
    const def = formatBadgeDefinitionRow(row);
    const earnedRow = earnedMap.get(row.id) || null;
    const evalRes = evaluateBadgeEligibilityWithContext(ctx, row);
    const earned = Boolean(earnedRow);
    return {
      ...def,
      earned,
      awarded_at: earnedRow ? earnedRow.awarded_at : null,
      awarded_source: earnedRow
        ? earnedRow.awarded_source === 'claim' || earnedRow.awarded_source === 'auto'
          ? earnedRow.awarded_source
          : 'manual'
        : null,
      awarded_by_name: earnedRow?.awarded_by_name || '',
      award_note: earnedRow?.award_note || '',
      eligible: evalRes.eligible,
      can_claim: !earned && def.is_active && def.attribution_mode === 'claimable' && evalRes.eligible,
      eligibility_reason: evalRes.reason,
    };
  });
}

export async function listAllBadgesAdmin() {
  const rows = await queryAll(
    `SELECT
       b.*,
       (SELECT COUNT(*) FROM user_badges ub WHERE ub.badge_id = b.id) AS holders_count
     FROM badges b
     ORDER BY b.sort_order ASC, b.id ASC`
  );
  return rows.map(formatBadgeDefinitionRow);
}

export async function listBadgeHolders(badgeId) {
  const rows = await queryAll(
    `SELECT
       ub.user_id,
       u.pseudo,
       u.email,
       COALESCE(r.name, 'Membre') AS role_name,
       COALESCE(r.name_html, '') AS role_name_html,
       ub.awarded_source,
       ub.awarded_by_name,
       ub.award_note,
       ub.awarded_at
     FROM user_badges ub
     INNER JOIN users u ON u.id = ub.user_id
     LEFT JOIN staff_roles r ON r.id = COALESCE(NULLIF(TRIM(u.role_id), ''), 'membre')
     WHERE ub.badge_id = ?
     ORDER BY ub.id DESC`,
    [badgeId]
  );

  return rows.map((row) => ({
    user_id: row.user_id,
    pseudo: row.pseudo,
    email: row.email,
    role_name: row.role_name || 'Membre',
    role_name_html: typeof row.role_name_html === 'string' ? row.role_name_html : '',
    awarded_source:
      row.awarded_source === 'claim' || row.awarded_source === 'auto'
        ? row.awarded_source
        : 'manual',
    awarded_by_name: row.awarded_by_name || '',
    award_note: row.award_note || '',
    awarded_at: row.awarded_at,
  }));
}

// --- User Profile & Auth Middleware ---
export async function getUserRowById(userId) {
  return queryOne(
    `SELECT id, pseudo, email, role_id, is_verified, is_suspended,
            COALESCE(self_suspended, 0) AS self_suspended,
            suspension_reason, suspended_until, suspended_at, suspended_by_name,
            suspension_appeal_status, suspension_appeal_message, suspension_appeal_reply,
            suspension_appeal_created_at, suspension_appeal_reviewed_by, suspension_appeal_reviewed_at,
            COALESCE(two_factor_enabled, 0) AS two_factor_enabled,
            recovery_key_hash, recovery_key_updated_at,
            created_at
     FROM users
     WHERE id = ?`,
    [userId]
  );
}

export async function buildUserProfile(rawUserRow, includeWarnings = true) {
  const userRow = await syncUserSuspensionExpiry(rawUserRow);
  await syncExpiredUserWarnings(userRow.id);
  await syncAutomaticBadgesForUser(userRow.id);
  const roleId =
    typeof userRow?.role_id === 'string' && userRow.role_id.trim()
      ? userRow.role_id.trim()
      : 'membre';
  const roleRow =
    (await queryOne('SELECT id, name, name_html FROM staff_roles WHERE id = ?', [roleId])) ||
    (await queryOne("SELECT id, name, name_html FROM staff_roles WHERE id = 'membre'"));

  const warnings = includeWarnings ? await listUserWarnings(userRow.id) : [];
  let activeWarningsCount = 0;
  if (includeWarnings) {
    activeWarningsCount = warnings.filter((w) => w.is_active).length;
  } else {
    const warnCntRow = await queryOne(
      'SELECT COUNT(*) AS count FROM user_warnings WHERE user_id = ? AND is_active = 1',
      [userRow.id]
    );
    activeWarningsCount = Number(warnCntRow?.count || 0);
  }
  const isSuspended = Boolean(userRow.is_suspended);
  const isSelfSuspended = Boolean(isSuspended && userRow.self_suspended);
  const standing = computeAccountStanding(isSuspended, activeWarningsCount);
  const sessCntRow = await queryOne(
    "SELECT COUNT(*) AS count FROM sessions WHERE user_id = ? AND role = 'user' AND expires_at > ?",
    [userRow.id, Date.now()]
  );

  return {
    id: userRow.id,
    pseudo: userRow.pseudo,
    email: userRow.email,
    role_id: roleRow?.id || 'membre',
    role_name: roleRow?.name || 'Membre',
    role_name_html: typeof roleRow?.name_html === 'string' ? roleRow.name_html : '',
    is_verified: Boolean(userRow.is_verified),
    is_suspended: isSuspended,
    self_suspended: isSelfSuspended,
    two_factor_enabled: Boolean(userRow.two_factor_enabled),
    has_recovery_key: Boolean(userRow.recovery_key_hash),
    recovery_key_updated_at: userRow.recovery_key_updated_at || null,
    active_sessions_count: Number(sessCntRow?.count || 0),
    suspension_reason: userRow.suspension_reason || '',
    suspended_until: userRow.suspended_until || null,
    suspended_at: userRow.suspended_at || null,
    suspended_by_name: userRow.suspended_by_name || '',
    suspension_appeal_status: userRow.suspension_appeal_status || 'none',
    suspension_appeal_message: userRow.suspension_appeal_message || '',
    suspension_appeal_reply: userRow.suspension_appeal_reply || '',
    suspension_appeal_created_at: userRow.suspension_appeal_created_at || null,
    suspension_appeal_reviewed_by: userRow.suspension_appeal_reviewed_by || '',
    suspension_appeal_reviewed_at: userRow.suspension_appeal_reviewed_at || null,
    active_warnings_count: activeWarningsCount,
    warn_threshold: AUTO_SUSPEND_WARN_THRESHOLD,
    standing_status: standing.status,
    standing_label: isSelfSuspended ? 'En pause (auto-suspendu)' : standing.label,
    warnings,
    badges: await listEarnedBadgesForUser(userRow.id),
    created_at: userRow.created_at,
  };
}

export const requireUser = asyncHandler(async (req, res, next) => {
  const token = extractBearer(req);
  const session = await getValidSession(token, 'user');
  if (!session) {
    return res.status(401).json({ error: 'Authentification requise.' });
  }
  const user = await getUserRowById(session.user_id);
  if (!user || !user.is_verified) {
    await deleteSession(token);
    return res.status(401).json({ error: 'Session invalide ou compte non vérifié.' });
  }
  req.user = await buildUserProfile(user, true);
  req.sessionToken = token;
  next();
});

export function requireNotSuspended(req, res, next) {
  if (req.user?.is_suspended) {
    return res.status(403).json({
      error: `Votre compte est actuellement suspendu${
        req.user.suspension_reason ? ` (${req.user.suspension_reason})` : ''
      }. Consultez l’onglet « Statut du compte » dans votre Espace Membre.`,
      suspended: true,
    });
  }
  next();
}

// --- Role HTML Sanitization ---
function isPrivateCssHostname(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

function isSafeCssImageUrl(rawInner) {
  let inner = String(rawInner || '').trim();
  if (
    (inner.startsWith('"') && inner.endsWith('"')) ||
    (inner.startsWith("'") && inner.endsWith("'"))
  ) {
    inner = inner.slice(1, -1).trim();
  }
  if (!inner || inner.length > 400) return false;
  if (/["'()\\;\s<>]/.test(inner)) return false;
  if (/^\/assets\/[a-z0-9._-]+\.(gif|png|webp)$/i.test(inner) && !inner.includes('..')) {
    return true;
  }
  try {
    const parsed = new URL(inner);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (isPrivateCssHostname(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

function normalizeRoleHtmlInput(trimmed) {
  const clippedClosed = /^<(span|b|strong|i|em|u|s|font)\s+style=(["'])([^<>]+)<\/\1>$/i.exec(
    trimmed
  );
  if (clippedClosed) {
    const tag = clippedClosed[1];
    const body = clippedClosed[3]
      .trim()
      .replace(/^["']|["']$/g, '')
      .replace(/url\(\s*["']([^"'()]+)["']\s*\)/gi, 'url($1)');
    return `<${tag} style="${body}">{name}</${tag}>`;
  }
  const clippedOpen = /^<(span|b|strong|i|em|u|s|font)\s+style=(["'])([^<>]+)$/i.exec(trimmed);
  if (clippedOpen) {
    const tag = clippedOpen[1];
    const body = clippedOpen[3]
      .trim()
      .replace(/^["']|["']$/g, '')
      .replace(/url\(\s*["']([^"'()]+)["']\s*\)/gi, 'url($1)');
    return `<${tag} style="${body}">{name}</${tag}>`;
  }
  return trimmed;
}

export function sanitizeRoleNameHtml(raw) {
  if (raw === undefined || raw === null) {
    return { ok: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Le code HTML du rôle doit être une chaîne de caractères.' };
  }
  const value = normalizeRoleHtmlInput(raw.trim());
  if (!value) {
    return { ok: true, value: '' };
  }
  if (value.length > 600) {
    return { ok: false, error: 'Le code HTML du rôle ne doit pas dépasser 600 caractères.' };
  }
  if (
    /<\s*\/?\s*(script|style|iframe|object|embed|svg|math|template|link|meta|form|img|video|audio|source|picture|input|textarea|button|select|base|head|title|noscript)\b/i.test(
      value
    )
  ) {
    return {
      ok: false,
      error:
        'Balise HTML non autorisée. Utilisez uniquement des balises de texte (span, b, strong, i, em, u, s, font).',
    };
  }
  if (/\bon[a-z]+\s*=/i.test(value)) {
    return { ok: false, error: 'Les attributs d’événements JavaScript sont interdits.' };
  }
  if (
    /javascript\s*:|vbscript\s*:|data\s*:|expression\s*\(|image\s*\(|image-set\s*\(|@import|-moz-binding|behavior\s*:/i.test(
      value
    )
  ) {
    return {
      ok: false,
      error: 'Directive CSS ou protocole non autorisé dans le code HTML du rôle.',
    };
  }

  const openUrls = value.match(/url\s*\(/gi) || [];
  if (openUrls.length > 2) {
    return { ok: false, error: 'Maximum 2 URL d’image autorisées dans le style HTML du rôle.' };
  }
  const urlMatches = [...value.matchAll(/url\s*\(([^)]*)\)/gi)];
  if (urlMatches.length !== openUrls.length) {
    return { ok: false, error: 'Parenthèse url(...) invalide dans le code HTML du rôle.' };
  }
  for (const match of urlMatches) {
    if (!isSafeCssImageUrl(match[1])) {
      return {
        ok: false,
        error: 'Seules les URL publiques http:// ou https:// valides sont autorisées dans url(...).',
      };
    }
  }

  return { ok: true, value };
}

export function formatRoleRow(roleRow) {
  const isFounder = Boolean(roleRow?.is_founder);
  return {
    id: roleRow.id,
    name: roleRow.name,
    color: roleRow.color || 'amber',
    name_html: typeof roleRow.name_html === 'string' ? roleRow.name_html : '',
    permissions: normalizePermissions(roleRow.permissions_json, isFounder),
    is_founder: isFounder,
    is_system: Boolean(roleRow.is_system),
    sort_order: Number(roleRow.sort_order || 0),
  };
}

// --- Admin Profile & Guards ---
export async function buildAdminProfile(adminRow) {
  const roleRow =
    (await queryOne('SELECT * FROM staff_roles WHERE id = ?', [adminRow.role_id])) ||
    (await queryOne("SELECT * FROM staff_roles WHERE id = 'helper'")) || {
      id: 'fondateur',
      name: 'Fondateur',
      color: 'amber',
      name_html: '',
      is_founder: 1,
      permissions_json: JSON.stringify(buildAllPermissions(true)),
    };
  const formattedRole = formatRoleRow(roleRow);
  return {
    id: adminRow.id,
    email: adminRow.email,
    name: adminRow.name || formattedRole.name,
    role_id: formattedRole.id,
    role_name: formattedRole.name,
    role_color: formattedRole.color,
    role_name_html: formattedRole.name_html,
    is_founder: formattedRole.is_founder,
    permissions: formattedRole.permissions,
    has_recovery_key: Boolean(adminRow.recovery_key_hash),
    recovery_key_updated_at: adminRow.recovery_key_updated_at || null,
    created_at: adminRow.created_at,
  };
}

export function adminHasPermission(adminProfile, permKey) {
  if (!adminProfile) return false;
  if (adminProfile.is_founder) return true;
  return Boolean(adminProfile.permissions?.[permKey]);
}

export async function syncExpiredStaffSanctions() {
  await execSql(
    `UPDATE staff_sanctions
     SET is_active = 0,
         resolved_by_name = CASE WHEN resolved_by_name = '' THEN 'Expiration automatique' ELSE resolved_by_name END,
         resolved_at = COALESCE(resolved_at, UTC_TIMESTAMP())
     WHERE is_active = 1
       AND expires_at IS NOT NULL
       AND expires_at <= UTC_TIMESTAMP()`
  );
}

export async function getActiveStaffSuspension(adminId) {
  await syncExpiredStaffSanctions();
  return queryOne(
    `SELECT id, reason, expires_at
     FROM staff_sanctions
     WHERE staff_admin_id = ?
       AND type = 'Suspension'
       AND is_active = 1
     ORDER BY id DESC
     LIMIT 1`,
    [adminId]
  );
}

export const requireAdmin = asyncHandler(async (req, res, next) => {
  const token = extractBearer(req);
  const session = await getValidSession(token, 'admin');
  if (!session) {
    return res.status(401).json({ error: 'Accès administrateur requis.' });
  }
  const admin = await queryOne(
    'SELECT id, email, name, role_id, recovery_key_hash, recovery_key_updated_at, created_at FROM admins WHERE id = ?',
    [session.user_id]
  );
  if (!admin) {
    await deleteSession(token);
    return res.status(401).json({ error: 'Compte administrateur invalide.' });
  }
  const activeSuspension = await getActiveStaffSuspension(admin.id);
  if (activeSuspension) {
    await deleteSession(token);
    return res.status(403).json({
      error: `Accès staff suspendu : ${activeSuspension.reason || 'Sanction administrative en cours.'}`,
    });
  }
  req.admin = await buildAdminProfile(admin);
  req.sessionToken = token;
  cacheVerifiedAdminSession(token, req.admin, session.expires_at);
  next();
});

export const requireAdminAllowOfflineDb = asyncHandler(async (req, res, next) => {
  const token = extractBearer(req);
  if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
    return res.status(401).json({ error: 'Accès administrateur requis.' });
  }
  try {
    const session = await getValidSession(token, 'admin');
    if (!session) {
      verifiedAdminSessionCache.delete(token);
      return res.status(401).json({ error: 'Accès administrateur requis.' });
    }
    const admin = await queryOne(
      'SELECT id, email, name, role_id, recovery_key_hash, recovery_key_updated_at, created_at FROM admins WHERE id = ?',
      [session.user_id]
    );
    if (!admin) {
      await deleteSession(token);
      return res.status(401).json({ error: 'Compte administrateur invalide.' });
    }
    const activeSuspension = await getActiveStaffSuspension(admin.id);
    if (activeSuspension) {
      await deleteSession(token);
      return res.status(403).json({
        error: `Accès staff suspendu : ${activeSuspension.reason || 'Sanction administrative en cours.'}`,
      });
    }
    req.admin = await buildAdminProfile(admin);
    req.sessionToken = token;
    req.dbOffline = false;
    cacheVerifiedAdminSession(token, req.admin, session.expires_at);
    return next();
  } catch (err) {
    if (isDbConnectionError(err)) {
      const cached = verifiedAdminSessionCache.get(token);
      if (cached && cached.expiresAt > Date.now()) {
        req.admin = cached.admin;
        req.sessionToken = token;
        req.dbOffline = true;
        return next();
      }
      return res.status(401).json({
        error: 'Base de données MySQL hors ligne et session staff non mise en cache.',
      });
    }
    throw err;
  }
});

export function requirePermission(...permKeys) {
  return (req, res, next) => {
    if (!req.admin) {
      return res.status(401).json({ error: 'Accès administrateur requis.' });
    }
    if (req.admin.is_founder) {
      return next();
    }
    const allowed = permKeys.every((key) => adminHasPermission(req.admin, key));
    if (!allowed) {
      return res.status(403).json({
        error: `Accès refusé : votre rôle « ${req.admin.role_name} » ne possède pas la permission requise.`,
      });
    }
    next();
  };
}

export function requireAnyPermission(...permKeys) {
  return (req, res, next) => {
    if (!req.admin) {
      return res.status(401).json({ error: 'Accès administrateur requis.' });
    }
    if (req.admin.is_founder) {
      return next();
    }
    const allowed = permKeys.some((key) => adminHasPermission(req.admin, key));
    if (!allowed) {
      return res.status(403).json({
        error: `Accès refusé : votre rôle « ${req.admin.role_name} » ne possède pas la permission requise.`,
      });
    }
    next();
  };
}

// --- Admin Audit Logs ---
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

export async function recordAdminLog(req, category, action, details = '') {
  try {
    const actorId = Number.isInteger(Number(req?.admin?.id)) ? Number(req.admin.id) : null;
    const actorName = String(req?.admin?.name || req?.admin?.email || 'Système')
      .trim()
      .slice(0, 80);
    const actorRoleName = String(req?.admin?.role_name || '')
      .trim()
      .slice(0, 60);
    const safeCategory = LOG_CATEGORIES.has(category) ? category : 'staff';
    const safeAction = String(action || '')
      .trim()
      .slice(0, 220);
    const safeDetails = String(details || '')
      .trim()
      .slice(0, 600);
    if (!safeAction) return;
    await execSql(
      `INSERT INTO admin_logs (actor_id, actor_name, actor_role_name, category, action, details)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [actorId, actorName, actorRoleName, safeCategory, safeAction, safeDetails]
    );
  } catch (err) {
    console.error('recordAdminLog error:', err?.message || err);
  }
}

// --- Discord Webhooks ---
export const DISCORD_WEBHOOK_URL_REGEX =
  /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9._-]+(?:\?.*)?$/;

export function isValidDiscordWebhookUrl(url) {
  if (!url) return true;
  return DISCORD_WEBHOOK_URL_REGEX.test(String(url).trim());
}

export async function getDiscordWebhookSettings() {
  const row = await queryOne(
    `SELECT enabled, default_webhook_url, applications_webhook_url, tickets_webhook_url,
            sanctions_webhook_url, notify_applications, notify_tickets, notify_sanctions, updated_at
     FROM discord_webhook_settings WHERE id = 1`
  );
  if (!row) {
    return {
      enabled: false,
      default_webhook_url: '',
      applications_webhook_url: '',
      tickets_webhook_url: '',
      sanctions_webhook_url: '',
      notify_applications: true,
      notify_tickets: true,
      notify_sanctions: true,
      updated_at: undefined,
    };
  }
  return {
    enabled: Boolean(row.enabled),
    default_webhook_url: row.default_webhook_url || '',
    applications_webhook_url: row.applications_webhook_url || '',
    tickets_webhook_url: row.tickets_webhook_url || '',
    sanctions_webhook_url: row.sanctions_webhook_url || '',
    notify_applications: Boolean(row.notify_applications),
    notify_tickets: Boolean(row.notify_tickets),
    notify_sanctions: Boolean(row.notify_sanctions),
    updated_at: row.updated_at || undefined,
  };
}

export async function postDiscordWebhookPayload(webhookUrl, embed, { throwOnError = false } = {}) {
  const cleanUrl = String(webhookUrl || '').trim();
  if (!cleanUrl || !DISCORD_WEBHOOK_URL_REGEX.test(cleanUrl)) {
    if (throwOnError) {
      throw new Error('URL de webhook Discord invalide ou manquante.');
    }
    return false;
  }

  const payload = {
    username: 'Nocturna',
    embeds: [
      {
        color: 0xd97706,
        timestamp: new Date().toISOString(),
        footer: { text: 'Nocturna — Administration' },
        ...embed,
      },
    ],
  };

  try {
    const response = await fetch(cleanUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      const msg = `Discord HTTP ${response.status}${errBody ? `: ${errBody.slice(0, 140)}` : ''}`;
      if (throwOnError) throw new Error(msg);
      console.error('Discord webhook error:', msg);
      return false;
    }
    return true;
  } catch (err) {
    if (throwOnError) throw err;
    console.error('Discord webhook request failed:', err?.message || err);
    return false;
  }
}

export function sendDiscordWebhook(category, embed) {
  void (async () => {
    try {
      const settings = await getDiscordWebhookSettings();
      if (!settings.enabled) return;
      if (category === 'applications' && !settings.notify_applications) return;
      if (category === 'tickets' && !settings.notify_tickets) return;
      if (category === 'sanctions' && !settings.notify_sanctions) return;

      const categoryUrl =
        category === 'applications'
          ? settings.applications_webhook_url
          : category === 'tickets'
            ? settings.tickets_webhook_url
            : category === 'sanctions'
              ? settings.sanctions_webhook_url
              : '';

      const targetUrl = (categoryUrl || settings.default_webhook_url || '').trim();
      if (!targetUrl || !DISCORD_WEBHOOK_URL_REGEX.test(targetUrl)) return;

      await postDiscordWebhookPayload(targetUrl, embed);
    } catch (err) {
      console.error('sendDiscordWebhook error:', err?.message || err);
    }
  })();
}

// --- Recruitment Offers Formatter ---
export function formatOfferRow(row) {
  let requirements = [];
  try {
    const parsed = JSON.parse(row.requirements_json || '[]');
    if (Array.isArray(parsed)) requirements = parsed;
  } catch {
    requirements = [];
  }
  return {
    id: row.id,
    title: row.title,
    department: row.department,
    commitment: row.commitment,
    slots: row.slots,
    summary: row.summary,
    requirements,
    is_open: Boolean(row.is_open),
  };
}

export async function getAllRecruitmentOffers() {
  const rows = await queryAll('SELECT * FROM recruitment_offers ORDER BY sort_order ASC, title ASC');
  return rows.map(formatOfferRow);
}

// --- Per-Salon Role Permission Helper ---
export async function getRoleChannelPermissionsMap(roleId, isFounder = false) {
  const channels = await queryAll('SELECT id FROM social_channels');
  const permRows = await queryAll(
    'SELECT channel_id, can_view, can_send FROM social_channel_role_permissions WHERE role_id = ?',
    [roleId]
  );
  const byChannel = new Map(permRows.map((r) => [r.channel_id, r]));
  const result = new Map();
  for (const ch of channels) {
    if (isFounder) {
      result.set(ch.id, { can_view: true, can_send: true });
      continue;
    }
    const row = byChannel.get(ch.id);
    if (!row) {
      result.set(ch.id, { can_view: true, can_send: true });
    } else {
      const canView = Boolean(row.can_view);
      const canSend = canView && Boolean(row.can_send);
      result.set(ch.id, { can_view: canView, can_send: canSend });
    }
  }
  return result;
}

export async function getViewerChannelPermission(channelId, actor) {
  if (!actor) {
    // Public guest visitor uses 'membre' permissions
    const map = await getRoleChannelPermissionsMap('membre', false);
    return map.get(channelId) || { can_view: true, can_send: false };
  }
  const isFounder = actor.type === 'admin' && Boolean(actor.is_founder);
  if (isFounder) {
    return { can_view: true, can_send: true };
  }
  const roleId = actor.role_id || 'membre';
  const row = await queryOne(
    'SELECT can_view, can_send FROM social_channel_role_permissions WHERE channel_id = ? AND role_id = ?',
    [channelId, roleId]
  );
  if (!row) {
    return { can_view: true, can_send: true };
  }
  const canView = Boolean(row.can_view);
  return {
    can_view: canView,
    can_send: canView && Boolean(row.can_send),
  };
}
