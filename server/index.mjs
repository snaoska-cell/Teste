import 'dotenv/config';
import express from 'express';
import Database from 'better-sqlite3';
import nodemailer from 'nodemailer';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEFAULT_RULE_CATEGORIES } from './defaultRulesSeed.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DB_PATH = path.resolve(ROOT_DIR, 'database.sqlite');
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');

const PORT = Number(process.env.PORT) || (process.env.NODE_ENV === 'production' ? 3000 : 3001);
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// --- SQLite Initialization (100% Pure SQLite, No ORM) ---
const db = new Database(DB_PATH);
db.pragma('wal_checkpoint(TRUNCATE)');
db.pragma('journal_mode = DELETE');
db.pragma('synchronous = FULL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pseudo TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    is_verified INTEGER NOT NULL DEFAULT 0,
    verification_code TEXT,
    verification_expires_at INTEGER,
    reset_code TEXT,
    reset_expires_at INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    pseudo TEXT NOT NULL,
    email TEXT NOT NULL,
    position TEXT NOT NULL,
    age INTEGER,
    discord TEXT,
    has_microphone TEXT NOT NULL DEFAULT 'Non',
    was_staff_before TEXT NOT NULL DEFAULT 'Non',
    rp_seniority TEXT NOT NULL DEFAULT '',
    rules_read TEXT NOT NULL DEFAULT '',
    availability TEXT,
    experience TEXT,
    conflict_situation TEXT NOT NULL DEFAULT '',
    impartiality_situation TEXT NOT NULL DEFAULT '',
    urgency_situation TEXT NOT NULL DEFAULT '',
    why_aetheria TEXT NOT NULL DEFAULT '',
    strengths_weaknesses TEXT NOT NULL DEFAULT '',
    motivation TEXT NOT NULL,
    q1_motivation TEXT NOT NULL DEFAULT '',
    q2_why_you TEXT NOT NULL DEFAULT '',
    q3_qualities TEXT NOT NULL DEFAULT '',
    q4_flaws TEXT NOT NULL DEFAULT '',
    q5_server_interest TEXT NOT NULL DEFAULT '',
    q6_team_contribution TEXT NOT NULL DEFAULT '',
    q7_composure TEXT NOT NULL DEFAULT '',
    q8_teamwork TEXT NOT NULL DEFAULT '',
    q9_helper_role TEXT NOT NULL DEFAULT '',
    q10_ambition TEXT NOT NULL DEFAULT '',
    q11_insults TEXT NOT NULL DEFAULT '',
    q12_sanction_error TEXT NOT NULL DEFAULT '',
    q13_staff_abuse TEXT NOT NULL DEFAULT '',
    q14_deathmatch TEXT NOT NULL DEFAULT '',
    q15_combat_log TEXT NOT NULL DEFAULT '',
    q16_friend_impartiality TEXT NOT NULL DEFAULT '',
    q17_aggressive_player TEXT NOT NULL DEFAULT '',
    q18_ticket_surge TEXT NOT NULL DEFAULT '',
    q19_new_player TEXT NOT NULL DEFAULT '',
    q20_colleague_disagreement TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'En attente',
    refusal_reason TEXT,
    scores_json TEXT,
    total_score INTEGER,
    appeal_message TEXT,
    appeal_status TEXT DEFAULT 'none',
    appeal_reply TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS contact_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    category TEXT NOT NULL,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Nouveau',
    admin_reply TEXT,
    replied_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    pseudo TEXT NOT NULL,
    email TEXT NOT NULL,
    category TEXT NOT NULL,
    subject TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Ouvert',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    closed_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS ticket_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER NOT NULL,
    sender_role TEXT NOT NULL CHECK (sender_role IN ('player', 'admin')),
    sender_name TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS smtp_config (
    id INTEGER PRIMARY KEY,
    smtp_email TEXT NOT NULL,
    smtp_pass TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'admin')),
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS recruitment_offers (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    department TEXT NOT NULL,
    commitment TEXT NOT NULL,
    slots TEXT NOT NULL,
    summary TEXT NOT NULL,
    requirements_json TEXT NOT NULL DEFAULT '[]',
    is_open INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS staff_roles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL DEFAULT 'amber',
    permissions_json TEXT NOT NULL,
    is_founder INTEGER NOT NULL DEFAULT 0,
    is_system INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS team_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    role_id TEXT NOT NULL,
    specialty TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS rule_sections (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_by_id INTEGER,
    updated_by_name TEXT NOT NULL DEFAULT 'Ruben'
  );

  CREATE TABLE IF NOT EXISTS rule_items (
    id TEXT PRIMARY KEY,
    section_id TEXT NOT NULL,
    title TEXT NOT NULL,
    short_desc TEXT NOT NULL DEFAULT '',
    details TEXT NOT NULL DEFAULT '',
    sanction TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_by_id INTEGER,
    updated_by_name TEXT NOT NULL DEFAULT 'Ruben',
    FOREIGN KEY (section_id) REFERENCES rule_sections(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS rules_meta (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_by_id INTEGER,
    updated_by_name TEXT NOT NULL DEFAULT 'Ruben'
  );

  CREATE TABLE IF NOT EXISTS admin_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id INTEGER,
    actor_name TEXT NOT NULL,
    actor_role_name TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL,
    action TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS user_warnings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    admin_id INTEGER,
    admin_name TEXT NOT NULL DEFAULT 'Staff',
    severity TEXT NOT NULL DEFAULT 'Modéré',
    reason TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    expires_at TEXT,
    appeal_status TEXT NOT NULL DEFAULT 'none',
    appeal_message TEXT NOT NULL DEFAULT '',
    appeal_reply TEXT NOT NULL DEFAULT '',
    appeal_created_at TEXT,
    appeal_reviewed_by TEXT NOT NULL DEFAULT '',
    appeal_reviewed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_staff_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    admin_id INTEGER,
    admin_name TEXT NOT NULL DEFAULT 'Staff',
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS discord_webhook_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    enabled INTEGER NOT NULL DEFAULT 0,
    default_webhook_url TEXT NOT NULL DEFAULT '',
    applications_webhook_url TEXT NOT NULL DEFAULT '',
    tickets_webhook_url TEXT NOT NULL DEFAULT '',
    sanctions_webhook_url TEXT NOT NULL DEFAULT '',
    notify_applications INTEGER NOT NULL DEFAULT 1,
    notify_tickets INTEGER NOT NULL DEFAULT 1,
    notify_sanctions INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS ticket_ratings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER NOT NULL UNIQUE,
    staff_admin_id INTEGER,
    staff_name TEXT NOT NULL DEFAULT '',
    user_id INTEGER NOT NULL,
    player_pseudo TEXT NOT NULL DEFAULT '',
    rating INTEGER NOT NULL CHECK (rating >= 0 AND rating <= 5),
    comment TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
    FOREIGN KEY (staff_admin_id) REFERENCES admins(id) ON DELETE SET NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS staff_sanctions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    staff_admin_id INTEGER NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('Avertissement', 'Blâme', 'Rétrogradation', 'Suspension')),
    severity TEXT NOT NULL DEFAULT 'Modéré',
    reason TEXT NOT NULL,
    duration_label TEXT NOT NULL DEFAULT '',
    expires_at TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    issued_by_id INTEGER,
    issued_by_name TEXT NOT NULL DEFAULT 'Direction',
    resolved_by_name TEXT NOT NULL DEFAULT '',
    resolved_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (staff_admin_id) REFERENCES admins(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS staff_dossier_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    staff_admin_id INTEGER NOT NULL,
    author_admin_id INTEGER,
    author_name TEXT NOT NULL DEFAULT 'Direction',
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (staff_admin_id) REFERENCES admins(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS ticket_macros (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Général',
    content TEXT NOT NULL,
    created_by_name TEXT NOT NULL DEFAULT 'Direction',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS app_migrations (
    id TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Safe migrations for admins table (name + role_id + specialty + show_on_team)
const adminColumns = db.prepare("PRAGMA table_info('admins')").all();
const adminColumnNames = new Set(adminColumns.map((col) => col.name));
if (!adminColumnNames.has('name')) {
  db.exec("ALTER TABLE admins ADD COLUMN name TEXT NOT NULL DEFAULT 'Staff Nocturna'");
}
if (!adminColumnNames.has('role_id')) {
  db.exec("ALTER TABLE admins ADD COLUMN role_id TEXT NOT NULL DEFAULT 'fondateur'");
}
if (!adminColumnNames.has('specialty')) {
  db.exec("ALTER TABLE admins ADD COLUMN specialty TEXT NOT NULL DEFAULT ''");
}
if (!adminColumnNames.has('show_on_team')) {
  db.exec('ALTER TABLE admins ADD COLUMN show_on_team INTEGER NOT NULL DEFAULT 1');
}

// Safe migration for staff_roles custom HTML forum formatting
const staffRoleColumns = db.prepare("PRAGMA table_info('staff_roles')").all();
const staffRoleColumnNames = new Set(staffRoleColumns.map((col) => col.name));
if (!staffRoleColumnNames.has('name_html')) {
  db.exec("ALTER TABLE staff_roles ADD COLUMN name_html TEXT NOT NULL DEFAULT ''");
}

// Safe migration for users default non-staff group (membre) + suspension fields
const userColumns = db.prepare("PRAGMA table_info('users')").all();
const userColumnNames = new Set(userColumns.map((col) => col.name));
if (!userColumnNames.has('role_id')) {
  db.exec("ALTER TABLE users ADD COLUMN role_id TEXT NOT NULL DEFAULT 'membre'");
}
if (!userColumnNames.has('is_suspended')) {
  db.exec('ALTER TABLE users ADD COLUMN is_suspended INTEGER NOT NULL DEFAULT 0');
}
if (!userColumnNames.has('suspension_reason')) {
  db.exec("ALTER TABLE users ADD COLUMN suspension_reason TEXT NOT NULL DEFAULT ''");
}
if (!userColumnNames.has('suspended_until')) {
  db.exec('ALTER TABLE users ADD COLUMN suspended_until TEXT');
}
if (!userColumnNames.has('suspended_at')) {
  db.exec('ALTER TABLE users ADD COLUMN suspended_at TEXT');
}
if (!userColumnNames.has('suspended_by_name')) {
  db.exec("ALTER TABLE users ADD COLUMN suspended_by_name TEXT NOT NULL DEFAULT ''");
}
if (!userColumnNames.has('suspension_appeal_status')) {
  db.exec("ALTER TABLE users ADD COLUMN suspension_appeal_status TEXT NOT NULL DEFAULT 'none'");
}
if (!userColumnNames.has('suspension_appeal_message')) {
  db.exec("ALTER TABLE users ADD COLUMN suspension_appeal_message TEXT NOT NULL DEFAULT ''");
}
if (!userColumnNames.has('suspension_appeal_reply')) {
  db.exec("ALTER TABLE users ADD COLUMN suspension_appeal_reply TEXT NOT NULL DEFAULT ''");
}
if (!userColumnNames.has('suspension_appeal_created_at')) {
  db.exec('ALTER TABLE users ADD COLUMN suspension_appeal_created_at TEXT');
}
if (!userColumnNames.has('suspension_appeal_reviewed_by')) {
  db.exec("ALTER TABLE users ADD COLUMN suspension_appeal_reviewed_by TEXT NOT NULL DEFAULT ''");
}
if (!userColumnNames.has('suspension_appeal_reviewed_at')) {
  db.exec('ALTER TABLE users ADD COLUMN suspension_appeal_reviewed_at TEXT');
}
db.exec("UPDATE users SET role_id = 'membre' WHERE role_id IS NULL OR TRIM(role_id) = ''");

// Safe migration for user_warnings automatic 7-day expiration + appeal fields
const warningColumns = db.prepare("PRAGMA table_info('user_warnings')").all();
const warningColumnNames = new Set(warningColumns.map((col) => col.name));
if (!warningColumnNames.has('expires_at')) {
  db.exec('ALTER TABLE user_warnings ADD COLUMN expires_at TEXT');
}
if (!warningColumnNames.has('appeal_status')) {
  db.exec("ALTER TABLE user_warnings ADD COLUMN appeal_status TEXT NOT NULL DEFAULT 'none'");
}
if (!warningColumnNames.has('appeal_message')) {
  db.exec("ALTER TABLE user_warnings ADD COLUMN appeal_message TEXT NOT NULL DEFAULT ''");
}
if (!warningColumnNames.has('appeal_reply')) {
  db.exec("ALTER TABLE user_warnings ADD COLUMN appeal_reply TEXT NOT NULL DEFAULT ''");
}
if (!warningColumnNames.has('appeal_created_at')) {
  db.exec('ALTER TABLE user_warnings ADD COLUMN appeal_created_at TEXT');
}
if (!warningColumnNames.has('appeal_reviewed_by')) {
  db.exec("ALTER TABLE user_warnings ADD COLUMN appeal_reviewed_by TEXT NOT NULL DEFAULT ''");
}
if (!warningColumnNames.has('appeal_reviewed_at')) {
  db.exec('ALTER TABLE user_warnings ADD COLUMN appeal_reviewed_at TEXT');
}
db.exec(
  "UPDATE user_warnings SET expires_at = strftime('%Y-%m-%dT%H:%M:%SZ', created_at, '+7 days') WHERE expires_at IS NULL AND created_at IS NOT NULL"
);

// Safe migrations for tickets (staff handler, 8h auto-close) & ticket_messages (admin_id)
const ticketColumns = db.prepare("PRAGMA table_info('tickets')").all();
const ticketColumnNames = new Set(ticketColumns.map((col) => col.name));
if (!ticketColumnNames.has('handled_by_admin_id')) {
  db.exec('ALTER TABLE tickets ADD COLUMN handled_by_admin_id INTEGER');
}
if (!ticketColumnNames.has('handled_by_admin_name')) {
  db.exec("ALTER TABLE tickets ADD COLUMN handled_by_admin_name TEXT NOT NULL DEFAULT ''");
}
if (!ticketColumnNames.has('auto_close_at')) {
  db.exec('ALTER TABLE tickets ADD COLUMN auto_close_at TEXT');
}
if (!ticketColumnNames.has('closing_initiated_by')) {
  db.exec("ALTER TABLE tickets ADD COLUMN closing_initiated_by TEXT NOT NULL DEFAULT ''");
}
if (!ticketColumnNames.has('rating_expires_at')) {
  db.exec('ALTER TABLE tickets ADD COLUMN rating_expires_at TEXT');
}
if (!ticketColumnNames.has('rating_dismissed')) {
  db.exec('ALTER TABLE tickets ADD COLUMN rating_dismissed INTEGER NOT NULL DEFAULT 0');
}
// Normalize any legacy 'Clôture en attente' tickets directly to 'Fermé'
db.exec(`
  UPDATE tickets
  SET status = 'Fermé',
      closed_at = COALESCE(closed_at, datetime('now')),
      auto_close_at = NULL,
      rating_expires_at = COALESCE(rating_expires_at, strftime('%Y-%m-%dT%H:%M:%SZ', COALESCE(closed_at, updated_at, datetime('now')), '+8 hours'))
  WHERE status = 'Clôture en attente';
`);
db.exec(`
  UPDATE tickets
  SET rating_expires_at = strftime('%Y-%m-%dT%H:%M:%SZ', COALESCE(closed_at, updated_at, datetime('now')), '+8 hours')
  WHERE status = 'Fermé'
    AND rating_expires_at IS NULL
    AND rating_dismissed = 0
    AND NOT EXISTS (SELECT 1 FROM ticket_ratings tr WHERE tr.ticket_id = tickets.id);
`);

const ticketMessageColumns = db.prepare("PRAGMA table_info('ticket_messages')").all();
const ticketMessageColumnNames = new Set(ticketMessageColumns.map((col) => col.name));
if (!ticketMessageColumnNames.has('admin_id')) {
  db.exec('ALTER TABLE ticket_messages ADD COLUMN admin_id INTEGER');
}

// Initialize singleton discord_webhook_settings row
db.exec(`
  INSERT INTO discord_webhook_settings (id, enabled)
  SELECT 1, 0
  WHERE NOT EXISTS (SELECT 1 FROM discord_webhook_settings WHERE id = 1);
`);

// Safe migrations for existing applications table columns
const applicationColumns = db.prepare("PRAGMA table_info('applications')").all();
const applicationColumnNames = new Set(applicationColumns.map((col) => col.name));
if (!applicationColumnNames.has('has_microphone')) {
  db.exec("ALTER TABLE applications ADD COLUMN has_microphone TEXT NOT NULL DEFAULT 'Non'");
}
if (!applicationColumnNames.has('was_staff_before')) {
  db.exec("ALTER TABLE applications ADD COLUMN was_staff_before TEXT NOT NULL DEFAULT 'Non'");
}
if (!applicationColumnNames.has('rp_seniority')) {
  db.exec("ALTER TABLE applications ADD COLUMN rp_seniority TEXT NOT NULL DEFAULT ''");
}
if (!applicationColumnNames.has('rules_read')) {
  db.exec("ALTER TABLE applications ADD COLUMN rules_read TEXT NOT NULL DEFAULT ''");
}
if (!applicationColumnNames.has('conflict_situation')) {
  db.exec("ALTER TABLE applications ADD COLUMN conflict_situation TEXT NOT NULL DEFAULT ''");
}
if (!applicationColumnNames.has('impartiality_situation')) {
  db.exec("ALTER TABLE applications ADD COLUMN impartiality_situation TEXT NOT NULL DEFAULT ''");
}
if (!applicationColumnNames.has('urgency_situation')) {
  db.exec("ALTER TABLE applications ADD COLUMN urgency_situation TEXT NOT NULL DEFAULT ''");
}
if (!applicationColumnNames.has('why_aetheria')) {
  db.exec("ALTER TABLE applications ADD COLUMN why_aetheria TEXT NOT NULL DEFAULT ''");
}
if (!applicationColumnNames.has('strengths_weaknesses')) {
  db.exec("ALTER TABLE applications ADD COLUMN strengths_weaknesses TEXT NOT NULL DEFAULT ''");
}
if (!applicationColumnNames.has('refusal_reason')) {
  db.exec('ALTER TABLE applications ADD COLUMN refusal_reason TEXT');
}
if (!applicationColumnNames.has('scores_json')) {
  db.exec('ALTER TABLE applications ADD COLUMN scores_json TEXT');
}
if (!applicationColumnNames.has('total_score')) {
  db.exec('ALTER TABLE applications ADD COLUMN total_score INTEGER');
}
if (!applicationColumnNames.has('appeal_message')) {
  db.exec('ALTER TABLE applications ADD COLUMN appeal_message TEXT');
}
if (!applicationColumnNames.has('appeal_status')) {
  db.exec("ALTER TABLE applications ADD COLUMN appeal_status TEXT DEFAULT 'none'");
}
if (!applicationColumnNames.has('appeal_reply')) {
  db.exec('ALTER TABLE applications ADD COLUMN appeal_reply TEXT');
}

const QUESTION_KEYS = [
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

for (const qKey of QUESTION_KEYS) {
  if (!applicationColumnNames.has(qKey)) {
    db.exec(`ALTER TABLE applications ADD COLUMN ${qKey} TEXT NOT NULL DEFAULT ''`);
  }
}

const QUESTION_COLUMNS_SQL = QUESTION_KEYS.join(', ');
const APPLICATION_SELECT_BASE = `id, user_id, pseudo, email, position, age, discord, has_microphone, was_staff_before,
  rp_seniority, rules_read, availability, experience, conflict_situation, impartiality_situation,
  urgency_situation, why_aetheria, strengths_weaknesses, motivation, ${QUESTION_COLUMNS_SQL},
  status, refusal_reason`;

// Default Gmail SMTP configuration
db.exec(`
  INSERT INTO smtp_config (id, smtp_email, smtp_pass)
  SELECT 1, 'pereiraruben134@gmail.com', 'qwvtsfkcryqpveig'
  WHERE NOT EXISTS (SELECT 1 FROM smtp_config WHERE id = 1);
`);

// --- Crypto & Auth Helpers ---
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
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

const PERMISSION_KEYS = [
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
  'logs_view',
  'roles_manage',
  'staff_dossiers_view',
  'staff_dossiers_sanction',
];

function buildAllPermissions(defaultVal = false) {
  return Object.fromEntries(PERMISSION_KEYS.map((k) => [k, Boolean(defaultVal)]));
}

function normalizePermissions(raw, forceFounder = false) {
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

const DEFAULT_STAFF_ROLES = [
  {
    id: 'fondateur',
    name: 'Fondateur',
    color: 'amber',
    is_founder: 1,
    is_system: 1,
    sort_order: 1,
    permissions: buildAllPermissions(true),
  },
  {
    id: 'administrateur',
    name: 'Administrateur',
    color: 'sky',
    is_founder: 0,
    is_system: 1,
    sort_order: 2,
    permissions: {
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
      logs_view: true,
      roles_manage: false,
      staff_dossiers_view: true,
      staff_dossiers_sanction: true,
    },
  },
  {
    id: 'moderateur',
    name: 'Modérateur',
    color: 'emerald',
    name_html: '<span style="color: #a600ff; background: transparent url(/assets/sparkles.gif); text-shadow: 0 0 8px currentColor;">{name}</span>',
    is_founder: 0,
    is_system: 1,
    sort_order: 3,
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
    is_founder: 0,
    is_system: 1,
    sort_order: 4,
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
    sort_order: 5,
    permissions: buildAllPermissions(false),
  },
];

const existingRolesCount = db.prepare('SELECT COUNT(*) AS count FROM staff_roles').get();
if (!existingRolesCount || existingRolesCount.count === 0) {
  const insertRole = db.prepare(
    `INSERT INTO staff_roles (id, name, color, name_html, permissions_json, is_founder, is_system, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const seedRolesTx = db.transaction(() => {
    for (const r of DEFAULT_STAFF_ROLES) {
      insertRole.run(
        r.id,
        r.name,
        r.color,
        typeof r.name_html === 'string' ? r.name_html : '',
        JSON.stringify(r.permissions),
        r.is_founder,
        r.is_system,
        r.sort_order
      );
    }
  });
  seedRolesTx();
} else {
  const existingAdminRole = db
    .prepare("SELECT id, permissions_json FROM staff_roles WHERE id = 'administrateur'")
    .get();
  if (existingAdminRole) {
    try {
      const parsed = JSON.parse(existingAdminRole.permissions_json || '{}');
      if (parsed && typeof parsed === 'object') {
        let changed = false;
        if (parsed.team_manage === undefined) {
          parsed.team_manage = true;
          changed = true;
        }
        if (parsed.rules_manage === undefined) {
          parsed.rules_manage = true;
          changed = true;
        }
        if (parsed.players_manage === undefined) {
          parsed.players_manage = true;
          changed = true;
        }
        if (parsed.logs_view === undefined) {
          parsed.logs_view = true;
          changed = true;
        }
        if (changed) {
          db.prepare("UPDATE staff_roles SET permissions_json = ? WHERE id = 'administrateur'").run(
            JSON.stringify(parsed)
          );
        }
      }
    } catch {
      // Ignore invalid JSON
    }
  }
}

// Ensure default non-staff 'membre' group exists on existing databases
db.prepare(
  `INSERT OR IGNORE INTO staff_roles (id, name, color, name_html, permissions_json, is_founder, is_system, sort_order)
   VALUES ('membre', 'Membre', 'zinc', '', ?, 0, 1, 5)`
).run(JSON.stringify(buildAllPermissions(false)));

// One-time migration: apply requested #a600ff color + sparkle GIF + glow to Modérateur role
const modFxMigration = db
  .prepare('SELECT id FROM app_migrations WHERE id = ?')
  .get('mod_fx_a600ff_v2');
if (!modFxMigration) {
  db.prepare(
    `UPDATE staff_roles
     SET name_html = ?
     WHERE id = 'moderateur'`
  ).run(
    '<span style="color: #a600ff; background: transparent url(/assets/sparkles.gif); text-shadow: 0 0 8px currentColor;">{name}</span>'
  );
  db.prepare('INSERT OR IGNORE INTO app_migrations (id) VALUES (?)').run('mod_fx_a600ff_v2');
}

// Seed default rules on first startup / whenever rule_sections is empty so the règlement is ready to test
const existingRulesSectionsCount = db.prepare('SELECT COUNT(*) AS count FROM rule_sections').get();
if (!existingRulesSectionsCount || existingRulesSectionsCount.count === 0) {
  const founderAdmin = db
    .prepare(
      `SELECT a.id, a.name
       FROM admins a
       LEFT JOIN staff_roles r ON r.id = a.role_id
       ORDER BY COALESCE(r.is_founder, 0) DESC, a.id ASC
       LIMIT 1`
    )
    .get();
  const seedAuthorId = founderAdmin?.id ?? null;
  const seedAuthorName = founderAdmin?.name || 'Ruben';

  const insertSection = db.prepare(
    `INSERT INTO rule_sections (id, title, subtitle, sort_order, updated_at, updated_by_id, updated_by_name)
     VALUES (?, ?, ?, ?, datetime('now'), ?, ?)`
  );
  const insertRule = db.prepare(
    `INSERT INTO rule_items (id, section_id, title, short_desc, details, sanction, sort_order, updated_at, updated_by_id, updated_by_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), ?, ?)`
  );
  const upsertMeta = db.prepare(
    `INSERT INTO rules_meta (id, updated_at, updated_by_id, updated_by_name)
     VALUES (1, datetime('now'), ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       updated_at = excluded.updated_at,
       updated_by_id = excluded.updated_by_id,
       updated_by_name = excluded.updated_by_name`
  );

  const seedRulesTx = db.transaction(() => {
    DEFAULT_RULE_CATEGORIES.forEach((cat, catIdx) => {
      insertSection.run(cat.id, cat.title, cat.subtitle || '', catIdx + 1, seedAuthorId, seedAuthorName);
      cat.rules.forEach((rule, ruleIdx) => {
        insertRule.run(
          rule.id,
          cat.id,
          rule.title,
          rule.shortDesc || '',
          rule.details || '',
          rule.sanction || '',
          ruleIdx + 1,
          seedAuthorId,
          seedAuthorName
        );
      });
    });
    upsertMeta.run(seedAuthorId, seedAuthorName);
  });
  seedRulesTx();
}

// One-time migration: roles that already had team_manage=true get team_add/team_edit/team_delete=true
const granularTeamMigration = db
  .prepare('SELECT id FROM app_migrations WHERE id = ?')
  .get('team_granular_perms_v1');
if (!granularTeamMigration) {
  const allRoles = db.prepare('SELECT id, permissions_json FROM staff_roles').all();
  for (const r of allRoles) {
    try {
      const parsed = JSON.parse(r.permissions_json || '{}');
      if (parsed && typeof parsed === 'object' && parsed.team_manage === true) {
        parsed.team_add = true;
        parsed.team_edit = true;
        parsed.team_delete = true;
        db.prepare('UPDATE staff_roles SET permissions_json = ? WHERE id = ?').run(
          JSON.stringify(parsed),
          r.id
        );
      }
    } catch {
      // Ignore invalid JSON
    }
  }
  db.prepare('INSERT INTO app_migrations (id) VALUES (?)').run('team_granular_perms_v1');
}

// One-time migration: grant staff_dossiers_view & staff_dossiers_sanction to Administrateur
const staffDossierPermsMigration = db
  .prepare('SELECT id FROM app_migrations WHERE id = ?')
  .get('staff_dossiers_perms_v1');
if (!staffDossierPermsMigration) {
  const adminRoleRow = db
    .prepare("SELECT id, permissions_json FROM staff_roles WHERE id = 'administrateur'")
    .get();
  if (adminRoleRow) {
    try {
      const parsed = JSON.parse(adminRoleRow.permissions_json || '{}');
      if (parsed && typeof parsed === 'object') {
        parsed.staff_dossiers_view = true;
        parsed.staff_dossiers_sanction = true;
        db.prepare("UPDATE staff_roles SET permissions_json = ? WHERE id = 'administrateur'").run(
          JSON.stringify(parsed)
        );
      }
    } catch {
      // Ignore invalid JSON
    }
  }
  db.prepare('INSERT OR IGNORE INTO app_migrations (id) VALUES (?)').run('staff_dossiers_perms_v1');
}

const DEFAULT_RUBEN_TOMMY_GIF = 'https://media.giphy.com/media/24pBw18bgHMPu/giphy.gif';

// Seed 2 default public team members only when team_members is empty
const existingTeamCount = db.prepare('SELECT COUNT(*) AS count FROM team_members').get();
if (!existingTeamCount || existingTeamCount.count === 0) {
  const insertTeam = db.prepare(
    `INSERT INTO team_members (name, role_id, specialty, avatar_url, sort_order)
     VALUES (?, ?, ?, ?, ?)`
  );
  const seedTeamTx = db.transaction(() => {
    insertTeam.run('Ruben', 'fondateur', 'Direction générale & Vision RP', DEFAULT_RUBEN_TOMMY_GIF, 1);
    insertTeam.run('SorenMercer', 'administrateur', 'Gestion communautaire & Factions', '', 2);
  });
  seedTeamTx();
}

// One-time migration to attach the Tommy Shelby smoking GIF to Ruben if still empty
const gifMigrationApplied = db
  .prepare('SELECT id FROM app_migrations WHERE id = ?')
  .get('seed_ruben_tommy_gif_v1');
if (!gifMigrationApplied) {
  db.prepare(
    `UPDATE team_members
     SET avatar_url = ?
     WHERE LOWER(name) = 'ruben' AND role_id = 'fondateur' AND (avatar_url IS NULL OR avatar_url = '')`
  ).run(DEFAULT_RUBEN_TOMMY_GIF);
  db.prepare('INSERT INTO app_migrations (id) VALUES (?)').run('seed_ruben_tommy_gif_v1');
}

// Seed default ticket quick-reply macros once
const DEFAULT_TICKET_MACROS = [
  {
    title: 'Bienvenue — Prise en charge',
    category: 'Accueil',
    content: `Bonjour {pseudo}, bienvenue sur le support Nocturna Roleplay !\n\nJe suis {staff}, membre du staff, et je vais vous aider aujourd'hui. Pouvez-vous m'expliquer votre problème ou votre demande en détail ?`,
    sort_order: 1,
  },
  {
    title: 'Vérification en cours',
    category: 'Suivi',
    content: `Merci pour ces informations {pseudo}.\n\nJe suis en train de vérifier les éléments et nos logs de mon côté, je reviens vers vous dès que possible.`,
    sort_order: 2,
  },
  {
    title: 'Demande de preuves (REC / Screen)',
    category: 'Signalement',
    content: `Bonjour {pseudo},\n\nPour que je puisse traiter votre demande efficacement, pouvez-vous m'envoyer une preuve vidéo (REC / clip) ou des captures d'écran complètes montrant bien la scène ainsi que l'heure et les IDs ?`,
    sort_order: 3,
  },
  {
    title: 'Problème réglé',
    category: 'Résolution',
    content: `C'est tout bon {pseudo} ! J'ai effectué le nécessaire de mon côté.\n\nPouvez-vous vérifier en jeu et me confirmer que tout est en ordre pour vous ?`,
    sort_order: 4,
  },
  {
    title: 'Demande de déban — Précisions',
    category: 'Déban',
    content: `Bonjour {pseudo},\n\nAfin que je puisse étudier votre demande de débanissement, merci de me préciser la date de la sanction, la raison affichée ainsi que votre version des faits.`,
    sort_order: 5,
  },
  {
    title: 'Clôture du ticket',
    category: 'Clôture',
    content: `Tout étant résolu, je vais maintenant fermer ce ticket {pseudo}.\n\nMerci d'avoir contacté le support et bon jeu sur Nocturna Roleplay ! N'hésitez pas à ouvrir un nouveau ticket si besoin.`,
    sort_order: 6,
  },
];

const macrosMigrationApplied = db
  .prepare('SELECT id FROM app_migrations WHERE id = ?')
  .get('seed_ticket_macros_v1');
if (!macrosMigrationApplied) {
  const existingMacroCount = Number(
    db.prepare('SELECT COUNT(*) AS count FROM ticket_macros').get()?.count || 0
  );
  if (existingMacroCount === 0) {
    const insertMacro = db.prepare(
      `INSERT INTO ticket_macros (title, category, content, created_by_name, sort_order)
       VALUES (?, ?, ?, 'Direction', ?)`
    );
    const seedMacrosTx = db.transaction(() => {
      for (const macro of DEFAULT_TICKET_MACROS) {
        insertMacro.run(macro.title, macro.category, macro.content, macro.sort_order);
      }
    });
    seedMacrosTx();
  }
  db.prepare('INSERT OR IGNORE INTO app_migrations (id) VALUES (?)').run('seed_ticket_macros_v1');
}

const macrosV2Applied = db
  .prepare('SELECT id FROM app_migrations WHERE id = ?')
  .get('seed_ticket_macros_v2');
if (!macrosV2Applied) {
  const legacyV1Titles = [
    'Accueil & prise en charge',
    'Demande de preuves (REC / Screen)',
    'Demande de déban — Précisions',
    'Redirection vers le règlement',
    'Résolution & proposition de clôture',
  ];
  const upgradeMacrosTx = db.transaction(() => {
    const placeholders = legacyV1Titles.map(() => '?').join(', ');
    db.prepare(
      `DELETE FROM ticket_macros WHERE created_by_name = 'Direction' AND title IN (${placeholders})`
    ).run(...legacyV1Titles);

    const existingTitles = new Set(
      db.prepare('SELECT title FROM ticket_macros').all().map((row) => row.title)
    );
    const insertMacro = db.prepare(
      `INSERT INTO ticket_macros (title, category, content, created_by_name, sort_order)
       VALUES (?, ?, ?, 'Direction', ?)`
    );
    for (const macro of DEFAULT_TICKET_MACROS) {
      if (!existingTitles.has(macro.title)) {
        insertMacro.run(macro.title, macro.category, macro.content, macro.sort_order);
      }
    }
  });
  upgradeMacrosTx();
  db.prepare('INSERT OR IGNORE INTO app_migrations (id) VALUES (?)').run('seed_ticket_macros_v2');
}

// Remove legacy pre-rename admin account if present so only Ruben appears as seeded Fondateur
db.prepare("DELETE FROM admins WHERE email = 'admin@aetheria-rp.fr'").run();

// Seed default administrator (Fondateur) account if absent
const existingDefaultAdmin = db
  .prepare('SELECT id, name, role_id, specialty FROM admins WHERE email = ?')
  .get('admin@nocturna-rp.fr');

if (!existingDefaultAdmin) {
  db.prepare(
    'INSERT INTO admins (email, password_hash, name, role_id, specialty, show_on_team) VALUES (?, ?, ?, ?, ?, 1)'
  ).run(
    'admin@nocturna-rp.fr',
    hashPassword('admin123'),
    'Ruben',
    'fondateur',
    'Direction générale & Vision RP'
  );
} else {
  const isPlaceholderName =
    !existingDefaultAdmin.name ||
    existingDefaultAdmin.name === 'Fondateur Nocturna' ||
    existingDefaultAdmin.name === 'Staff Nocturna';
  const nextFounderName = isPlaceholderName ? 'Ruben' : existingDefaultAdmin.name;
  const nextSpecialty =
    existingDefaultAdmin.specialty || 'Direction générale & Vision RP';
  db.prepare('UPDATE admins SET role_id = ?, name = ?, specialty = ? WHERE id = ?').run(
    'fondateur',
    nextFounderName,
    nextSpecialty,
    existingDefaultAdmin.id
  );
}

// Seed fixed verified player account if absent (persists across DB resets)
const fixedUserEmail = (process.env.FIXED_USER_EMAIL || 'joueur@nocturna-rp.fr').trim().toLowerCase();
const fixedUserPseudo = (process.env.FIXED_USER_PSEUDO || 'Joueur Nocturna').trim();
const fixedUserPassword = process.env.FIXED_USER_PASSWORD || 'joueur123';

const existingFixedUser = db
  .prepare('SELECT id, is_verified FROM users WHERE email = ?')
  .get(fixedUserEmail);

let fixedUserId;
if (!existingFixedUser) {
  const insertedUser = db
    .prepare('INSERT INTO users (pseudo, email, password_hash, is_verified) VALUES (?, ?, ?, 1)')
    .run(fixedUserPseudo, fixedUserEmail, hashPassword(fixedUserPassword));
  fixedUserId = Number(insertedUser.lastInsertRowid);
} else {
  fixedUserId = existingFixedUser.id;
  if (!existingFixedUser.is_verified) {
    db.prepare('UPDATE users SET is_verified = 1 WHERE id = ?').run(fixedUserId);
  }
}

// Seed sample applications & tickets for the fixed test account if empty (so every workflow can be tested immediately after DB reset)
function buildSampleAnswers(prefix) {
  return {
    q1_motivation: `${prefix} Je souhaite rejoindre le staff de Nocturna Roleplay pour accompagner les joueurs au quotidien, accueillir les nouveaux arrivants et maintenir une ambiance sereine.`,
    q2_why_you: `${prefix} Je suis très calme, impartial, présent régulièrement en soirée et capable de rédiger des réponses claires et structurées.`,
    q3_qualities: `${prefix} Écoute active, sang-froid dans les échanges tendus et rigueur dans l'application du règlement.`,
    q4_flaws: `${prefix} Je prends parfois un peu trop de temps pour vérifier chaque preuve avant de trancher, mais j'apprends à gagner en efficacité tout en restant juste.`,
    q5_server_interest: `${prefix} L'ambiance nocturne, le sérieux du roleplay et l'équilibre entre les factions civiles et illégales sur Nocturna Roleplay me plaisent beaucoup.`,
    q6_team_contribution: `${prefix} Une présence fiable aux heures de pointe, de la pédagogie envers les nouveaux joueurs et un vrai esprit d'entraide entre collègues.`,
    q7_composure: `${prefix} Je prends du recul, je laisse la personne s'exprimer sans l'interrompre et je m'appuie uniquement sur des faits vérifiables.`,
    q8_teamwork: `${prefix} C'est communiquer avec transparence, demander l'avis d'un collègue en cas de doute et rester solidaires devant la communauté.`,
    q9_helper_role: `${prefix} Le Helper oriente, explique le règlement, résout les premiers tickets simples et remonte les dossiers complexes aux modérateurs ou administrateurs.`,
    q10_ambition: `${prefix} M'investir durablement sur Nocturna Roleplay, progresser étape par étape selon la confiance de l'équipe et contribuer à la stabilité du serveur.`,
    q11_insults: `${prefix} J'interviens immédiatement pour stopper l'escalade, j'isole les deux joueurs au calme, je vérifie les logs et j'applique un rappel ou une sanction adaptée.`,
    q12_sanction_error: `${prefix} Je reconnais immédiatement mon erreur avec humilité, je retire la sanction, je présente mes excuses au joueur et j'en informe un responsable staff.`,
    q13_staff_abuse: `${prefix} Je conserve des captures/logs précis sans créer de conflit public, puis je transmets immédiatement les éléments en privé à un administrateur.`,
    q14_deathmatch: `${prefix} Je freeze ou isole l'auteur pour protéger la zone fréquentée, je vérifie les kills logs, je relève/rembourse les victimes si besoin et j'applique la sanction prévue.`,
    q15_combat_log: `${prefix} Je vérifie l'heure exacte et les logs de déconnexion, j'écoute la version des deux parties (ou laisse un délai en cas de crash prouvé) puis je tranche selon le règlement.`,
    q16_friend_impartiality: `${prefix} Aucun favoritisme : j'applique exactement la même règle que pour n'importe quel autre joueur, ou je passe le ticket à un collègue pour garantir une neutralité totale.`,
    q17_aggressive_player: `${prefix} Je reste posé et courtois, je lui demande calmement de baisser d'un ton pour qu'on avance ; s'il continue à insulter, je clôture l'échange vocal et sanctionne selon le règlement.`,
    q18_ticket_surge: `${prefix} Je trie d'abord les urgences (FreeKill en cours, blocage bloquant une scène), j'envoie un court message d'attente aux autres et je traite chaque dossier méthodiquement.`,
    q19_new_player: `${prefix} Je privilégie la pédagogie : j'explique calmement la règle concernée sans sanctionner durement et je l'oriente vers le règlement du site.`,
    q20_colleague_disagreement: `${prefix} Je ne contredis jamais un collègue devant un joueur pour préserver la crédibilité du staff ; j'en discute ensuite calmement avec lui en privé.`,
  };
}

const existingFixedUserApps = db
  .prepare('SELECT COUNT(*) AS count FROM applications WHERE user_id = ?')
  .get(fixedUserId);

if (!existingFixedUserApps || existingFixedUserApps.count === 0) {
  const samplePlaceholders = QUESTION_KEYS.map(() => '?').join(', ');
  const insertSampleApp = db.prepare(
    `INSERT INTO applications (
       user_id, pseudo, email, position, age, discord, has_microphone, was_staff_before,
       availability, experience, why_aetheria, motivation, ${QUESTION_COLUMNS_SQL},
       status, refusal_reason, scores_json, total_score, appeal_message, appeal_status, appeal_reply
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${samplePlaceholders}, ?, ?, ?, ?, ?, ?, ?)`
  );

  const seedAppsTx = db.transaction(() => {
    // 1 candidature En attente (prête pour notation complète sur 100 dans le Dashboard Admin)
    const pendingAnswers = buildSampleAnswers('[Helper]');
    insertSampleApp.run(
      fixedUserId,
      fixedUserPseudo,
      fixedUserEmail,
      'Helper',
      21,
      'nocturna_test#0001',
      'Oui',
      'Oui',
      'Lundi au vendredi 18h-23h, week-end après-midi et soirée.',
      'Ancien Helper pendant 8 mois sur un serveur RP sérieux (gestion de tickets et accueil nouveaux joueurs).',
      pendingAnswers.q5_server_interest,
      pendingAnswers.q1_motivation,
      ...QUESTION_KEYS.map((k) => pendingAnswers[k]),
      'En attente',
      null,
      null,
      null,
      null,
      'none',
      null
    );
  });

  seedAppsTx();
}

const existingFixedUserTickets = db
  .prepare('SELECT COUNT(*) AS count FROM tickets WHERE user_id = ?')
  .get(fixedUserId);

if (!existingFixedUserTickets || existingFixedUserTickets.count === 0) {
  const seedTicketsTx = db.transaction(() => {
    // 1. Ticket Ouvert (message joueur + message auto 24h)
    const t1 = db
      .prepare(
        `INSERT INTO tickets (user_id, pseudo, email, category, subject, status)
         VALUES (?, ?, ?, ?, ?, 'Ouvert')`
      )
      .run(
        fixedUserId,
        fixedUserPseudo,
        fixedUserEmail,
        'Support technique / Bug',
        'Test — Problème de sauvegarde inventaire après redémarrage'
      );
    db.prepare(
      `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
       VALUES (?, 'player', ?, ?)`
    ).run(
      t1.lastInsertRowid,
      fixedUserPseudo,
      'Bonjour le staff, voici un ticket de test au statut Ouvert pour tester la réponse ou le passage en cours depuis le Dashboard Admin.'
    );
    db.prepare(
      `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
       VALUES (?, 'admin', 'Système automatique — Nocturna Roleplay', ?)`
    ).run(
      t1.lastInsertRowid,
      `Bonjour ${fixedUserPseudo}, votre ticket #${t1.lastInsertRowid} a bien été enregistré. Votre ticket sera traité sous 24 heures par un membre de notre équipe.`
    );

    // 2. Ticket Répondu (message joueur + message auto 24h + réponse staff)
    const t2 = db
      .prepare(
        `INSERT INTO tickets (user_id, pseudo, email, category, subject, status)
         VALUES (?, ?, ?, ?, ?, 'Répondu')`
      )
      .run(
        fixedUserId,
        fixedUserPseudo,
        fixedUserEmail,
        'Question générale',
        'Test — Dossier de reprise entreprise civile'
      );
    db.prepare(
      `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
       VALUES (?, 'player', ?, ?)`
    ).run(
      t2.lastInsertRowid,
      fixedUserPseudo,
      'Bonjour, où dois-je déposer les éléments complémentaires pour la reprise d’un commerce en centre-ville ?'
    );
    db.prepare(
      `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
       VALUES (?, 'admin', 'Système automatique — Nocturna Roleplay', ?)`
    ).run(
      t2.lastInsertRowid,
      `Bonjour ${fixedUserPseudo}, votre ticket #${t2.lastInsertRowid} a bien été enregistré. Votre ticket sera traité sous 24 heures par un membre de notre équipe.`
    );
    db.prepare(
      `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
       VALUES (?, 'admin', ?, ?)`
    ).run(
      t2.lastInsertRowid,
      'Staff Nocturna Roleplay',
      'Bonjour ! Vous pouvez directement joindre le récapitulatif ici dans votre ticket. L’équipe étudiera votre dossier rapidement.'
    );
  });

  seedTicketsTx();
}

// Ensure any existing Ouvert ticket without an admin/system reply receives the automatic 24h message (while keeping status = 'Ouvert')
const openTicketsMissingAutoReply = db
  .prepare(
    `SELECT t.id, t.pseudo
     FROM tickets t
     WHERE t.status = 'Ouvert'
       AND NOT EXISTS (
         SELECT 1 FROM ticket_messages tm
         WHERE tm.ticket_id = t.id AND tm.sender_role = 'admin'
       )`
  )
  .all();

if (openTicketsMissingAutoReply.length > 0) {
  const insertAutoReply = db.prepare(
    `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
     VALUES (?, 'admin', 'Système automatique — Nocturna Roleplay', ?)`
  );
  const backfillTx = db.transaction(() => {
    for (const ticket of openTicketsMissingAutoReply) {
      insertAutoReply.run(
        ticket.id,
        `Bonjour ${ticket.pseudo}, votre ticket #${ticket.id} a bien été enregistré. Votre ticket sera traité sous 24 heures par un membre de notre équipe.`
      );
    }
  });
  backfillTx();
}

function createSession(userId, role) {
  const now = Date.now();
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = now + SESSION_TTL_MS;
  db.prepare('INSERT INTO sessions (token, user_id, role, expires_at) VALUES (?, ?, ?, ?)').run(
    token,
    userId,
    role,
    expiresAt
  );
  return token;
}

function getValidSession(token, expectedRole) {
  if (!token || typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token)) {
    return null;
  }
  const session = db
    .prepare('SELECT token, user_id, role, expires_at FROM sessions WHERE token = ? AND role = ?')
    .get(token, expectedRole);
  if (!session) return null;
  if (!session.expires_at || session.expires_at < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return session;
}

function deleteSession(token) {
  if (!token || typeof token !== 'string') return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

function generateSixDigitCode() {
  return crypto.randomInt(100000, 1000000).toString();
}

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// --- Nodemailer Helper reading smtp_config from SQLite ---
async function sendMailFromDb({ to, subject, html, text }) {
  const config = db.prepare('SELECT smtp_email, smtp_pass FROM smtp_config WHERE id = 1').get();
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
    from: `"Nocturna Roleplay" <${config.smtp_email}>`,
    to,
    subject,
    text,
    html,
  });
}

function buildEmailLayout({ title, intro, code, footerNote, bodyHtml }) {
  return `
    <div style="background-color:#050507;color:#f4f4f7;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;padding:32px 16px;">
      <div style="max-width:560px;margin:0 auto;background-color:#0c0c0f;border:1px solid #1f1f26;border-radius:12px;padding:32px;">
        <div style="font-size:18px;font-weight:700;color:#d97706;letter-spacing:0.02em;margin-bottom:20px;">
          Nocturna Roleplay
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

// --- Express App & Middlewares ---
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// --- In-memory IP Rate Limiter (Anti-spam & Brute-force protection) ---
function createRateLimiter({ windowMs = 60 * 1000, max = 5, keyPrefix = 'global' } = {}) {
  const buckets = new Map();

  return (req, res, next) => {
    const forwarded = req.headers['x-forwarded-for'];
    const clientIp =
      (typeof forwarded === 'string' && forwarded.split(',')[0].trim()) ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';
    const bucketKey = `${keyPrefix}:${clientIp}`;
    const now = Date.now();

    // Opportunistic cleanup to keep memory bounded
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

const authRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 5,
  keyPrefix: 'auth',
});

const emailRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 5,
  keyPrefix: 'email',
});

const contactRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 5,
  keyPrefix: 'contact',
});

function extractBearer(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

const AUTO_SUSPEND_WARN_THRESHOLD = 3;
const WARN_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

function computeWarnExpiresAtIso() {
  return new Date(Date.now() + WARN_DURATION_MS).toISOString();
}

function parseSqliteUtcDate(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const iso = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

function syncExpiredUserWarnings(userId = null) {
  const rows = userId
    ? db
        .prepare(
          'SELECT id, expires_at, created_at FROM user_warnings WHERE user_id = ? AND is_active = 1'
        )
        .all(userId)
    : db
        .prepare('SELECT id, expires_at, created_at FROM user_warnings WHERE is_active = 1')
        .all();

  const now = Date.now();
  for (const row of rows) {
    let expiresMs = parseSqliteUtcDate(row.expires_at);
    if (expiresMs === null) {
      const createdMs = parseSqliteUtcDate(row.created_at);
      if (createdMs !== null) {
        expiresMs = createdMs + WARN_DURATION_MS;
        db.prepare('UPDATE user_warnings SET expires_at = ? WHERE id = ?').run(
          new Date(expiresMs).toISOString(),
          row.id
        );
      }
    }
    if (expiresMs !== null && now >= expiresMs) {
      db.prepare('UPDATE user_warnings SET is_active = 0 WHERE id = ?').run(row.id);
    }
  }
}

function syncAllExpiredSanctions() {
  syncExpiredUserWarnings();
  const suspendedRows = db
    .prepare('SELECT * FROM users WHERE is_suspended = 1 AND suspended_until IS NOT NULL')
    .all();
  for (const row of suspendedRows) {
    syncUserSuspensionExpiry(row);
  }
}

function syncUserSuspensionExpiry(userRow) {
  if (!userRow || !userRow.is_suspended || !userRow.suspended_until) {
    return userRow;
  }
  const expiresMs = parseSqliteUtcDate(userRow.suspended_until);
  if (expiresMs !== null && Date.now() >= expiresMs) {
    const nextAppealStatus =
      userRow.suspension_appeal_status === 'pending'
        ? 'none'
        : userRow.suspension_appeal_status || 'none';
    db.prepare(
      `UPDATE users
       SET is_suspended = 0, suspension_reason = '', suspended_until = NULL, suspended_at = NULL, suspended_by_name = '',
           suspension_appeal_status = ?
       WHERE id = ?`
    ).run(nextAppealStatus, userRow.id);
    return {
      ...userRow,
      is_suspended: 0,
      suspension_reason: '',
      suspended_until: null,
      suspended_at: null,
      suspended_by_name: '',
      suspension_appeal_status: nextAppealStatus,
    };
  }
  return userRow;
}

function computeAccountStanding(isSuspended, activeWarningsCount) {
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

function listUserWarnings(userId) {
  syncExpiredUserWarnings(userId);
  const rows = db
    .prepare(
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
       ORDER BY id DESC`
    )
    .all(userId);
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

function listUserStaffNotes(userId) {
  const rows = db
    .prepare(
      `SELECT id, user_id, admin_id, admin_name, content, created_at
       FROM user_staff_notes
       WHERE user_id = ?
       ORDER BY id DESC`
    )
    .all(userId);
  return rows.map((n) => ({
    id: n.id,
    user_id: n.user_id,
    admin_id: n.admin_id ?? null,
    admin_name: n.admin_name || 'Staff',
    content: n.content,
    created_at: n.created_at,
  }));
}

function buildUserProfile(rawUserRow, includeWarnings = true) {
  const userRow = syncUserSuspensionExpiry(rawUserRow);
  syncExpiredUserWarnings(userRow.id);
  const roleId =
    typeof userRow?.role_id === 'string' && userRow.role_id.trim()
      ? userRow.role_id.trim()
      : 'membre';
  const roleRow =
    db.prepare('SELECT id, name, name_html FROM staff_roles WHERE id = ?').get(roleId) ||
    db.prepare("SELECT id, name, name_html FROM staff_roles WHERE id = 'membre'").get();

  const warnings = includeWarnings ? listUserWarnings(userRow.id) : [];
  const activeWarningsCount = includeWarnings
    ? warnings.filter((w) => w.is_active).length
    : Number(
        db
          .prepare('SELECT COUNT(*) AS count FROM user_warnings WHERE user_id = ? AND is_active = 1')
          .get(userRow.id)?.count || 0
      );
  const isSuspended = Boolean(userRow.is_suspended);
  const standing = computeAccountStanding(isSuspended, activeWarningsCount);

  return {
    id: userRow.id,
    pseudo: userRow.pseudo,
    email: userRow.email,
    role_id: roleRow?.id || 'membre',
    role_name: roleRow?.name || 'Membre',
    role_name_html: typeof roleRow?.name_html === 'string' ? roleRow.name_html : '',
    is_suspended: isSuspended,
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
    standing_label: standing.label,
    warnings,
    created_at: userRow.created_at,
  };
}

function requireUser(req, res, next) {
  const token = extractBearer(req);
  const session = getValidSession(token, 'user');
  if (!session) {
    return res.status(401).json({ error: 'Authentification requise.' });
  }
  const user = db
    .prepare(
      `SELECT id, pseudo, email, role_id, is_verified, is_suspended, suspension_reason,
              suspended_until, suspended_at, suspended_by_name,
              suspension_appeal_status, suspension_appeal_message, suspension_appeal_reply,
              suspension_appeal_created_at, suspension_appeal_reviewed_by, suspension_appeal_reviewed_at,
              created_at
       FROM users
       WHERE id = ?`
    )
    .get(session.user_id);
  if (!user || !user.is_verified) {
    deleteSession(token);
    return res.status(401).json({ error: 'Session invalide ou compte non vérifié.' });
  }
  req.user = buildUserProfile(user, true);
  req.sessionToken = token;
  next();
}

function requireNotSuspended(req, res, next) {
  if (req.user?.is_suspended) {
    return res.status(403).json({
      error: `Votre compte est actuellement suspendu${
        req.user.suspension_reason ? ` (${req.user.suspension_reason})` : ''
      }. Consultez l’onglet « Statut du compte » dans votre Espace Joueur.`,
      suspended: true,
    });
  }
  next();
}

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

function sanitizeRoleNameHtml(raw) {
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

  // Validate any url(...) references (only up to 2 public http/https URLs allowed)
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

function formatRoleRow(roleRow) {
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

function buildAdminProfile(adminRow) {
  const roleRow =
    db.prepare('SELECT * FROM staff_roles WHERE id = ?').get(adminRow.role_id) ||
    db.prepare("SELECT * FROM staff_roles WHERE id = 'helper'").get() || {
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
    created_at: adminRow.created_at,
  };
}

function adminHasPermission(adminProfile, permKey) {
  if (!adminProfile) return false;
  if (adminProfile.is_founder) return true;
  return Boolean(adminProfile.permissions?.[permKey]);
}

function syncExpiredStaffSanctions() {
  db.prepare(
    `UPDATE staff_sanctions
     SET is_active = 0,
         resolved_by_name = CASE WHEN resolved_by_name = '' THEN 'Expiration automatique' ELSE resolved_by_name END,
         resolved_at = COALESCE(resolved_at, datetime('now'))
     WHERE is_active = 1
       AND expires_at IS NOT NULL
       AND TRIM(expires_at) != ''
       AND datetime(expires_at) <= datetime('now')`
  ).run();
}

function getActiveStaffSuspension(adminId) {
  syncExpiredStaffSanctions();
  return db
    .prepare(
      `SELECT id, reason, expires_at
       FROM staff_sanctions
       WHERE staff_admin_id = ?
         AND type = 'Suspension'
         AND is_active = 1
       ORDER BY id DESC
       LIMIT 1`
    )
    .get(adminId);
}

function requireAdmin(req, res, next) {
  const token = extractBearer(req);
  const session = getValidSession(token, 'admin');
  if (!session) {
    return res.status(401).json({ error: 'Accès administrateur requis.' });
  }
  const admin = db
    .prepare('SELECT id, email, name, role_id, created_at FROM admins WHERE id = ?')
    .get(session.user_id);
  if (!admin) {
    deleteSession(token);
    return res.status(401).json({ error: 'Compte administrateur invalide.' });
  }
  const activeSuspension = getActiveStaffSuspension(admin.id);
  if (activeSuspension) {
    deleteSession(token);
    return res.status(403).json({
      error: `Accès staff suspendu : ${activeSuspension.reason || 'Sanction administrative en cours.'}`,
    });
  }
  req.admin = buildAdminProfile(admin);
  req.sessionToken = token;
  next();
}

function requirePermission(...permKeys) {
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

function requireAnyPermission(...permKeys) {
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

const LOG_CATEGORIES = new Set([
  'applications',
  'tickets',
  'offers',
  'rules',
  'team',
  'players',
  'roles',
  'staff',
]);

function recordAdminLog(req, category, action, details = '') {
  try {
    const actorId = Number.isInteger(Number(req?.admin?.id)) ? Number(req.admin.id) : null;
    const actorName = String(req?.admin?.name || req?.admin?.email || 'Système').trim().slice(0, 80);
    const actorRoleName = String(req?.admin?.role_name || '').trim().slice(0, 60);
    const safeCategory = LOG_CATEGORIES.has(category) ? category : 'staff';
    const safeAction = String(action || '').trim().slice(0, 220);
    const safeDetails = String(details || '').trim().slice(0, 600);
    if (!safeAction) return;
    db.prepare(
      `INSERT INTO admin_logs (actor_id, actor_name, actor_role_name, category, action, details)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(actorId, actorName, actorRoleName, safeCategory, safeAction, safeDetails);
  } catch (err) {
    console.error('recordAdminLog error:', err?.message || err);
  }
}

// --- Discord Webhooks Integration ---
const DISCORD_WEBHOOK_URL_REGEX =
  /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9._-]+(?:\?.*)?$/;

function isValidDiscordWebhookUrl(url) {
  if (!url) return true;
  return DISCORD_WEBHOOK_URL_REGEX.test(String(url).trim());
}

function getDiscordWebhookSettings() {
  const row = db
    .prepare(
      `SELECT enabled, default_webhook_url, applications_webhook_url, tickets_webhook_url,
              sanctions_webhook_url, notify_applications, notify_tickets, notify_sanctions, updated_at
       FROM discord_webhook_settings WHERE id = 1`
    )
    .get();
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

async function postDiscordWebhookPayload(webhookUrl, embed, { throwOnError = false } = {}) {
  const cleanUrl = String(webhookUrl || '').trim();
  if (!cleanUrl || !DISCORD_WEBHOOK_URL_REGEX.test(cleanUrl)) {
    if (throwOnError) {
      throw new Error('URL de webhook Discord invalide ou manquante.');
    }
    return false;
  }

  const payload = {
    username: 'Nocturna Roleplay',
    embeds: [
      {
        color: 0xd97706,
        timestamp: new Date().toISOString(),
        footer: { text: 'Nocturna Roleplay — Administration' },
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

function sendDiscordWebhook(category, embed) {
  try {
    const settings = getDiscordWebhookSettings();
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

    void postDiscordWebhookPayload(targetUrl, embed);
  } catch (err) {
    console.error('sendDiscordWebhook error:', err?.message || err);
  }
}

// --- Recruitment Offers Catalog (persisted in SQLite) ---
const DEFAULT_RECRUITMENT_OFFERS = [
  {
    id: 'helper',
    title: 'Helper',
    department: 'Accueil & Support Communautaire',
    commitment: '',
    slots: '4 postes ouverts',
    summary:
      "Accompagnez les nouveaux joueurs dès leur arrivée, répondez à leurs questions sur le règlement ou le gameplay et assurez un support communautaire réactif.",
    requirements: [
      'Excellente connaissance du règlement de Nocturna Roleplay et des bases du Roleplay',
      'Sens de l’écoute, pédagogie et patience auprès des nouveaux arrivants',
      'Microphone fonctionnel et maîtrise claire du français écrit et oral',
      'Disponibilité régulière en soirée et le week-end sur Discord et en jeu',
    ],
  },
  {
    id: 'developpeur',
    title: 'Développeur',
    department: 'Pôle Technique',
    commitment: '',
    slots: '2 postes ouverts',
    summary:
      "Concevez et optimisez nos scripts gameplay, interfaces NUI et systèmes économiques sur mesure afin d'offrir une fluidité irréprochable aux joueurs.",
    requirements: [
      'Maîtrise solide de Lua (FiveM / ox_lib) ou TypeScript / React pour les NUI',
      'Connaissance des bases de données SQL et optimisation des ressources (resmon)',
      'Capacité à travailler avec Git et à documenter ses modules',
      'Sens du détail et compréhension des mécaniques RP immersives',
    ],
  },
  {
    id: 'redacteur-rp',
    title: 'Rédacteur RP',
    department: 'Direction Narrative',
    commitment: '',
    slots: '2 postes ouverts',
    summary:
      "Façonnez l'histoire vivante de Nocturna Roleplay : arcs narratifs saisonniers, communiqués gouvernementaux, journaux en jeu et dossiers de factions.",
    requirements: [
      'Qualité rédactionnelle irréprochable et créativité narrative',
      'Compréhension approfondie du lore urbain contemporain et politique',
      'Capacité à collaborer avec les équipes événementielles et factions légales',
      'Portfolio ou exemples de récits / dossiers RP appréciés',
    ],
  },
  {
    id: 'support',
    title: 'Support',
    department: 'Accueil & Assistance',
    commitment: '',
    slots: '4 postes ouverts',
    summary:
      'Accueillez les nouveaux arrivants, guidez-les lors des entretiens whitelist et répondez rapidement aux demandes techniques sur Discord.',
    requirements: [
      'Sens de l’écoute, patience et courtoisie en toute circonstance',
      'Bonne connaissance des règles de base du Roleplay et de notre règlement',
      'Présence active sur Discord pour le suivi des tickets premiers secours',
      'Esprit d’équipe pour remonter efficacement les bugs ou cas complexes',
    ],
  },
  {
    id: 'animateur',
    title: 'Animateur Événementiel',
    department: 'Vie du Serveur',
    commitment: '',
    slots: '2 postes ouverts',
    summary:
      'Orchestrer des événements immersifs à l’échelle de la ville : festivals, procès publics, ventes aux enchères et opérations scénarisées.',
    requirements: [
      'Expérience en mise en scène et coordination multi-factions',
      'Aisance avec les outils d’animation en jeu et la gestion de figurants',
      'Force de proposition pour dynamiser l’économie et la vie civile',
      'Disponibilité lors des créneaux de forte affluence (20h - 00h)',
    ],
  },
];

const existingOffersCount = db.prepare('SELECT COUNT(*) AS count FROM recruitment_offers').get();
if (!existingOffersCount || existingOffersCount.count === 0) {
  const insertDefaultOffer = db.prepare(
    `INSERT INTO recruitment_offers (id, title, department, commitment, slots, summary, requirements_json, is_open, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
  );
  const seedOffersTx = db.transaction(() => {
    DEFAULT_RECRUITMENT_OFFERS.forEach((offer, idx) => {
      insertDefaultOffer.run(
        offer.id,
        offer.title,
        offer.department,
        offer.commitment,
        offer.slots,
        offer.summary,
        JSON.stringify(offer.requirements),
        idx
      );
    });
  });
  seedOffersTx();
} else {
  db.prepare("UPDATE recruitment_offers SET commitment = '' WHERE commitment LIKE 'Minimum %'").run();
}

function formatOfferRow(row) {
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

function getAllRecruitmentOffers() {
  const rows = db
    .prepare('SELECT * FROM recruitment_offers ORDER BY sort_order ASC, title ASC')
    .all();
  return rows.map(formatOfferRow);
}

// --- Public Routes ---
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/offers', (_req, res) => {
  res.json({ offers: getAllRecruitmentOffers() });
});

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

function listPublicTeamMembers() {
  const rows = db
    .prepare(
      `SELECT tm.id, tm.name, tm.role_id, tm.specialty, tm.avatar_url, tm.sort_order,
              r.name AS role_name, r.color AS role_color, r.name_html AS role_name_html,
              r.is_founder AS is_founder
       FROM team_members tm
       LEFT JOIN staff_roles r ON r.id = tm.role_id
       ORDER BY COALESCE(r.sort_order, 99) ASC, tm.sort_order ASC, tm.id ASC`
    )
    .all();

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

app.get('/api/team', (_req, res) => {
  res.json({ members: listPublicTeamMembers() });
});

// --- Player Authentication Routes ---
app.post('/api/auth/register', emailRateLimiter, async (req, res) => {
  try {
    const pseudo = typeof req.body?.pseudo === 'string' ? req.body.pseudo.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (pseudo.length < 2 || pseudo.length > 32) {
      return res.status(400).json({ error: 'Le pseudo doit contenir entre 2 et 32 caractères.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Adresse e-mail invalide.' });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' });
    }

    const existing = db.prepare('SELECT id, is_verified FROM users WHERE LOWER(email) = ?').get(email);
    if (existing && existing.is_verified === 1) {
      return res.status(400).json({ error: 'Cet e-mail est déjà utilisé par un compte vérifié.' });
    }

    const code = generateSixDigitCode();
    const expiresAt = Date.now() + 20 * 60 * 1000;
    const passwordHash = hashPassword(password);

    if (existing) {
      db.prepare(
        `UPDATE users
         SET pseudo = ?, password_hash = ?, role_id = 'membre', verification_code = ?, verification_expires_at = ?
         WHERE id = ?`
      ).run(pseudo, passwordHash, code, expiresAt, existing.id);
    } else {
      db.prepare(
        `INSERT INTO users (pseudo, email, password_hash, role_id, is_verified, verification_code, verification_expires_at)
         VALUES (?, ?, ?, 'membre', 0, ?, ?)`
      ).run(pseudo, email, passwordHash, code, expiresAt);
    }

    await sendMailFromDb({
      to: email,
      subject: 'Nocturna Roleplay — Code de vérification de votre compte',
      text: `Bonjour ${pseudo},\n\nVotre code de vérification Nocturna Roleplay est : ${code}\nCe code est valable pendant 20 minutes.\n\nL'équipe Nocturna Roleplay`,
      html: buildEmailLayout({
        title: 'Vérifiez votre adresse e-mail',
        intro: `Bienvenue sur Nocturna Roleplay, ${pseudo}. Saisissez le code à 6 chiffres ci-dessous pour activer votre Espace Joueur :`,
        code,
        footerNote: 'Ce code est valable pendant 20 minutes. Si vous n’êtes pas à l’origine de cette inscription, vous pouvez ignorer cet e-mail.',
      }),
    });

    res.status(existing ? 200 : 201).json({
      message: existing
        ? 'Ce compte existe déjà mais n’est pas encore vérifié. Un nouveau code à 6 chiffres vient d’être envoyé par e-mail.'
        : 'Compte créé. Un code de vérification à 6 chiffres vient d’être envoyé par e-mail.',
      email,
    });
  } catch (error) {
    if (error && error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(400).json({ error: 'Cet e-mail est déjà utilisé par un compte vérifié.' });
    }
    console.error('Register error:', error.message);
    res.status(500).json({
      error: "Impossible d'envoyer l'e-mail de vérification. Vérifiez l'adresse ou réessayez plus tard.",
    });
  }
});

app.post('/api/auth/verify', authRateLimiter, (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

  if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'E-mail ou code à 6 chiffres invalide.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(email);
  if (!user) {
    return res.status(404).json({ error: 'Aucun compte trouvé pour cette adresse e-mail.' });
  }
  if (user.is_verified === 1) {
    return res.status(400).json({ error: 'Ce compte est déjà vérifié. Vous pouvez vous connecter.' });
  }
  if (!user.verification_code || user.verification_code !== code) {
    return res.status(400).json({ error: 'Code de vérification incorrect.' });
  }
  if (!user.verification_expires_at || user.verification_expires_at < Date.now()) {
    return res.status(400).json({ error: 'Ce code a expiré (validité 20 min). Demandez un nouveau code.' });
  }

  db.prepare(
    `UPDATE users
     SET is_verified = 1, verification_code = NULL, verification_expires_at = NULL
     WHERE id = ?`
  ).run(user.id);

  const token = createSession(user.id, 'user');
  res.json({
    message: 'Compte vérifié avec succès.',
    token,
    user: buildUserProfile(user),
  });
});

app.post('/api/auth/resend-code', emailRateLimiter, async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Adresse e-mail invalide.' });
    }

    const user = db.prepare('SELECT id, pseudo, email, is_verified FROM users WHERE LOWER(email) = ?').get(email);
    if (!user) {
      return res.status(404).json({ error: 'Aucun compte associé à cette adresse e-mail.' });
    }
    if (user.is_verified === 1) {
      return res.status(400).json({ error: 'Ce compte est déjà vérifié.' });
    }

    const code = generateSixDigitCode();
    const expiresAt = Date.now() + 20 * 60 * 1000;
    db.prepare(
      'UPDATE users SET verification_code = ?, verification_expires_at = ? WHERE id = ?'
    ).run(code, expiresAt, user.id);

    await sendMailFromDb({
      to: user.email,
      subject: 'Nocturna Roleplay — Nouveau code de vérification',
      text: `Bonjour ${user.pseudo},\n\nVoici votre nouveau code de vérification Nocturna Roleplay : ${code}\nCe code est valable pendant 20 minutes.\n\nL'équipe Nocturna Roleplay`,
      html: buildEmailLayout({
        title: 'Nouveau code de vérification',
        intro: `Bonjour ${user.pseudo}, voici votre nouveau code à 6 chiffres pour finaliser la création de votre compte :`,
        code,
        footerNote: 'Ce code est valable pendant 20 minutes.',
      }),
    });

    res.json({ message: 'Un nouveau code de vérification a été envoyé à votre adresse e-mail.' });
  } catch (error) {
    console.error('Resend code error:', error.message);
    res.status(500).json({ error: "Erreur lors de l'envoi du nouveau code par e-mail." });
  }
});

async function handleUserLogin(req, res) {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email) || !password) {
    return res.status(400).json({ error: 'Veuillez renseigner votre e-mail et votre mot de passe.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Identifiants incorrects.' });
  }

  if (user.is_verified !== 1) {
    const code = generateSixDigitCode();
    const expiresAt = Date.now() + 20 * 60 * 1000;
    db.prepare(
      'UPDATE users SET verification_code = ?, verification_expires_at = ? WHERE id = ?'
    ).run(code, expiresAt, user.id);

    let emailSent = true;
    try {
      await sendMailFromDb({
        to: user.email,
        subject: 'Nocturna Roleplay — Code de vérification de votre compte',
        text: `Bonjour ${user.pseudo},\n\nVotre code de vérification Nocturna Roleplay est : ${code}\nCe code est valable pendant 20 minutes.\n\nL'équipe Nocturna Roleplay`,
        html: buildEmailLayout({
          title: 'Vérifiez votre adresse e-mail',
          intro: `Bonjour ${user.pseudo}, saisissez ce nouveau code à 6 chiffres pour activer votre Espace Joueur :`,
          code,
          footerNote: 'Ce code est valable pendant 20 minutes.',
        }),
      });
    } catch (mailError) {
      emailSent = false;
      console.error('Login verification mail error:', mailError.message);
    }

    return res.status(403).json({
      error: emailSent
        ? "Votre compte n'est pas encore vérifié. Un nouveau code à 6 chiffres vient d'être envoyé par e-mail."
        : "Votre compte n'est pas encore vérifié. Saisissez votre code à 6 chiffres ou cliquez sur « Renvoyer un nouveau code ».",
      unverified: true,
      needsVerification: true,
      email: user.email,
    });
  }

  const token = createSession(user.id, 'user');
  return res.json({
    token,
    user: buildUserProfile(user),
  });
}

function handleAdminLogin(req, res) {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email) || !password) {
    return res.status(400).json({ error: 'Veuillez saisir votre e-mail et mot de passe administrateur.' });
  }

  const admin = db.prepare('SELECT * FROM admins WHERE LOWER(email) = ?').get(email);
  if (!admin || !verifyPassword(password, admin.password_hash)) {
    return res.status(401).json({ error: 'Identifiants administrateur invalides.' });
  }

  const activeSuspension = getActiveStaffSuspension(admin.id);
  if (activeSuspension) {
    return res.status(403).json({
      error: `Votre accès staff est actuellement suspendu (${activeSuspension.reason}).`,
    });
  }

  const token = createSession(admin.id, 'admin');
  return res.json({
    token,
    admin: buildAdminProfile(admin),
  });
}

app.post('/api/auth/login', authRateLimiter, handleUserLogin);

app.post('/api/login', authRateLimiter, (req, res) => {
  if (req.body?.role === 'admin') {
    return handleAdminLogin(req, res);
  }
  return handleUserLogin(req, res);
});

function handleLogout(req, res) {
  const token = extractBearer(req);
  if (token) {
    deleteSession(token);
  }
  res.json({ ok: true, message: 'Déconnexion réussie.' });
}

app.post('/api/logout', handleLogout);
app.post('/api/auth/logout', handleLogout);
app.post('/api/admin/logout', handleLogout);

app.post('/api/auth/forgot-password', emailRateLimiter, async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Adresse e-mail invalide.' });
    }

    const user = db
      .prepare('SELECT id, pseudo, email, is_verified FROM users WHERE LOWER(email) = ?')
      .get(email);

    if (user && user.is_verified === 1) {
      const code = generateSixDigitCode();
      const expiresAt = Date.now() + 20 * 60 * 1000;
      db.prepare('UPDATE users SET reset_code = ?, reset_expires_at = ? WHERE id = ?').run(
        code,
        expiresAt,
        user.id
      );

      await sendMailFromDb({
        to: user.email,
        subject: 'Nocturna Roleplay — Réinitialisation de votre mot de passe',
        text: `Bonjour ${user.pseudo},\n\nVotre code de réinitialisation de mot de passe est : ${code}\nCe code est valable pendant 20 minutes.\n\nL'équipe Nocturna Roleplay`,
        html: buildEmailLayout({
          title: 'Réinitialisation de mot de passe',
          intro: `Bonjour ${user.pseudo}, utilisez le code à 6 chiffres ci-dessous pour définir un nouveau mot de passe sur Nocturna Roleplay :`,
          code,
          footerNote: "Ce code expire dans 20 minutes. Si vous n'avez pas demandé cette réinitialisation, ignorez simplement cet e-mail.",
        }),
      });
    }

    res.json({
      message: 'Si un compte vérifié correspond à cet e-mail, un code à 6 chiffres vient d’être envoyé.',
    });
  } catch (error) {
    console.error('Forgot password error:', error.message);
    res.status(500).json({ error: "Impossible d'envoyer l'e-mail de réinitialisation." });
  }
});

app.post('/api/auth/reset-password', authRateLimiter, (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'E-mail ou code à 6 chiffres invalide.' });
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE LOWER(email) = ? AND is_verified = 1').get(email);
  if (!user || !user.reset_code || user.reset_code !== code) {
    return res.status(400).json({ error: 'Code de réinitialisation invalide.' });
  }
  if (!user.reset_expires_at || user.reset_expires_at < Date.now()) {
    return res.status(400).json({ error: 'Ce code a expiré (validité 20 min). Veuillez en demander un nouveau.' });
  }

  db.prepare(
    'UPDATE users SET password_hash = ?, reset_code = NULL, reset_expires_at = NULL WHERE id = ?'
  ).run(hashPassword(newPassword), user.id);
  db.prepare("DELETE FROM sessions WHERE user_id = ? AND role = 'user'").run(user.id);

  res.json({ message: 'Votre mot de passe a été réinitialisé. Vous pouvez maintenant vous connecter.' });
});

// --- Authenticated Player Routes ---
app.get('/api/me', requireUser, (req, res) => {
  res.json({ user: req.user });
});

app.patch('/api/me', requireUser, requireNotSuspended, (req, res) => {
  const pseudo = typeof req.body?.pseudo === 'string' ? req.body.pseudo.trim() : '';
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!pseudo || pseudo.length < 2 || pseudo.length > 32) {
    return res.status(400).json({ error: 'Le pseudo doit contenir entre 2 et 32 caractères.' });
  }

  if (newPassword) {
    if (newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' });
    }
    const fullUser = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
    if (!currentPassword || !verifyPassword(currentPassword, fullUser.password_hash)) {
      return res.status(400).json({ error: 'Le mot de passe actuel est incorrect.' });
    }
    db.prepare('UPDATE users SET pseudo = ?, password_hash = ? WHERE id = ?').run(
      pseudo,
      hashPassword(newPassword),
      req.user.id
    );
  } else {
    db.prepare('UPDATE users SET pseudo = ? WHERE id = ?').run(pseudo, req.user.id);
  }

  const updated = db
    .prepare(
      `SELECT id, pseudo, email, role_id, is_suspended, suspension_reason, suspended_until,
              suspended_at, suspended_by_name,
              suspension_appeal_status, suspension_appeal_message, suspension_appeal_reply,
              suspension_appeal_created_at, suspension_appeal_reviewed_by, suspension_appeal_reviewed_at,
              created_at
       FROM users WHERE id = ?`
    )
    .get(req.user.id);
  res.json({ message: 'Paramètres mis à jour avec succès.', user: buildUserProfile(updated) });
});

// Player Sanction Appeals (warnings & active suspension — accessible even while suspended)
app.post('/api/me/warnings/:warningId/appeal', requireUser, (req, res) => {
  const warningId = Number(req.params.warningId);
  if (!Number.isInteger(warningId) || warningId <= 0) {
    return res.status(400).json({ error: 'Identifiant d’avertissement invalide.' });
  }

  const appealMessage =
    typeof req.body?.appeal_message === 'string' ? req.body.appeal_message.trim() : '';
  if (appealMessage.length < 10 || appealMessage.length > 2000) {
    return res.status(400).json({
      error: 'Votre message de contestation doit contenir entre 10 et 2000 caractères.',
    });
  }

  syncExpiredUserWarnings(req.user.id);
  const warning = db
    .prepare('SELECT * FROM user_warnings WHERE id = ? AND user_id = ?')
    .get(warningId, req.user.id);
  if (!warning) {
    return res.status(404).json({ error: 'Avertissement introuvable.' });
  }
  if (!warning.is_active) {
    return res.status(400).json({
      error: 'Seul un avertissement actif peut faire l’objet d’une contestation.',
    });
  }
  if (warning.appeal_status && warning.appeal_status !== 'none') {
    return res.status(400).json({
      error: 'Une contestation a déjà été envoyée pour cet avertissement.',
    });
  }

  db.prepare(
    `UPDATE user_warnings
     SET appeal_status = 'pending',
         appeal_message = ?,
         appeal_reply = '',
         appeal_created_at = datetime('now'),
         appeal_reviewed_by = '',
         appeal_reviewed_at = NULL
     WHERE id = ? AND user_id = ?`
  ).run(appealMessage, warningId, req.user.id);

  sendDiscordWebhook('sanctions', {
    title: `Contestation d'avertissement — ${req.user.pseudo}`,
    color: 0xf59e0b,
    fields: [
      { name: 'Joueur', value: `${req.user.pseudo} (#${req.user.id})`, inline: true },
      { name: 'Avertissement', value: `#${warningId} (${warning.severity})`, inline: true },
      { name: 'Motif initial', value: warning.reason.slice(0, 300), inline: false },
      { name: 'Message du joueur', value: appealMessage.slice(0, 900), inline: false },
    ],
  });

  const refreshedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({
    message: 'Votre contestation d’avertissement a été transmise au staff.',
    user: buildUserProfile(refreshedUser, true),
  });
});

app.post('/api/me/suspension/appeal', requireUser, (req, res) => {
  const appealMessage =
    typeof req.body?.appeal_message === 'string' ? req.body.appeal_message.trim() : '';
  if (appealMessage.length < 10 || appealMessage.length > 2000) {
    return res.status(400).json({
      error: 'Votre message de contestation doit contenir entre 10 et 2000 caractères.',
    });
  }

  const rawUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  const currentUser = syncUserSuspensionExpiry(rawUser);
  if (!currentUser || !currentUser.is_suspended) {
    return res.status(400).json({
      error: 'Votre compte ne fait pas l’objet d’une suspension active.',
    });
  }
  if (currentUser.suspension_appeal_status && currentUser.suspension_appeal_status !== 'none') {
    return res.status(400).json({
      error: 'Une contestation a déjà été déposée pour cette suspension.',
    });
  }

  db.prepare(
    `UPDATE users
     SET suspension_appeal_status = 'pending',
         suspension_appeal_message = ?,
         suspension_appeal_reply = '',
         suspension_appeal_created_at = datetime('now'),
         suspension_appeal_reviewed_by = '',
         suspension_appeal_reviewed_at = NULL
     WHERE id = ?`
  ).run(appealMessage, req.user.id);

  sendDiscordWebhook('sanctions', {
    title: `Contestation de suspension — ${req.user.pseudo}`,
    color: 0xf43f5e,
    fields: [
      { name: 'Joueur', value: `${req.user.pseudo} (#${req.user.id})`, inline: true },
      {
        name: 'Expiration',
        value: currentUser.suspended_until ? currentUser.suspended_until : 'Permanente',
        inline: true,
      },
      {
        name: 'Motif de suspension',
        value: (currentUser.suspension_reason || 'Non précisé').slice(0, 300),
        inline: false,
      },
      { name: 'Message du joueur', value: appealMessage.slice(0, 900), inline: false },
    ],
  });

  const refreshedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({
    message: 'Votre contestation de suspension a bien été envoyée à l’administration.',
    user: buildUserProfile(refreshedUser, true),
  });
});

app.get('/api/my-applications', requireUser, (req, res) => {
  // Never expose internal per-question breakdown (scores_json); expose final total_score only once evaluated
  const rows = db
    .prepare(
      `SELECT ${APPLICATION_SELECT_BASE},
              CASE WHEN status IN ('Acceptée', 'Refusée') THEN total_score ELSE NULL END AS total_score,
              appeal_message, COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply,
              created_at
       FROM applications
       WHERE user_id = ?
       ORDER BY datetime(created_at) DESC, id DESC`
    )
    .all(req.user.id);
  res.json({ applications: rows });
});

app.post('/api/applications/:id/appeal', requireUser, requireNotSuspended, (req, res) => {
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

  const existing = db
    .prepare('SELECT id, user_id, status, appeal_status FROM applications WHERE id = ? AND user_id = ?')
    .get(id, req.user.id);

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

  db.prepare(
    `UPDATE applications
     SET appeal_message = ?, appeal_status = 'pending'
     WHERE id = ? AND user_id = ?`
  ).run(appealMessage, id, req.user.id);

  const updated = db
    .prepare(
      `SELECT ${APPLICATION_SELECT_BASE},
              CASE WHEN status IN ('Acceptée', 'Refusée') THEN total_score ELSE NULL END AS total_score,
              appeal_message, COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply,
              created_at
       FROM applications
       WHERE id = ? AND user_id = ?`
    )
    .get(id, req.user.id);

  sendDiscordWebhook('applications', {
    title: `Contestation de candidature #${id}`,
    color: 0xf59e0b,
    fields: [
      { name: 'Joueur', value: req.user.pseudo, inline: true },
      { name: 'Message', value: appealMessage.slice(0, 900), inline: false },
    ],
  });

  res.json({
    message: 'Votre contestation a bien été envoyée à l’équipe d’administration.',
    application: updated,
  });
});

app.post('/api/applications', requireUser, requireNotSuspended, (req, res) => {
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
  const matchingOffer = db
    .prepare('SELECT id, is_open FROM recruitment_offers WHERE LOWER(title) = LOWER(?)')
    .get(position);
  if (matchingOffer && !matchingOffer.is_open) {
    return res.status(403).json({
      error: `Les candidatures pour le poste « ${position} » sont actuellement fermées.`,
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
  const result = db
    .prepare(
      `INSERT INTO applications (
         user_id, pseudo, email, position, age, discord, has_microphone, was_staff_before,
         availability, experience, why_aetheria, motivation, ${QUESTION_COLUMNS_SQL}, status
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${placeholders}, 'En attente')`
    )
    .run(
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
      ...questionValues
    );

  const created = db
    .prepare(
      `SELECT ${APPLICATION_SELECT_BASE},
              appeal_message, COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply,
              created_at
       FROM applications
       WHERE id = ?`
    )
    .get(result.lastInsertRowid);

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
});

// --- Player Ticket Routes ---
function getTicketWithMessages(ticketId) {
  const ticket = db
    .prepare(
      `SELECT t.*,
              tr.rating AS rating,
              COALESCE(tr.comment, '') AS rating_comment,
              tr.created_at AS rated_at,
              COALESCE(tr.staff_name, '') AS rated_staff_name
       FROM tickets t
       LEFT JOIN ticket_ratings tr ON tr.ticket_id = t.id
       WHERE t.id = ?`
    )
    .get(ticketId);
  if (!ticket) return null;
  const messages = db
    .prepare(
      `SELECT id, ticket_id, sender_role, sender_name, admin_id, message, created_at
       FROM ticket_messages
       WHERE ticket_id = ?
       ORDER BY datetime(created_at) ASC, id ASC`
    )
    .all(ticketId);
  return {
    ...ticket,
    rating: ticket.rating === null || ticket.rating === undefined ? null : Number(ticket.rating),
    rating_dismissed: Boolean(ticket.rating_dismissed),
    messages_count: messages.length,
    last_sender_role: messages.length > 0 ? messages[messages.length - 1].sender_role : null,
    messages,
  };
}

app.get('/api/tickets', requireUser, (req, res) => {
  const rows = db
    .prepare(
      `SELECT t.*,
              tr.rating AS rating,
              COALESCE(tr.comment, '') AS rating_comment,
              tr.created_at AS rated_at,
              COALESCE(tr.staff_name, '') AS rated_staff_name,
              (SELECT COUNT(*) FROM ticket_messages tm WHERE tm.ticket_id = t.id) AS messages_count,
              (SELECT tm.sender_role FROM ticket_messages tm WHERE tm.ticket_id = t.id ORDER BY datetime(tm.created_at) DESC, tm.id DESC LIMIT 1) AS last_sender_role
       FROM tickets t
       LEFT JOIN ticket_ratings tr ON tr.ticket_id = t.id
       WHERE t.user_id = ?
       ORDER BY CASE WHEN t.status = 'Fermé' THEN 1 ELSE 0 END ASC, datetime(t.updated_at) DESC, t.id DESC`
    )
    .all(req.user.id);
  res.json({
    tickets: rows.map((row) => ({
      ...row,
      rating: row.rating === null || row.rating === undefined ? null : Number(row.rating),
      rating_dismissed: Boolean(row.rating_dismissed),
    })),
  });
});

app.get('/api/tickets/:id', requireUser, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant de ticket invalide.' });
  }
  const ticket = getTicketWithMessages(id);
  if (!ticket || ticket.user_id !== req.user.id) {
    return res.status(404).json({ error: 'Ticket introuvable.' });
  }
  res.json({ ticket });
});

app.post('/api/tickets', requireUser, requireNotSuspended, contactRateLimiter, (req, res) => {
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

  const createTicketTx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO tickets (user_id, pseudo, email, category, subject, status)
         VALUES (?, ?, ?, ?, ?, 'Ouvert')`
      )
      .run(req.user.id, req.user.pseudo, req.user.email, category, subject);

    const ticketId = info.lastInsertRowid;
    db.prepare(
      `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
       VALUES (?, 'player', ?, ?)`
    ).run(ticketId, req.user.pseudo, message);

    db.prepare(
      `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
       VALUES (?, 'admin', 'Système automatique — Nocturna Roleplay', ?)`
    ).run(
      ticketId,
      `Bonjour ${req.user.pseudo}, votre ticket #${ticketId} a bien été enregistré. Votre ticket sera traité sous 24 heures par un membre de notre équipe.`
    );

    return ticketId;
  });

  const createdId = createTicketTx();
  const createdTicket = getTicketWithMessages(createdId);

  sendDiscordWebhook('tickets', {
    title: `Nouveau ticket #${createdId}`,
    color: 0x0ea5e9,
    fields: [
      { name: 'Joueur', value: req.user.pseudo, inline: true },
      { name: 'Catégorie', value: category, inline: true },
      { name: 'Sujet', value: subject, inline: false },
      { name: 'Message', value: message.slice(0, 700), inline: false },
    ],
  });

  res.status(201).json({
    message: `Ticket #${createdId} créé avec succès.`,
    ticket: createdTicket,
  });
});

app.post('/api/tickets/:id/messages', requireUser, requireNotSuspended, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant de ticket invalide.' });
  }
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (message.length < 2 || message.length > 5000) {
    return res.status(400).json({ error: 'Votre message doit contenir entre 2 et 5000 caractères.' });
  }

  const existing = db.prepare('SELECT * FROM tickets WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (!existing) {
    return res.status(404).json({ error: 'Ticket introuvable.' });
  }
  if (existing.status === 'Fermé') {
    return res.status(400).json({ error: 'Ce ticket est clôturé et ne peut plus recevoir de réponse.' });
  }

  const replyTx = db.transaction(() => {
    db.prepare(
      `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
       VALUES (?, 'player', ?, ?)`
    ).run(id, req.user.pseudo, message);

    db.prepare(
      `UPDATE tickets
       SET status = 'Ouvert',
           auto_close_at = NULL,
           closed_at = NULL,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(id);
  });

  replyTx();
  const updated = getTicketWithMessages(id);

  sendDiscordWebhook('tickets', {
    title: `Nouvelle réponse joueur — Ticket #${id}`,
    color: 0x0ea5e9,
    fields: [
      { name: 'Joueur', value: req.user.pseudo, inline: true },
      { name: 'Sujet', value: existing.subject, inline: true },
      { name: 'Message', value: message.slice(0, 700), inline: false },
    ],
  });

  res.json({ message: 'Réponse envoyée.', ticket: updated });
});

app.post('/api/tickets/:id/close', requireUser, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant de ticket invalide.' });
  }

  const existing = db.prepare('SELECT * FROM tickets WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (!existing) {
    return res.status(404).json({ error: 'Ticket introuvable.' });
  }

  let resolvedAdminId = existing.handled_by_admin_id || null;
  let resolvedAdminName = existing.handled_by_admin_name || '';
  if (!resolvedAdminId && !resolvedAdminName) {
    const lastStaffMsg = db
      .prepare(
        `SELECT admin_id, sender_name
         FROM ticket_messages
         WHERE ticket_id = ?
           AND sender_role = 'admin'
           AND sender_name NOT LIKE 'Système automatique%'
         ORDER BY id DESC
         LIMIT 1`
      )
      .get(id);
    if (lastStaffMsg) {
      resolvedAdminId = lastStaffMsg.admin_id || null;
      resolvedAdminName = String(lastStaffMsg.sender_name || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
    }
  }

  const tx = db.transaction(() => {
    if (existing.status !== 'Fermé') {
      db.prepare(
        `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
         VALUES (?, 'admin', 'Système automatique — Nocturna Roleplay', ?)`
      ).run(id, `${req.user.pseudo} a clôturé ce ticket.`);
    }
    db.prepare(
      `UPDATE tickets
       SET status = 'Fermé',
           handled_by_admin_id = COALESCE(handled_by_admin_id, ?),
           handled_by_admin_name = CASE WHEN handled_by_admin_name != '' THEN handled_by_admin_name ELSE ? END,
           closing_initiated_by = CASE WHEN closing_initiated_by != '' THEN closing_initiated_by ELSE ? END,
           auto_close_at = NULL,
           closed_at = COALESCE(closed_at, datetime('now')),
           rating_expires_at = COALESCE(rating_expires_at, strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+8 hours')),
           rating_dismissed = CASE WHEN status != 'Fermé' THEN 0 ELSE rating_dismissed END,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(resolvedAdminId, resolvedAdminName, req.user.pseudo, id);
  });
  tx();

  const updated = getTicketWithMessages(id);
  res.json({
    message: `Ticket #${id} clôturé.`,
    ticket: updated,
  });
});

app.post('/api/tickets/:id/rate', requireUser, (req, res) => {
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

  const existing = db.prepare('SELECT * FROM tickets WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (!existing) {
    return res.status(404).json({ error: 'Ticket introuvable.' });
  }

  const alreadyRated = db.prepare('SELECT id FROM ticket_ratings WHERE ticket_id = ?').get(id);
  if (alreadyRated) {
    return res.status(400).json({ error: 'Vous avez déjà évalué ce ticket.' });
  }
  if (existing.rating_dismissed) {
    return res.status(400).json({ error: 'Vous avez choisi de ne pas évaluer ce ticket.' });
  }
  if (existing.rating_expires_at) {
    const expiresMs = Date.parse(
      existing.rating_expires_at.replace(' ', 'T') + (existing.rating_expires_at.includes('T') ? '' : 'Z')
    );
    if (!Number.isNaN(expiresMs) && expiresMs <= Date.now()) {
      return res.status(400).json({ error: 'Le délai de 8 heures pour évaluer ce ticket est expiré.' });
    }
  }

  let staffAdminId = existing.handled_by_admin_id || null;
  let staffName = existing.handled_by_admin_name || '';

  if (!staffAdminId) {
    const lastStaffMsg = db
      .prepare(
        `SELECT admin_id, sender_name
         FROM ticket_messages
         WHERE ticket_id = ?
           AND sender_role = 'admin'
           AND sender_name NOT LIKE 'Système automatique%'
         ORDER BY id DESC
         LIMIT 1`
      )
      .get(id);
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
    const adminRow = db.prepare('SELECT name FROM admins WHERE id = ?').get(staffAdminId);
    staffName = adminRow?.name || 'Staff Nocturna';
  }

  const rateTx = db.transaction(() => {
    db.prepare(
      `INSERT INTO ticket_ratings (ticket_id, staff_admin_id, staff_name, user_id, player_pseudo, rating, comment)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, staffAdminId, staffName, req.user.id, req.user.pseudo, rating, comment);

    db.prepare(
      `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
       VALUES (?, 'admin', 'Système automatique — Nocturna Roleplay', ?)`
    ).run(
      id,
      `${req.user.pseudo} a attribué une note de ${rating}/5 au support (${staffName}).`
    );

    db.prepare(
      `UPDATE tickets
       SET status = 'Fermé',
           auto_close_at = NULL,
           closed_at = COALESCE(closed_at, datetime('now')),
           rating_expires_at = NULL,
           rating_dismissed = 0,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(id);
  });

  rateTx();

  sendDiscordWebhook('tickets', {
    title: `Évaluation ticket #${id} — ${rating}/5`,
    color: rating >= 4 ? 0x10b981 : rating >= 2 ? 0xd97706 : 0xf43f5e,
    fields: [
      { name: 'Staff évalué', value: staffName || 'Staff', inline: true },
      { name: 'Joueur', value: req.user.pseudo, inline: true },
      { name: 'Note', value: `${rating} / 5`, inline: true },
      ...(comment ? [{ name: 'Commentaire', value: comment, inline: false }] : []),
    ],
  });

  const updated = getTicketWithMessages(id);
  res.json({
    message: `Merci pour votre note (${rating}/5).`,
    ticket: updated,
  });
});

app.post('/api/tickets/:id/dismiss-rating', requireUser, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant de ticket invalide.' });
  }

  const existing = db.prepare('SELECT * FROM tickets WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (!existing) {
    return res.status(404).json({ error: 'Ticket introuvable.' });
  }

  const alreadyRated = db.prepare('SELECT id FROM ticket_ratings WHERE ticket_id = ?').get(id);
  if (alreadyRated) {
    return res.status(400).json({ error: 'Ce ticket a déjà été évalué.' });
  }

  db.prepare(
    `UPDATE tickets
     SET rating_dismissed = 1,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(id);

  const updated = getTicketWithMessages(id);
  res.json({
    message: 'Évaluation ignorée.',
    ticket: updated,
  });
});

// --- Admin Authentication & Protected Management Routes ---
app.post('/api/admin/login', authRateLimiter, handleAdminLogin);

app.get('/api/admin/me', requireAdmin, (req, res) => {
  res.json({ admin: req.admin });
});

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

function listAllApplicationsHandler(_req, res) {
  const rows = db
    .prepare(
      `SELECT ${APPLICATION_SELECT_BASE}, scores_json, total_score,
              appeal_message, COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply,
              created_at
       FROM applications
       ORDER BY datetime(created_at) DESC, id DESC`
    )
    .all();
  res.json({ applications: rows });
}

async function updateApplicationStatusHandler(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant de candidature invalide.' });
  }

  const existing = db.prepare('SELECT * FROM applications WHERE id = ?').get(id);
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

    // Strict score-based lock at 70/100 for Acceptée / Refusée decisions
    if (status === 'Acceptée') {
      if (nextTotalScore === null || nextTotalScore === undefined) {
        return res.status(400).json({
          error: 'Veuillez évaluer les 20 questions (score /100) avant de valider la décision.',
        });
      }
      if (nextTotalScore < SCORE_PASS_THRESHOLD) {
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
      if (nextTotalScore >= SCORE_PASS_THRESHOLD) {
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

  db.prepare(
    `UPDATE applications
     SET status = ?, refusal_reason = ?, scores_json = ?, total_score = ?
     WHERE id = ?`
  ).run(nextStatus, nextRefusalReason, nextScoresJson, nextTotalScore, id);

  const updated = db
    .prepare(
      `SELECT ${APPLICATION_SELECT_BASE}, scores_json, total_score,
              appeal_message, COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply,
              created_at
       FROM applications
       WHERE id = ?`
    )
    .get(id);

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

  recordAdminLog(
    req,
    'applications',
    `Candidature #${id} (${existing.pseudo}) : ${message}`,
    `Poste : ${existing.position}${nextTotalScore !== null && nextTotalScore !== undefined ? ` · Score : ${nextTotalScore}/100` : ''}`
  );

  res.json({ message, application: updated });
}

async function handleAcceptAppeal(req, res) {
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

  const existing = db.prepare('SELECT * FROM applications WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Candidature introuvable.' });
  }
  if (!existing.appeal_message || existing.appeal_status !== 'pending') {
    return res.status(400).json({ error: 'Aucune contestation en attente pour ce dossier.' });
  }

  db.prepare(
    `UPDATE applications
     SET appeal_status = 'accepted', appeal_reply = ?, status = 'En attente'
     WHERE id = ?`
  ).run(appealReply, id);

  const updated = db
    .prepare(
      `SELECT ${APPLICATION_SELECT_BASE}, scores_json, total_score,
              appeal_message, COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply,
              created_at
       FROM applications
       WHERE id = ?`
    )
    .get(id);

  recordAdminLog(
    req,
    'applications',
    `Contestation acceptée sur candidature #${id} (${existing.pseudo})`,
    `Poste : ${existing.position}`
  );

  res.json({
    message: 'Contestation acceptée et dossier repassé en attente.',
    application: updated,
  });
}

async function handleRejectAppeal(req, res) {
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

  const existing = db.prepare('SELECT * FROM applications WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Candidature introuvable.' });
  }
  if (!existing.appeal_message || existing.appeal_status !== 'pending') {
    return res.status(400).json({ error: 'Aucune contestation en attente pour ce dossier.' });
  }

  db.prepare(
    `UPDATE applications
     SET appeal_status = 'rejected', appeal_reply = ?, status = 'Refusée'
     WHERE id = ?`
  ).run(appealReply, id);

  const updated = db
    .prepare(
      `SELECT ${APPLICATION_SELECT_BASE}, scores_json, total_score,
              appeal_message, COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply,
              created_at
       FROM applications
       WHERE id = ?`
    )
    .get(id);

  recordAdminLog(
    req,
    'applications',
    `Contestation refusée sur candidature #${id} (${existing.pseudo})`,
    `Poste : ${existing.position}`
  );

  res.json({
    message: 'Contestation refusée et statut maintenu à Refusée.',
    application: updated,
  });
}

function deleteApplicationHandler(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant invalide.' });
  }
  const existing = db.prepare('SELECT id, pseudo, position FROM applications WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Candidature introuvable.' });
  }
  db.prepare('DELETE FROM applications WHERE id = ?').run(id);
  recordAdminLog(
    req,
    'applications',
    `Candidature #${id} (${existing.pseudo}) supprimée`,
    `Poste : ${existing.position}`
  );
  res.json({ message: 'Candidature supprimée.' });
}

function listAllTicketsAdminHandler(_req, res) {
  const rows = db
    .prepare(
      `SELECT t.*,
              tr.rating AS rating,
              COALESCE(tr.comment, '') AS rating_comment,
              tr.created_at AS rated_at,
              COALESCE(tr.staff_name, '') AS rated_staff_name,
              (SELECT COUNT(*) FROM ticket_messages tm WHERE tm.ticket_id = t.id) AS messages_count,
              (SELECT tm.sender_role FROM ticket_messages tm WHERE tm.ticket_id = t.id ORDER BY datetime(tm.created_at) DESC, tm.id DESC LIMIT 1) AS last_sender_role
       FROM tickets t
       LEFT JOIN ticket_ratings tr ON tr.ticket_id = t.id
       ORDER BY CASE WHEN t.status = 'Fermé' THEN 1 ELSE 0 END ASC, datetime(t.updated_at) DESC, t.id DESC`
    )
    .all();
  res.json({
    tickets: rows.map((row) => ({
      ...row,
      rating: row.rating === null || row.rating === undefined ? null : Number(row.rating),
      rating_dismissed: Boolean(row.rating_dismissed),
    })),
  });
}

function getTicketAdminHandler(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant de ticket invalide.' });
  }
  const ticket = getTicketWithMessages(id);
  if (!ticket) {
    return res.status(404).json({ error: 'Ticket introuvable.' });
  }
  res.json({ ticket });
}

function replyTicketAdminHandler(req, res) {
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

  const existing = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Ticket introuvable.' });
  }

  const nextStatus = closeAfter ? 'Fermé' : 'En cours';
  const senderLabel = `${req.admin.name} (${req.admin.role_name})`;
  const replyTx = db.transaction(() => {
    db.prepare(
      `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, admin_id, message)
       VALUES (?, 'admin', ?, ?, ?)`
    ).run(id, senderLabel, req.admin.id, message);

    if (nextStatus === 'Fermé') {
      db.prepare(
        `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
         VALUES (?, 'admin', 'Système automatique — Nocturna Roleplay', ?)`
      ).run(id, `${req.admin.name} a clôturé ce ticket.`);
      db.prepare(
        `UPDATE tickets
         SET status = 'Fermé',
             handled_by_admin_id = ?,
             handled_by_admin_name = ?,
             closing_initiated_by = ?,
             auto_close_at = NULL,
             closed_at = datetime('now'),
             rating_expires_at = COALESCE(rating_expires_at, strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+8 hours')),
             rating_dismissed = CASE WHEN status != 'Fermé' THEN 0 ELSE rating_dismissed END,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(req.admin.id, req.admin.name, req.admin.name, id);
    } else {
      db.prepare(
        `UPDATE tickets
         SET status = 'En cours',
             handled_by_admin_id = ?,
             handled_by_admin_name = ?,
             auto_close_at = NULL,
             closed_at = NULL,
             rating_expires_at = NULL,
             rating_dismissed = 0,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(req.admin.id, req.admin.name, id);
    }
  });

  replyTx();
  recordAdminLog(
    req,
    'tickets',
    closeAfter
      ? `Réponse envoyée et ticket #${id} clôturé (${existing.pseudo})`
      : `Réponse envoyée sur le ticket #${id} (${existing.pseudo})`,
    `Sujet : ${existing.subject}`
  );
  const updated = getTicketWithMessages(id);
  res.json({
    message: closeAfter
      ? 'Réponse envoyée et ticket clôturé.'
      : 'Réponse envoyée sur le ticket.',
    ticket: updated,
  });
}

function updateTicketStatusAdminHandler(req, res) {
  const id = Number(req.params.id);
  const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
  const allowedStatuses = ['Ouvert', 'En cours', 'Répondu', 'Fermé'];

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant de ticket invalide.' });
  }
  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ error: 'Statut de ticket non autorisé.' });
  }

  const existing = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id);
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

  const tx = db.transaction(() => {
    if (status === 'Fermé') {
      if (existing.status !== 'Fermé') {
        db.prepare(
          `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
           VALUES (?, 'admin', 'Système automatique — Nocturna Roleplay', ?)`
        ).run(id, `${req.admin.name} a clôturé ce ticket.`);
      }
      db.prepare(
        `UPDATE tickets
         SET status = 'Fermé',
             handled_by_admin_id = COALESCE(handled_by_admin_id, ?),
             handled_by_admin_name = CASE WHEN handled_by_admin_name != '' THEN handled_by_admin_name ELSE ? END,
             closing_initiated_by = CASE WHEN closing_initiated_by != '' THEN closing_initiated_by ELSE ? END,
             auto_close_at = NULL,
             closed_at = COALESCE(closed_at, datetime('now')),
             rating_expires_at = COALESCE(rating_expires_at, strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+8 hours')),
             rating_dismissed = CASE WHEN status != 'Fermé' THEN 0 ELSE rating_dismissed END,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(req.admin.id, req.admin.name, req.admin.name, id);
    } else {
      db.prepare(
        `UPDATE tickets
         SET status = ?,
             handled_by_admin_id = CASE WHEN ? IN ('En cours', 'Répondu') THEN COALESCE(handled_by_admin_id, ?) ELSE handled_by_admin_id END,
             handled_by_admin_name = CASE WHEN ? IN ('En cours', 'Répondu') AND handled_by_admin_name = '' THEN ? ELSE handled_by_admin_name END,
             auto_close_at = NULL,
             closed_at = NULL,
             rating_expires_at = NULL,
             rating_dismissed = 0,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(status, status, req.admin.id, status, req.admin.name, id);
    }
  });
  tx();

  recordAdminLog(
    req,
    'tickets',
    `Statut du ticket #${id} (${existing.pseudo}) passé à « ${status} »`,
    `Sujet : ${existing.subject}`
  );
  const updated = getTicketWithMessages(id);
  res.json({
    message: `Statut du ticket mis à jour (« ${status} »).`,
    ticket: updated,
  });
}

function deleteTicketAdminHandler(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant invalide.' });
  }
  const existing = db.prepare('SELECT id, pseudo, subject FROM tickets WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Ticket introuvable.' });
  }
  db.prepare('DELETE FROM tickets WHERE id = ?').run(id);
  recordAdminLog(
    req,
    'tickets',
    `Ticket #${id} (${existing.pseudo}) supprimé`,
    `Sujet : ${existing.subject}`
  );
  res.json({ message: `Ticket #${id} supprimé.` });
}

// Protected Admin routes (strictly enforced by role permissions)
app.get('/api/applications', requireAdmin, requirePermission('apps_view'), listAllApplicationsHandler);
app.patch('/api/applications/:id', requireAdmin, requirePermission('apps_review'), updateApplicationStatusHandler);
app.post('/api/applications/:id/accept-appeal', requireAdmin, requirePermission('apps_review'), handleAcceptAppeal);
app.post('/api/applications/:id/reject-appeal', requireAdmin, requirePermission('apps_review'), handleRejectAppeal);
app.delete('/api/applications/:id', requireAdmin, requirePermission('apps_delete'), deleteApplicationHandler);

app.get('/api/admin/applications', requireAdmin, requirePermission('apps_view'), listAllApplicationsHandler);
app.patch('/api/admin/applications/:id', requireAdmin, requirePermission('apps_review'), updateApplicationStatusHandler);
app.post('/api/admin/applications/:id/accept-appeal', requireAdmin, requirePermission('apps_review'), handleAcceptAppeal);
app.post('/api/admin/applications/:id/reject-appeal', requireAdmin, requirePermission('apps_review'), handleRejectAppeal);
app.delete('/api/admin/applications/:id', requireAdmin, requirePermission('apps_delete'), deleteApplicationHandler);

app.get('/api/admin/tickets', requireAdmin, requirePermission('tickets_view'), listAllTicketsAdminHandler);
app.get('/api/admin/tickets/:id', requireAdmin, requirePermission('tickets_view'), getTicketAdminHandler);
app.post('/api/admin/tickets/:id/reply', requireAdmin, requirePermission('tickets_reply'), replyTicketAdminHandler);
app.patch('/api/admin/tickets/:id/status', requireAdmin, requireAnyPermission('tickets_reply', 'tickets_close'), updateTicketStatusAdminHandler);
app.delete('/api/admin/tickets/:id', requireAdmin, requirePermission('tickets_delete'), deleteTicketAdminHandler);

function listTicketMacros() {
  return db
    .prepare(
      `SELECT id, title, category, content, created_by_name, sort_order, created_at, updated_at
       FROM ticket_macros
       ORDER BY sort_order ASC, id ASC`
    )
    .all();
}

app.get(
  '/api/admin/ticket-macros',
  requireAdmin,
  requireAnyPermission('tickets_view', 'tickets_reply'),
  (_req, res) => {
    res.json({ macros: listTicketMacros() });
  }
);

app.post(
  '/api/admin/ticket-macros',
  requireAdmin,
  requirePermission('tickets_reply'),
  (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const category = typeof req.body?.category === 'string' && req.body.category.trim()
      ? req.body.category.trim().slice(0, 40)
      : 'Général';
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';

    if (title.length < 2 || title.length > 80) {
      return res.status(400).json({ error: 'Le titre du modèle doit contenir entre 2 et 80 caractères.' });
    }
    if (content.length < 5 || content.length > 4000) {
      return res.status(400).json({ error: 'Le contenu du modèle doit contenir entre 5 et 4000 caractères.' });
    }

    const nextOrder = Number(
      db.prepare('SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM ticket_macros').get()
        ?.next_order || 1
    );
    const actor = getAdminActor(req);

    db.prepare(
      `INSERT INTO ticket_macros (title, category, content, created_by_name, sort_order)
       VALUES (?, ?, ?, ?, ?)`
    ).run(title, category, content, actor.name, nextOrder);

    recordAdminLog(req, 'tickets', `Modèle rapide créé : « ${title} »`, `Catégorie : ${category}`);
    res.status(201).json({
      message: `Modèle rapide « ${title} » ajouté.`,
      macros: listTicketMacros(),
    });
  }
);

app.patch(
  '/api/admin/ticket-macros/:id',
  requireAdmin,
  requirePermission('tickets_reply'),
  (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant de modèle invalide.' });
    }
    const existing = db.prepare('SELECT * FROM ticket_macros WHERE id = ?').get(id);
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

    db.prepare(
      `UPDATE ticket_macros
       SET title = ?, category = ?, content = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(title, category, content, id);

    recordAdminLog(req, 'tickets', `Modèle rapide modifié : « ${title} »`);
    res.json({
      message: `Modèle « ${title} » mis à jour.`,
      macros: listTicketMacros(),
    });
  }
);

app.delete(
  '/api/admin/ticket-macros/:id',
  requireAdmin,
  requirePermission('tickets_reply'),
  (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant de modèle invalide.' });
    }
    const existing = db.prepare('SELECT * FROM ticket_macros WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Modèle rapide introuvable.' });
    }
    db.prepare('DELETE FROM ticket_macros WHERE id = ?').run(id);
    recordAdminLog(req, 'tickets', `Modèle rapide supprimé : « ${existing.title} »`);
    res.json({
      message: `Modèle « ${existing.title} » supprimé.`,
      macros: listTicketMacros(),
    });
  }
);

// Admin Recruitment Offers Management
app.get('/api/admin/offers', requireAdmin, requirePermission('offers_manage'), (_req, res) => {
  res.json({ offers: getAllRecruitmentOffers() });
});

app.post('/api/admin/offers/toggle-all', requireAdmin, requirePermission('offers_manage'), (req, res) => {
  const isOpen = req.body?.is_open ? 1 : 0;
  db.prepare('UPDATE recruitment_offers SET is_open = ?').run(isOpen);
  recordAdminLog(
    req,
    'offers',
    isOpen ? 'Toutes les candidatures ouvertes' : 'Toutes les candidatures fermées'
  );
  res.json({
    message: isOpen
      ? 'Toutes les candidatures ont été ouvertes.'
      : 'Toutes les candidatures ont été fermées.',
    offers: getAllRecruitmentOffers(),
  });
});

app.post('/api/admin/offers', requireAdmin, requirePermission('offers_manage'), (req, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const department = typeof req.body?.department === 'string' ? req.body.department.trim() : '';
  const commitment = typeof req.body?.commitment === 'string' ? req.body.commitment.trim() : '';
  const slots = typeof req.body?.slots === 'string' ? req.body.slots.trim() : '';
  const summary =
    typeof req.body?.summary === 'string' && req.body.summary.trim()
      ? req.body.summary.trim()
      : `Poste de ${title} au sein de l'équipe Nocturna Roleplay.`;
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

  const baseSlug = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'poste';
  let candidateId = baseSlug;
  let suffix = 2;
  while (db.prepare('SELECT id FROM recruitment_offers WHERE id = ?').get(candidateId)) {
    candidateId = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM recruitment_offers').get();
  db.prepare(
    `INSERT INTO recruitment_offers (id, title, department, commitment, slots, summary, requirements_json, is_open, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, '[]', ?, ?)`
  ).run(candidateId, title, department, commitment, slots, summary, isOpen, Number(maxSort?.max_sort || 0) + 1);

  recordAdminLog(req, 'offers', `Poste « ${title} » créé`, `Pôle : ${department}`);

  res.status(201).json({
    message: `Poste « ${title} » ajouté.`,
    offers: getAllRecruitmentOffers(),
  });
});

app.patch('/api/admin/offers/:id', requireAdmin, requirePermission('offers_manage'), (req, res) => {
  const id = String(req.params.id || '').trim();
  const existing = db.prepare('SELECT * FROM recruitment_offers WHERE id = ?').get(id);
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

  db.prepare(
    `UPDATE recruitment_offers
     SET title = ?, department = ?, commitment = ?, slots = ?, is_open = ?
     WHERE id = ?`
  ).run(title, department, commitment, slots, isOpen, id);

  recordAdminLog(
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
    offers: getAllRecruitmentOffers(),
  });
});

app.delete('/api/admin/offers/:id', requireAdmin, requirePermission('offers_manage'), (req, res) => {
  const id = String(req.params.id || '').trim();
  const existing = db.prepare('SELECT id, title, department FROM recruitment_offers WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Poste introuvable.' });
  }
  db.prepare('DELETE FROM recruitment_offers WHERE id = ?').run(id);
  recordAdminLog(req, 'offers', `Poste « ${existing.title} » supprimé`, `Pôle : ${existing.department}`);
  res.json({
    message: 'Poste supprimé.',
    offers: getAllRecruitmentOffers(),
  });
});

// --- Founder RBAC: Roles, Permissions & Staff Accounts Management ---
const ALLOWED_ROLE_COLORS = ['amber', 'sky', 'emerald', 'rose', 'zinc'];

function listRolesAndStaff() {
  const userCountRows = db
    .prepare(
      `SELECT COALESCE(NULLIF(TRIM(role_id), ''), 'membre') AS role_id, COUNT(*) AS count
       FROM users
       GROUP BY COALESCE(NULLIF(TRIM(role_id), ''), 'membre')`
    )
    .all();
  const userCountMap = new Map(userCountRows.map((r) => [r.role_id, Number(r.count || 0)]));

  const roleRows = db
    .prepare('SELECT * FROM staff_roles ORDER BY sort_order ASC, name ASC')
    .all();
  const roles = roleRows.map((row) => ({
    ...formatRoleRow(row),
    users_count: userCountMap.get(row.id) || 0,
  }));

  const staffRows = db
    .prepare(
      `SELECT a.id, a.name, a.email, a.specialty, COALESCE(a.show_on_team, 1) AS show_on_team,
              a.role_id, a.created_at,
              r.name AS role_name, r.color AS role_color, r.name_html AS role_name_html,
              r.is_founder AS is_founder
       FROM admins a
       LEFT JOIN staff_roles r ON r.id = a.role_id
       ORDER BY COALESCE(r.sort_order, 99) ASC, a.id ASC`
    )
    .all();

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

app.get('/api/admin/roles', requireAdmin, requirePermission('roles_manage'), (_req, res) => {
  res.json(listRolesAndStaff());
});

app.post('/api/admin/roles', requireAdmin, requirePermission('roles_manage'), (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const colorRaw = typeof req.body?.color === 'string' ? req.body.color.trim().toLowerCase() : 'amber';
  const color = ALLOWED_ROLE_COLORS.includes(colorRaw) ? colorRaw : 'amber';
  const htmlCheck = sanitizeRoleNameHtml(req.body?.name_html);
  const permissions = normalizePermissions(req.body?.permissions, false);

  if (name.length < 2 || name.length > 40) {
    return res.status(400).json({ error: 'Le nom du rôle doit contenir entre 2 et 40 caractères.' });
  }
  if (!htmlCheck.ok) {
    return res.status(400).json({ error: htmlCheck.error });
  }

  const duplicate = db
    .prepare('SELECT id FROM staff_roles WHERE LOWER(name) = LOWER(?)')
    .get(name);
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
  while (db.prepare('SELECT id FROM staff_roles WHERE id = ?').get(roleId)) {
    roleId = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM staff_roles').get();
  db.prepare(
    `INSERT INTO staff_roles (id, name, color, name_html, permissions_json, is_founder, is_system, sort_order)
     VALUES (?, ?, ?, ?, ?, 0, 0, ?)`
  ).run(roleId, name, color, htmlCheck.value, JSON.stringify(permissions), Number(maxSort?.max_sort || 0) + 1);

  recordAdminLog(req, 'roles', `Groupe « ${name} » créé`);

  res.status(201).json({
    message: `Rôle « ${name} » créé avec ses permissions.`,
    ...listRolesAndStaff(),
  });
});

app.patch('/api/admin/roles/:id', requireAdmin, requirePermission('roles_manage'), (req, res) => {
  const id = String(req.params.id || '').trim();
  const existing = db.prepare('SELECT * FROM staff_roles WHERE id = ?').get(id);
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

  const duplicate = db
    .prepare('SELECT id FROM staff_roles WHERE LOWER(name) = LOWER(?) AND id != ?')
    .get(nextName, id);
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

  const colorRaw = typeof req.body?.color === 'string' ? req.body.color.trim().toLowerCase() : existing.color;
  const nextColor = ALLOWED_ROLE_COLORS.includes(colorRaw) ? colorRaw : existing.color;
  const isFounder = Boolean(existing.is_founder);
  const isMemberGroup = existing.id === 'membre';
  const nextPermissions = isMemberGroup
    ? buildAllPermissions(false)
    : req.body?.permissions !== undefined
      ? normalizePermissions(req.body.permissions, isFounder)
      : normalizePermissions(existing.permissions_json, isFounder);

  db.prepare(
    `UPDATE staff_roles
     SET name = ?, color = ?, name_html = ?, permissions_json = ?
     WHERE id = ?`
  ).run(nextName, nextColor, nextNameHtml, JSON.stringify(nextPermissions), id);

  recordAdminLog(req, 'roles', `Groupe « ${nextName} » modifié`);

  res.json({
    message: `Rôle « ${nextName} » mis à jour.`,
    ...listRolesAndStaff(),
  });
});

app.delete('/api/admin/roles/:id', requireAdmin, requirePermission('roles_manage'), (req, res) => {
  const id = String(req.params.id || '').trim();
  const existing = db.prepare('SELECT * FROM staff_roles WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Rôle introuvable.' });
  }
  if (existing.is_founder || existing.is_system) {
    return res.status(400).json({
      error: `Le rôle système « ${existing.name} » ne peut pas être supprimé.`,
    });
  }
  const assignedCount = db
    .prepare('SELECT COUNT(*) AS count FROM admins WHERE role_id = ?')
    .get(id);
  if (assignedCount && assignedCount.count > 0) {
    return res.status(400).json({
      error: 'Réassignez les membres staff utilisant ce rôle avant de le supprimer.',
    });
  }
  const assignedPlayersCount = db
    .prepare('SELECT COUNT(*) AS count FROM users WHERE role_id = ?')
    .get(id);
  if (assignedPlayersCount && assignedPlayersCount.count > 0) {
    return res.status(400).json({
      error: 'Réassignez les joueurs utilisant ce groupe avant de le supprimer.',
    });
  }

  db.prepare('DELETE FROM staff_roles WHERE id = ?').run(id);
  recordAdminLog(req, 'roles', `Groupe « ${existing.name} » supprimé`);
  res.json({
    message: `Rôle « ${existing.name} » supprimé.`,
    ...listRolesAndStaff(),
  });
});

app.post('/api/admin/staff', requireAdmin, requirePermission('roles_manage'), (req, res) => {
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

  const roleRow = db.prepare('SELECT id, name FROM staff_roles WHERE id = ?').get(roleId);
  if (!roleRow) {
    return res.status(400).json({ error: 'Veuillez sélectionner un rôle valide.' });
  }

  const existingEmail = db.prepare('SELECT id FROM admins WHERE LOWER(email) = ?').get(email);
  if (existingEmail) {
    return res.status(400).json({ error: 'Un compte staff utilise déjà cet e-mail.' });
  }

  db.prepare(
    'INSERT INTO admins (email, password_hash, name, role_id, specialty, show_on_team) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(email, hashPassword(password), name, roleRow.id, specialty, showOnTeam);

  recordAdminLog(req, 'staff', `Compte staff « ${name} » créé`, `Groupe : ${roleRow.name}`);

  res.status(201).json({
    message: `Compte staff « ${name} » créé dans le groupe ${roleRow.name}.`,
    ...listRolesAndStaff(),
  });
});

app.patch('/api/admin/staff/:id', requireAdmin, requirePermission('roles_manage'), (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant staff invalide.' });
  }

  const existing = db.prepare('SELECT * FROM admins WHERE id = ?').get(id);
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
  const duplicateEmail = db
    .prepare('SELECT id FROM admins WHERE LOWER(email) = ? AND id != ?')
    .get(nextEmail, id);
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
  const targetRole = db.prepare('SELECT * FROM staff_roles WHERE id = ?').get(nextRoleId);
  if (!targetRole) {
    return res.status(400).json({ error: 'Rôle cible introuvable.' });
  }

  const currentRole = db.prepare('SELECT * FROM staff_roles WHERE id = ?').get(existing.role_id);
  if (currentRole?.is_founder && !targetRole.is_founder) {
    if (req.admin.id === existing.id) {
      return res.status(400).json({ error: 'Vous ne pouvez pas retirer votre propre rôle Fondateur.' });
    }
    const founderCount = db
      .prepare(
        `SELECT COUNT(*) AS count
         FROM admins a
         JOIN staff_roles r ON r.id = a.role_id
         WHERE r.is_founder = 1`
      )
      .get();
    if (!founderCount || founderCount.count <= 1) {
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
    db.prepare(
      'UPDATE admins SET name = ?, email = ?, role_id = ?, specialty = ?, show_on_team = ?, password_hash = ? WHERE id = ?'
    ).run(nextName, nextEmail, targetRole.id, nextSpecialty, nextShowOnTeam, hashPassword(newPassword), id);
  } else {
    db.prepare(
      'UPDATE admins SET name = ?, email = ?, role_id = ?, specialty = ?, show_on_team = ? WHERE id = ?'
    ).run(nextName, nextEmail, targetRole.id, nextSpecialty, nextShowOnTeam, id);
  }

  recordAdminLog(
    req,
    'staff',
    `Compte staff « ${nextName} » modifié`,
    `Groupe : ${targetRole.name}${newPassword ? ' · Mot de passe modifié' : ''}`
  );

  res.json({
    message: `Membre « ${nextName} » mis à jour (${targetRole.name}).`,
    ...listRolesAndStaff(),
  });
});

app.delete('/api/admin/staff/:id', requireAdmin, requirePermission('roles_manage'), (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant staff invalide.' });
  }
  if (req.admin.id === id) {
    return res.status(400).json({ error: 'Vous ne pouvez pas supprimer votre propre compte connecté.' });
  }

  const existing = db.prepare('SELECT * FROM admins WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Compte staff introuvable.' });
  }

  const role = db.prepare('SELECT is_founder FROM staff_roles WHERE id = ?').get(existing.role_id);
  if (role?.is_founder) {
    const founderCount = db
      .prepare(
        `SELECT COUNT(*) AS count
         FROM admins a
         JOIN staff_roles r ON r.id = a.role_id
         WHERE r.is_founder = 1`
      )
      .get();
    if (!founderCount || founderCount.count <= 1) {
      return res.status(400).json({ error: 'Impossible de supprimer le dernier Fondateur.' });
    }
  }

  db.prepare("DELETE FROM sessions WHERE user_id = ? AND role = 'admin'").run(id);
  db.prepare('DELETE FROM admins WHERE id = ?').run(id);

  recordAdminLog(req, 'staff', `Compte staff « ${existing.name || existing.email} » supprimé`);

  res.json({
    message: `Compte staff « ${existing.name || existing.email} » supprimé.`,
    ...listRolesAndStaff(),
  });
});

// --- Dedicated Admin Team Page Manager (Add, Edit, Delete Public Team Cards) ---
function listAdminTeamPayload() {
  const roles = db
    .prepare('SELECT id, name, color, is_founder, is_system, sort_order, permissions_json FROM staff_roles ORDER BY sort_order ASC, name ASC')
    .all()
    .map(formatRoleRow);
  return {
    members: listPublicTeamMembers(),
    roles,
  };
}

app.get(
  '/api/admin/team',
  requireAdmin,
  requireAnyPermission('team_manage', 'team_add', 'team_edit', 'team_delete'),
  (_req, res) => {
    res.json(listAdminTeamPayload());
  }
);

app.post(
  '/api/admin/team',
  requireAdmin,
  requireAnyPermission('team_manage', 'team_add'),
  (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const roleId = typeof req.body?.role_id === 'string' ? req.body.role_id.trim() : '';
    const specialty =
      typeof req.body?.specialty === 'string' ? req.body.specialty.trim().slice(0, 120) : '';
    const avatarCheck = sanitizeAvatarUrl(req.body?.avatar_url);

    if (name.length < 2 || name.length > 50) {
      return res.status(400).json({ error: 'Le nom doit contenir entre 2 et 50 caractères.' });
    }
    const roleRow = db.prepare('SELECT id, name FROM staff_roles WHERE id = ?').get(roleId);
    if (!roleRow) {
      return res.status(400).json({ error: 'Veuillez sélectionner un rôle valide.' });
    }
    if (!avatarCheck.ok) {
      return res.status(400).json({ error: avatarCheck.error });
    }

    const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM team_members').get();
    db.prepare(
      `INSERT INTO team_members (name, role_id, specialty, avatar_url, sort_order)
       VALUES (?, ?, ?, ?, ?)`
    ).run(name, roleRow.id, specialty, avatarCheck.value, Number(maxSort?.max_sort || 0) + 1);

    recordAdminLog(req, 'team', `Membre « ${name} » ajouté à la page Équipe`, `Groupe : ${roleRow.name}`);

    res.status(201).json({
      message: `Membre « ${name} » ajouté à la page Équipe.`,
      ...listAdminTeamPayload(),
    });
  }
);

app.patch(
  '/api/admin/team/:id',
  requireAdmin,
  requireAnyPermission('team_manage', 'team_edit'),
  (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant membre invalide.' });
    }
    const existing = db.prepare('SELECT * FROM team_members WHERE id = ?').get(id);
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
    const roleRow = db.prepare('SELECT id, name FROM staff_roles WHERE id = ?').get(nextRoleId);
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

    db.prepare(
      `UPDATE team_members
       SET name = ?, role_id = ?, specialty = ?, avatar_url = ?
       WHERE id = ?`
    ).run(nextName, roleRow.id, nextSpecialty, nextAvatarUrl, id);

    recordAdminLog(req, 'team', `Fiche équipe « ${nextName} » modifiée`, `Groupe : ${roleRow.name}`);

    res.json({
      message: `Membre « ${nextName} » mis à jour.`,
      ...listAdminTeamPayload(),
    });
  }
);

app.delete(
  '/api/admin/team/:id',
  requireAdmin,
  requireAnyPermission('team_manage', 'team_delete'),
  (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant membre invalide.' });
    }
    const existing = db.prepare('SELECT id, name FROM team_members WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Membre introuvable.' });
    }
    db.prepare('DELETE FROM team_members WHERE id = ?').run(id);
    recordAdminLog(req, 'team', `Membre « ${existing.name} » retiré de la page Équipe`);
    res.json({
      message: 'Membre retiré de la page Équipe.',
      ...listAdminTeamPayload(),
    });
  }
);

// --- Dynamic Règlement (Public Read + Admin CRUD with Last Modified Tracking) ---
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

function getAdminActor(req) {
  const id = Number.isInteger(Number(req.admin?.id)) ? Number(req.admin.id) : null;
  const name = String(req.admin?.name || req.admin?.email || 'Staff').trim().slice(0, 80);
  return { id, name };
}

function touchRulesMeta(actor) {
  db.prepare(
    `INSERT INTO rules_meta (id, updated_at, updated_by_id, updated_by_name)
     VALUES (1, datetime('now'), ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       updated_at = excluded.updated_at,
       updated_by_id = excluded.updated_by_id,
       updated_by_name = excluded.updated_by_name`
  ).run(actor.id, actor.name);
}

function listRulesPayload() {
  const sectionRows = db
    .prepare(
      `SELECT
         s.id,
         s.title,
         s.subtitle,
         s.sort_order,
         s.updated_at,
         COALESCE(a.name, s.updated_by_name) AS updated_by_name,
         COALESCE(r.name, '') AS updated_by_role_name,
         COALESCE(r.name_html, '') AS updated_by_role_html
       FROM rule_sections s
       LEFT JOIN admins a ON a.id = s.updated_by_id
       LEFT JOIN staff_roles r ON r.id = a.role_id
       ORDER BY s.sort_order ASC, s.rowid ASC`
    )
    .all();

  const ruleRows = db
    .prepare(
      `SELECT
         i.id,
         i.section_id,
         i.title,
         i.short_desc,
         i.details,
         i.sanction,
         i.sort_order,
         i.updated_at,
         COALESCE(a.name, i.updated_by_name) AS updated_by_name,
         COALESCE(r.name, '') AS updated_by_role_name,
         COALESCE(r.name_html, '') AS updated_by_role_html
       FROM rule_items i
       LEFT JOIN admins a ON a.id = i.updated_by_id
       LEFT JOIN staff_roles r ON r.id = a.role_id
       ORDER BY i.sort_order ASC, i.rowid ASC`
    )
    .all();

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

  const metaRow = db
    .prepare(
      `SELECT
         m.updated_at,
         COALESCE(a.name, m.updated_by_name) AS updated_by_name,
         COALESCE(r.name, '') AS updated_by_role_name,
         COALESCE(r.name_html, '') AS updated_by_role_html
       FROM rules_meta m
       LEFT JOIN admins a ON a.id = m.updated_by_id
       LEFT JOIN staff_roles r ON r.id = a.role_id
       WHERE m.id = 1`
    )
    .get();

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

app.get('/api/rules', (_req, res) => {
  res.json(listRulesPayload());
});

app.get('/api/admin/rules', requireAdmin, requirePermission('rules_manage'), (_req, res) => {
  res.json(listRulesPayload());
});

app.post('/api/admin/rules/sections', requireAdmin, requirePermission('rules_manage'), (req, res) => {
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

  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM rule_sections').get();
  const nextOrder = Number(maxOrder?.m || 0) + 1;
  const id = slugifyRuleId(title, 'section');
  const actor = getAdminActor(req);

  db.prepare(
    `INSERT INTO rule_sections (id, title, subtitle, sort_order, updated_at, updated_by_id, updated_by_name)
     VALUES (?, ?, ?, ?, datetime('now'), ?, ?)`
  ).run(id, title, subtitle, nextOrder, actor.id, actor.name);
  touchRulesMeta(actor);
  recordAdminLog(req, 'rules', `Section « ${title} » créée`);

  res.status(201).json({
    message: `Section « ${title} » créée.`,
    created_id: id,
    ...listRulesPayload(),
  });
});

app.patch(
  '/api/admin/rules/sections/:id',
  requireAdmin,
  requirePermission('rules_manage'),
  (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db.prepare('SELECT * FROM rule_sections WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Section introuvable.' });
    }

    const actor = getAdminActor(req);
    const move = req.body?.move;
    if (move === 'up' || move === 'down') {
      const all = db
        .prepare('SELECT id FROM rule_sections ORDER BY sort_order ASC, rowid ASC')
        .all();
      const idx = all.findIndex((s) => s.id === id);
      const swapIdx = move === 'up' ? idx - 1 : idx + 1;
      if (idx !== -1 && swapIdx >= 0 && swapIdx < all.length) {
        const reordered = all.map((s) => s.id);
        [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
        const updateOrder = db.prepare('UPDATE rule_sections SET sort_order = ? WHERE id = ?');
        const tx = db.transaction(() => {
          reordered.forEach((secId, i) => updateOrder.run(i + 1, secId));
          touchRulesMeta(actor);
        });
        tx();
      }
      return res.json({
        message: 'Ordre des sections mis à jour.',
        ...listRulesPayload(),
      });
    }

    const nextTitle =
      typeof req.body?.title === 'string' ? req.body.title.trim() : existing.title;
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

    db.prepare(
      `UPDATE rule_sections
       SET title = ?, subtitle = ?, updated_at = datetime('now'), updated_by_id = ?, updated_by_name = ?
       WHERE id = ?`
    ).run(nextTitle, nextSubtitle, actor.id, actor.name, id);
    touchRulesMeta(actor);
    recordAdminLog(req, 'rules', `Section « ${nextTitle} » modifiée`);

    res.json({
      message: `Section « ${nextTitle} » mise à jour.`,
      ...listRulesPayload(),
    });
  }
);

app.delete(
  '/api/admin/rules/sections/:id',
  requireAdmin,
  requirePermission('rules_manage'),
  (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db.prepare('SELECT id, title FROM rule_sections WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Section introuvable.' });
    }
    const actor = getAdminActor(req);
    const tx = db.transaction(() => {
      db.prepare('DELETE FROM rule_items WHERE section_id = ?').run(id);
      db.prepare('DELETE FROM rule_sections WHERE id = ?').run(id);
      const remaining = db
        .prepare('SELECT id FROM rule_sections ORDER BY sort_order ASC, rowid ASC')
        .all();
      const updateOrder = db.prepare('UPDATE rule_sections SET sort_order = ? WHERE id = ?');
      remaining.forEach((sec, i) => updateOrder.run(i + 1, sec.id));
      touchRulesMeta(actor);
    });
    tx();
    recordAdminLog(req, 'rules', `Section « ${existing.title} » supprimée`);

    res.json({
      message: `Section « ${existing.title} » supprimée.`,
      ...listRulesPayload(),
    });
  }
);

app.post('/api/admin/rules/items', requireAdmin, requirePermission('rules_manage'), (req, res) => {
  const sectionId = typeof req.body?.section_id === 'string' ? req.body.section_id.trim() : '';
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const shortDesc = typeof req.body?.shortDesc === 'string' ? req.body.shortDesc.trim() : '';
  const details = typeof req.body?.details === 'string' ? req.body.details.trim() : '';
  const sanction = typeof req.body?.sanction === 'string' ? req.body.sanction.trim() : '';

  const section = db.prepare('SELECT id FROM rule_sections WHERE id = ?').get(sectionId);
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
    return res
      .status(400)
      .json({ error: 'La sanction ne doit pas dépasser 500 caractères.' });
  }

  const maxOrder = db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM rule_items WHERE section_id = ?')
    .get(sectionId);
  const nextOrder = Number(maxOrder?.m || 0) + 1;
  const id = slugifyRuleId(title, 'regle');
  const actor = getAdminActor(req);

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO rule_items (id, section_id, title, short_desc, details, sanction, sort_order, updated_at, updated_by_id, updated_by_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), ?, ?)`
    ).run(id, sectionId, title, shortDesc, details, sanction, nextOrder, actor.id, actor.name);
    db.prepare(
      `UPDATE rule_sections
       SET updated_at = datetime('now'), updated_by_id = ?, updated_by_name = ?
       WHERE id = ?`
    ).run(actor.id, actor.name, sectionId);
    touchRulesMeta(actor);
  });
  tx();
  recordAdminLog(req, 'rules', `Règle « ${title} » ajoutée`);

  res.status(201).json({
    message: `Règle « ${title} » ajoutée.`,
    created_id: id,
    ...listRulesPayload(),
  });
});

app.patch(
  '/api/admin/rules/items/:id',
  requireAdmin,
  requirePermission('rules_manage'),
  (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db.prepare('SELECT * FROM rule_items WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Règle introuvable.' });
    }

    const actor = getAdminActor(req);
    const move = req.body?.move;
    if (move === 'up' || move === 'down') {
      const siblings = db
        .prepare('SELECT id FROM rule_items WHERE section_id = ? ORDER BY sort_order ASC, rowid ASC')
        .all(existing.section_id);
      const idx = siblings.findIndex((r) => r.id === id);
      const swapIdx = move === 'up' ? idx - 1 : idx + 1;
      if (idx !== -1 && swapIdx >= 0 && swapIdx < siblings.length) {
        const reordered = siblings.map((r) => r.id);
        [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
        const updateOrder = db.prepare('UPDATE rule_items SET sort_order = ? WHERE id = ?');
        const tx = db.transaction(() => {
          reordered.forEach((ruleId, i) => updateOrder.run(i + 1, ruleId));
          touchRulesMeta(actor);
        });
        tx();
      }
      return res.json({
        message: 'Ordre des règles mis à jour.',
        ...listRulesPayload(),
      });
    }

    const nextSectionId =
      typeof req.body?.section_id === 'string' && req.body.section_id.trim()
        ? req.body.section_id.trim()
        : existing.section_id;
    const targetSection = db.prepare('SELECT id FROM rule_sections WHERE id = ?').get(nextSectionId);
    if (!targetSection) {
      return res.status(400).json({ error: 'Section cible introuvable.' });
    }

    const nextTitle =
      typeof req.body?.title === 'string' ? req.body.title.trim() : existing.title;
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
      return res
        .status(400)
        .json({ error: 'La sanction ne doit pas dépasser 500 caractères.' });
    }

    const sectionChanged = nextSectionId !== existing.section_id;
    let nextSortOrder = existing.sort_order;
    if (sectionChanged) {
      const maxOrder = db
        .prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM rule_items WHERE section_id = ?')
        .get(nextSectionId);
      nextSortOrder = Number(maxOrder?.m || 0) + 1;
    }

    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE rule_items
         SET section_id = ?, title = ?, short_desc = ?, details = ?, sanction = ?, sort_order = ?,
             updated_at = datetime('now'), updated_by_id = ?, updated_by_name = ?
         WHERE id = ?`
      ).run(
        nextSectionId,
        nextTitle,
        nextShortDesc,
        nextDetails,
        nextSanction,
        nextSortOrder,
        actor.id,
        actor.name,
        id
      );
      db.prepare(
        `UPDATE rule_sections
         SET updated_at = datetime('now'), updated_by_id = ?, updated_by_name = ?
         WHERE id = ?`
      ).run(actor.id, actor.name, nextSectionId);
      if (sectionChanged) {
        db.prepare(
          `UPDATE rule_sections
           SET updated_at = datetime('now'), updated_by_id = ?, updated_by_name = ?
           WHERE id = ?`
        ).run(actor.id, actor.name, existing.section_id);
      }
      touchRulesMeta(actor);
    });
    tx();
    recordAdminLog(req, 'rules', `Règle « ${nextTitle} » modifiée`);

    res.json({
      message: `Règle « ${nextTitle} » mise à jour.`,
      ...listRulesPayload(),
    });
  }
);

app.delete(
  '/api/admin/rules/items/:id',
  requireAdmin,
  requirePermission('rules_manage'),
  (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT id, section_id, title FROM rule_items WHERE id = ?')
      .get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Règle introuvable.' });
    }
    const actor = getAdminActor(req);
    const tx = db.transaction(() => {
      db.prepare('DELETE FROM rule_items WHERE id = ?').run(id);
      const remaining = db
        .prepare('SELECT id FROM rule_items WHERE section_id = ? ORDER BY sort_order ASC, rowid ASC')
        .all(existing.section_id);
      const updateOrder = db.prepare('UPDATE rule_items SET sort_order = ? WHERE id = ?');
      remaining.forEach((r, i) => updateOrder.run(i + 1, r.id));
      db.prepare(
        `UPDATE rule_sections
         SET updated_at = datetime('now'), updated_by_id = ?, updated_by_name = ?
         WHERE id = ?`
      ).run(actor.id, actor.name, existing.section_id);
      touchRulesMeta(actor);
    });
    tx();
    recordAdminLog(req, 'rules', `Règle « ${existing.title} » supprimée`);

    res.json({
      message: `Règle « ${existing.title} » supprimée.`,
      ...listRulesPayload(),
    });
  }
);

// --- Admin Player Accounts Management (assigns existing groups from Groupes & Staff) ---
// --- Admin Player Accounts Management (Settings, Warnings, Suspension, Direct Email) ---
const ALLOWED_WARNING_SEVERITIES = new Set(['Mineur', 'Modéré', 'Grave']);

function computeSuspensionUntilIso(durationKey) {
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
  if (!delta) return null; // permanent
  return new Date(now + delta).toISOString();
}

function formatAdminPlayerRow(rawRow) {
  const row = syncUserSuspensionExpiry(rawRow);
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
    warn_threshold: AUTO_SUSPEND_WARN_THRESHOLD,
    standing_status: standing.status,
    standing_label: standing.label,
    created_at: row.created_at,
  };
}

function listAdminPlayersPayload() {
  syncAllExpiredSanctions();
  const playerRows = db
    .prepare(
      `SELECT
         u.id,
         u.pseudo,
         u.email,
         COALESCE(NULLIF(TRIM(u.role_id), ''), 'membre') AS role_id,
         COALESCE(r.name, 'Membre') AS role_name,
         COALESCE(r.name_html, '') AS role_name_html,
         u.is_verified,
         u.is_suspended,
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
         (SELECT COUNT(*) FROM user_staff_notes n WHERE n.user_id = u.id) AS notes_count
       FROM users u
       LEFT JOIN staff_roles r ON r.id = COALESCE(NULLIF(TRIM(u.role_id), ''), 'membre')
       ORDER BY u.id DESC`
    )
    .all();

  const groupRows = db
    .prepare(
      `SELECT
         r.id,
         r.name,
         COALESCE(r.name_html, '') AS name_html,
         (SELECT COUNT(*) FROM users u WHERE COALESCE(NULLIF(TRIM(u.role_id), ''), 'membre') = r.id) AS users_count
       FROM staff_roles r
       WHERE r.is_founder = 0
       ORDER BY CASE WHEN r.id = 'membre' THEN 0 ELSE 1 END, r.sort_order ASC, r.name ASC`
    )
    .all();

  return {
    players: playerRows.map(formatAdminPlayerRow),
    groups: groupRows.map((g) => ({
      id: g.id,
      name: g.name,
      name_html: typeof g.name_html === 'string' ? g.name_html : '',
      users_count: Number(g.users_count || 0),
    })),
  };
}

function getAdminPlayerDetail(playerId) {
  const rawRow = db.prepare('SELECT * FROM users WHERE id = ?').get(playerId);
  if (!rawRow) return null;
  syncUserSuspensionExpiry(rawRow);
  syncExpiredUserWarnings(playerId);

  const row = db
    .prepare(
      `SELECT
         u.id,
         u.pseudo,
         u.email,
         COALESCE(NULLIF(TRIM(u.role_id), ''), 'membre') AS role_id,
         COALESCE(r.name, 'Membre') AS role_name,
         COALESCE(r.name_html, '') AS role_name_html,
         u.is_verified,
         u.is_suspended,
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
         (SELECT COUNT(*) FROM user_staff_notes n WHERE n.user_id = u.id) AS notes_count
       FROM users u
       LEFT JOIN staff_roles r ON r.id = COALESCE(NULLIF(TRIM(u.role_id), ''), 'membre')
       WHERE u.id = ?`
    )
    .get(playerId);
  if (!row) return null;

  return {
    player: formatAdminPlayerRow(row),
    warnings: listUserWarnings(playerId),
    notes: listUserStaffNotes(playerId),
  };
}

app.get('/api/admin/players', requireAdmin, requirePermission('players_manage'), (_req, res) => {
  res.json(listAdminPlayersPayload());
});

app.get('/api/admin/players/:id', requireAdmin, requirePermission('players_manage'), (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant joueur invalide.' });
  }
  const detail = getAdminPlayerDetail(id);
  if (!detail) {
    return res.status(404).json({ error: 'Compte joueur introuvable.' });
  }
  res.json(detail);
});

app.patch('/api/admin/players/:id', requireAdmin, requirePermission('players_manage'), (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant joueur invalide.' });
  }

  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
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
  const duplicateEmail = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?')
    .get(nextEmail, id);
  if (duplicateEmail) {
    return res.status(400).json({ error: 'Un autre compte joueur utilise déjà cet e-mail.' });
  }

  const nextRoleId =
    typeof req.body?.role_id === 'string' && req.body.role_id.trim()
      ? req.body.role_id.trim()
      : existing.role_id || 'membre';
  const targetRole = db.prepare('SELECT id, name, is_founder FROM staff_roles WHERE id = ?').get(nextRoleId);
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
    db.prepare(
      `UPDATE users
       SET pseudo = ?, email = ?, role_id = ?, is_verified = ?, password_hash = ?
       WHERE id = ?`
    ).run(nextPseudo, nextEmail, targetRole.id, nextVerified, hashPassword(newPassword), id);
  } else {
    db.prepare(
      `UPDATE users
       SET pseudo = ?, email = ?, role_id = ?, is_verified = ?
       WHERE id = ?`
    ).run(nextPseudo, nextEmail, targetRole.id, nextVerified, id);
  }

  const changes = [];
  if (nextPseudo !== existing.pseudo) changes.push(`Pseudo : ${existing.pseudo} → ${nextPseudo}`);
  if (nextEmail !== existing.email) changes.push(`E-mail modifié`);
  if (targetRole.id !== (existing.role_id || 'membre')) changes.push(`Groupe : ${targetRole.name}`);
  if (nextVerified !== existing.is_verified) {
    changes.push(nextVerified ? 'Compte vérifié' : 'Compte non vérifié');
  }
  if (newPassword) changes.push('Mot de passe modifié');

  recordAdminLog(
    req,
    'players',
    `Joueur « ${nextPseudo} » mis à jour`,
    changes.length > 0 ? changes.join(' · ') : `Groupe : ${targetRole.name}`
  );

  res.json({
    message: `Joueur « ${nextPseudo} » mis à jour.`,
    ...listAdminPlayersPayload(),
    detail: getAdminPlayerDetail(id),
  });
});

app.post(
  '/api/admin/players/:id/warnings',
  requireAdmin,
  requirePermission('players_manage'),
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant joueur invalide.' });
    }
    const existingRaw = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!existingRaw) {
      return res.status(404).json({ error: 'Compte joueur introuvable.' });
    }
    const existing = syncUserSuspensionExpiry(existingRaw);
    syncExpiredUserWarnings(id);

    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    const severityRaw = typeof req.body?.severity === 'string' ? req.body.severity.trim() : 'Modéré';
    const severity = ALLOWED_WARNING_SEVERITIES.has(severityRaw) ? severityRaw : 'Modéré';
    const notifyEmail = Boolean(req.body?.notify_email);

    if (reason.length < 3 || reason.length > 500) {
      return res
        .status(400)
        .json({ error: 'Le motif de l’avertissement doit contenir entre 3 et 500 caractères.' });
    }

    const actor = getAdminActor(req);
    const warnExpiresAt = computeWarnExpiresAtIso();
    let activeCount = 0;
    let autoSuspended = false;

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO user_warnings (user_id, admin_id, admin_name, severity, reason, is_active, expires_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)`
      ).run(id, actor.id, actor.name, severity, reason, warnExpiresAt);

      activeCount = Number(
        db
          .prepare('SELECT COUNT(*) AS count FROM user_warnings WHERE user_id = ? AND is_active = 1')
          .get(id)?.count || 0
      );

      if (activeCount >= AUTO_SUSPEND_WARN_THRESHOLD && !existing.is_suspended) {
        autoSuspended = true;
        const autoUntil = computeSuspensionUntilIso('14d');
        const autoReason = `Suspension automatique (14 jours) suite à ${activeCount} avertissements actifs (${reason})`;
        db.prepare(
          `UPDATE users
           SET is_suspended = 1,
               suspension_reason = ?,
               suspended_until = ?,
               suspended_at = datetime('now'),
               suspended_by_name = ?,
               suspension_appeal_status = 'none',
               suspension_appeal_message = '',
               suspension_appeal_reply = '',
               suspension_appeal_created_at = NULL,
               suspension_appeal_reviewed_by = '',
               suspension_appeal_reviewed_at = NULL
           WHERE id = ?`
        ).run(autoReason.slice(0, 500), autoUntil, 'Système automatique', id);
      }
    });
    tx();

    recordAdminLog(
      req,
      'players',
      `Avertissement (${severity}) donné à « ${existing.pseudo} » (7 jours)`,
      `Motif : ${reason} · Avertissements actifs : ${activeCount}/${AUTO_SUSPEND_WARN_THRESHOLD}`
    );

    if (autoSuspended) {
      recordAdminLog(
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
        { name: 'Joueur', value: `${existing.pseudo} (#${existing.id})`, inline: true },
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
            ? 'Nocturna Roleplay — Compte suspendu suite à plusieurs avertissements'
            : 'Nocturna Roleplay — Avertissement reçu sur votre compte',
          text: `Bonjour ${existing.pseudo},\n\nVous avez reçu un avertissement (${severity}) de l'équipe d'administration :\nMotif : ${reason}\n\nCet avertissement expire automatiquement après 7 jours.\nAvertissements actifs : ${activeCount}/${AUTO_SUSPEND_WARN_THRESHOLD}${
            autoSuspended
              ? '\n\nVotre compte a été automatiquement suspendu pour 14 jours suite à ce seuil.'
              : ''
          }\n\nConsultez l'onglet « Statut du compte » dans votre Espace Joueur.\nL'équipe Nocturna Roleplay`,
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
      ...listAdminPlayersPayload(),
      detail: getAdminPlayerDetail(id),
    });
  }
);

app.patch(
  '/api/admin/players/:id/warnings/:warningId',
  requireAdmin,
  requirePermission('players_manage'),
  (req, res) => {
    const id = Number(req.params.id);
    const warningId = Number(req.params.warningId);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(warningId) || warningId <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }
    const user = db.prepare('SELECT id, pseudo FROM users WHERE id = ?').get(id);
    const warning = db
      .prepare('SELECT * FROM user_warnings WHERE id = ? AND user_id = ?')
      .get(warningId, id);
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
      db.prepare('UPDATE user_warnings SET is_active = 1, expires_at = ? WHERE id = ? AND user_id = ?').run(
        computeWarnExpiresAtIso(),
        warningId,
        id
      );
    } else {
      db.prepare('UPDATE user_warnings SET is_active = 0 WHERE id = ? AND user_id = ?').run(
        warningId,
        id
      );
    }

    recordAdminLog(
      req,
      'players',
      nextActive
        ? `Avertissement #${warningId} réactivé pour « ${user.pseudo} » (7 jours)`
        : `Avertissement #${warningId} classé résolu pour « ${user.pseudo} »`,
      warning.reason
    );

    res.json({
      message: nextActive ? 'Avertissement réactivé.' : 'Avertissement classé comme résolu.',
      ...listAdminPlayersPayload(),
      detail: getAdminPlayerDetail(id),
    });
  }
);

app.delete(
  '/api/admin/players/:id/warnings/:warningId',
  requireAdmin,
  requirePermission('players_manage'),
  (req, res) => {
    const id = Number(req.params.id);
    const warningId = Number(req.params.warningId);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(warningId) || warningId <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }
    const user = db.prepare('SELECT id, pseudo FROM users WHERE id = ?').get(id);
    const warning = db
      .prepare('SELECT * FROM user_warnings WHERE id = ? AND user_id = ?')
      .get(warningId, id);
    if (!user || !warning) {
      return res.status(404).json({ error: 'Avertissement introuvable.' });
    }

    db.prepare('DELETE FROM user_warnings WHERE id = ? AND user_id = ?').run(warningId, id);
    recordAdminLog(
      req,
      'players',
      `Avertissement #${warningId} supprimé pour « ${user.pseudo} »`,
      warning.reason
    );

    res.json({
      message: 'Avertissement supprimé.',
      ...listAdminPlayersPayload(),
      detail: getAdminPlayerDetail(id),
    });
  }
);

app.post(
  '/api/admin/players/:id/suspend',
  requireAdmin,
  requirePermission('players_manage'),
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant joueur invalide.' });
    }
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Compte joueur introuvable.' });
    }

    const action = req.body?.action === 'unsuspend' ? 'unsuspend' : 'suspend';
    const notifyEmail = Boolean(req.body?.notify_email);
    const actor = getAdminActor(req);

    if (action === 'unsuspend') {
      const clearWarnings = Boolean(req.body?.clear_warnings);
      const tx = db.transaction(() => {
        db.prepare(
          `UPDATE users
           SET is_suspended = 0, suspension_reason = '', suspended_until = NULL, suspended_at = NULL, suspended_by_name = ''
           WHERE id = ?`
        ).run(id);
        if (clearWarnings) {
          db.prepare('UPDATE user_warnings SET is_active = 0 WHERE user_id = ?').run(id);
        }
      });
      tx();

      recordAdminLog(
        req,
        'players',
        `Suspension levée pour « ${existing.pseudo} »`,
        clearWarnings ? 'Avertissements actifs classés résolus' : ''
      );

      sendDiscordWebhook('sanctions', {
        title: `Suspension levée — ${existing.pseudo}`,
        color: 0x10b981,
        fields: [
          { name: 'Joueur', value: `${existing.pseudo} (#${existing.id})`, inline: true },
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
            subject: 'Nocturna Roleplay — Suspension levée sur votre compte',
            text: `Bonjour ${existing.pseudo},\n\nLa suspension de votre compte Nocturna Roleplay a été levée par l'équipe d'administration.\n\nL'équipe Nocturna Roleplay`,
            html: buildEmailLayout({
              title: 'Suspension levée',
              intro: `Bonjour ${existing.pseudo}, votre compte a été rétabli par ${actor.name}. Vous pouvez de nouveau utiliser toutes les fonctionnalités de votre Espace Joueur.`,
              code: 'ACTIF',
              footerNote: 'Consultez votre statut de compte dans votre Espace Joueur.',
            }),
          });
        } catch (err) {
          console.error('Unsuspend email failed:', err?.message || err);
          emailWarning = ' (statut mis à jour, mais échec d’envoi de l’e-mail)';
        }
      }

      return res.json({
        message: `Suspension levée pour « ${existing.pseudo} ».${emailWarning}`,
        ...listAdminPlayersPayload(),
        detail: getAdminPlayerDetail(id),
      });
    }

    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    const duration = typeof req.body?.duration === 'string' ? req.body.duration.trim() : '7d';
    if (reason.length < 3 || reason.length > 500) {
      return res
        .status(400)
        .json({ error: 'Le motif de suspension doit contenir entre 3 et 500 caractères.' });
    }

    const untilIso = computeSuspensionUntilIso(duration);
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

    db.prepare(
      `UPDATE users
       SET is_suspended = 1,
           suspension_reason = ?,
           suspended_until = ?,
           suspended_at = datetime('now'),
           suspended_by_name = ?,
           suspension_appeal_status = 'none',
           suspension_appeal_message = '',
           suspension_appeal_reply = '',
           suspension_appeal_created_at = NULL,
           suspension_appeal_reviewed_by = '',
           suspension_appeal_reviewed_at = NULL
       WHERE id = ?`
    ).run(reason, untilIso, actor.name, id);

    recordAdminLog(
      req,
      'players',
      `Compte « ${existing.pseudo} » suspendu (${durationLabel})`,
      `Motif : ${reason}`
    );

    sendDiscordWebhook('sanctions', {
      title: `Compte suspendu (${durationLabel}) — ${existing.pseudo}`,
      color: 0xf43f5e,
      fields: [
        { name: 'Joueur', value: `${existing.pseudo} (#${existing.id})`, inline: true },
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
          subject: 'Nocturna Roleplay — Votre compte a été suspendu',
          text: `Bonjour ${existing.pseudo},\n\nVotre compte a été suspendu (${durationLabel}) par ${actor.name}.\nMotif : ${reason}\n\nConsultez l'onglet « Statut du compte » dans votre Espace Joueur.\nL'équipe Nocturna Roleplay`,
          html: buildEmailLayout({
            title: `Compte suspendu (${durationLabel})`,
            intro: `Bonjour ${existing.pseudo}, votre compte a été suspendu par ${actor.name} pour le motif suivant : ${reason}`,
            code: safeDuration === 'permanent' ? 'PERMANENT' : safeDuration.toUpperCase(),
            footerNote: 'Vous pouvez consulter le détail de cette sanction dans votre Espace Joueur.',
          }),
        });
      } catch (err) {
        console.error('Suspend email failed:', err?.message || err);
        emailWarning = ' (compte suspendu, mais échec d’envoi de l’e-mail)';
      }
    }

    res.json({
      message: `Compte « ${existing.pseudo} » suspendu (${durationLabel}).${emailWarning}`,
      ...listAdminPlayersPayload(),
      detail: getAdminPlayerDetail(id),
    });
  }
);

app.post(
  '/api/admin/players/:id/warnings/:warningId/appeal-review',
  requireAdmin,
  requirePermission('players_manage'),
  async (req, res) => {
    const id = Number(req.params.id);
    const warningId = Number(req.params.warningId);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(warningId) || warningId <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }
    const decision = req.body?.decision === 'accept' ? 'accept' : req.body?.decision === 'reject' ? 'reject' : '';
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

    const user = db.prepare('SELECT id, pseudo, email FROM users WHERE id = ?').get(id);
    const warning = db
      .prepare('SELECT * FROM user_warnings WHERE id = ? AND user_id = ?')
      .get(warningId, id);
    if (!user || !warning) {
      return res.status(404).json({ error: 'Avertissement introuvable.' });
    }
    if (warning.appeal_status !== 'pending') {
      return res.status(400).json({ error: 'Aucune contestation en attente sur cet avertissement.' });
    }

    const actor = getAdminActor(req);
    const nextAppealStatus = decision === 'accept' ? 'accepted' : 'rejected';
    const nextActive = decision === 'accept' ? 0 : warning.is_active;

    db.prepare(
      `UPDATE user_warnings
       SET appeal_status = ?,
           appeal_reply = ?,
           appeal_reviewed_by = ?,
           appeal_reviewed_at = datetime('now'),
           is_active = ?
       WHERE id = ? AND user_id = ?`
    ).run(nextAppealStatus, reply, actor.name, nextActive, warningId, id);

    recordAdminLog(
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
        { name: 'Joueur', value: `${user.pseudo} (#${user.id})`, inline: true },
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
              ? 'Nocturna Roleplay — Votre contestation d’avertissement a été acceptée'
              : 'Nocturna Roleplay — Réponse à votre contestation d’avertissement',
          text: `Bonjour ${user.pseudo},\n\nVotre contestation concernant l'avertissement #${warningId} a été ${
            decision === 'accept' ? 'acceptée (avertissement résolu)' : 'refusée'
          } par ${actor.name}.\n\nRéponse du staff :\n${reply}\n\nL'équipe Nocturna Roleplay`,
          html: buildEmailLayout({
            title:
              decision === 'accept' ? 'Contestation acceptée' : 'Contestation examinée',
            intro: `Bonjour ${user.pseudo}, ${actor.name} a ${
              decision === 'accept' ? 'accepté' : 'refusé'
            } votre contestation sur l'avertissement #${warningId} : ${reply}`,
            code: decision === 'accept' ? 'ACCEPTÉE' : 'REFUSÉE',
            footerNote: 'Consultez votre onglet « Statut du compte » dans votre Espace Joueur.',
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
      ...listAdminPlayersPayload(),
      detail: getAdminPlayerDetail(id),
    });
  }
);

app.post(
  '/api/admin/players/:id/suspension/appeal-review',
  requireAdmin,
  requirePermission('players_manage'),
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant joueur invalide.' });
    }
    const decision = req.body?.decision === 'accept' ? 'accept' : req.body?.decision === 'reject' ? 'reject' : '';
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

    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Compte joueur introuvable.' });
    }
    if (existing.suspension_appeal_status !== 'pending') {
      return res.status(400).json({ error: 'Aucune contestation de suspension en attente.' });
    }

    const actor = getAdminActor(req);
    const tx = db.transaction(() => {
      if (decision === 'accept') {
        db.prepare(
          `UPDATE users
           SET is_suspended = 0,
               suspension_reason = '',
               suspended_until = NULL,
               suspended_at = NULL,
               suspended_by_name = '',
               suspension_appeal_status = 'accepted',
               suspension_appeal_reply = ?,
               suspension_appeal_reviewed_by = ?,
               suspension_appeal_reviewed_at = datetime('now')
           WHERE id = ?`
        ).run(reply, actor.name, id);
        if (clearWarnings) {
          db.prepare('UPDATE user_warnings SET is_active = 0 WHERE user_id = ?').run(id);
        }
      } else {
        db.prepare(
          `UPDATE users
           SET suspension_appeal_status = 'rejected',
               suspension_appeal_reply = ?,
               suspension_appeal_reviewed_by = ?,
               suspension_appeal_reviewed_at = datetime('now')
           WHERE id = ?`
        ).run(reply, actor.name, id);
      }
    });
    tx();

    recordAdminLog(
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
        { name: 'Joueur', value: `${existing.pseudo} (#${existing.id})`, inline: true },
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
              ? 'Nocturna Roleplay — Votre contestation de suspension a été acceptée'
              : 'Nocturna Roleplay — Réponse à votre contestation de suspension',
          text: `Bonjour ${existing.pseudo},\n\nVotre contestation de suspension a été ${
            decision === 'accept' ? 'acceptée (votre compte est rétabli)' : 'refusée'
          } par ${actor.name}.\n\nRéponse du staff :\n${reply}\n\nL'équipe Nocturna Roleplay`,
          html: buildEmailLayout({
            title:
              decision === 'accept' ? 'Suspension levée — Contestation acceptée' : 'Contestation refusée',
            intro: `Bonjour ${existing.pseudo}, ${actor.name} a ${
              decision === 'accept' ? 'accepté' : 'refusé'
            } votre contestation de suspension : ${reply}`,
            code: decision === 'accept' ? 'ACTIF' : 'MAINTENUE',
            footerNote: 'Consultez votre onglet « Statut du compte » dans votre Espace Joueur.',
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
      ...listAdminPlayersPayload(),
      detail: getAdminPlayerDetail(id),
    });
  }
);

// Private Staff Notes on Player (never exposed to player endpoints)
app.post('/api/admin/players/:id/notes', requireAdmin, requirePermission('players_manage'), (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant joueur invalide.' });
  }
  const existing = db.prepare('SELECT id, pseudo FROM users WHERE id = ?').get(id);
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
  db.prepare(
    `INSERT INTO user_staff_notes (user_id, admin_id, admin_name, content)
     VALUES (?, ?, ?, ?)`
  ).run(id, actor.id, actor.name, content);

  recordAdminLog(
    req,
    'players',
    `Note staff ajoutée sur « ${existing.pseudo} »`,
    content.slice(0, 180)
  );

  res.status(201).json({
    message: `Note privée ajoutée sur « ${existing.pseudo} ».`,
    ...listAdminPlayersPayload(),
    detail: getAdminPlayerDetail(id),
  });
});

app.delete(
  '/api/admin/players/:id/notes/:noteId',
  requireAdmin,
  requirePermission('players_manage'),
  (req, res) => {
    const id = Number(req.params.id);
    const noteId = Number(req.params.noteId);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(noteId) || noteId <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }
    const existing = db.prepare('SELECT id, pseudo FROM users WHERE id = ?').get(id);
    const note = db
      .prepare('SELECT id, content FROM user_staff_notes WHERE id = ? AND user_id = ?')
      .get(noteId, id);
    if (!existing || !note) {
      return res.status(404).json({ error: 'Note interne introuvable.' });
    }

    db.prepare('DELETE FROM user_staff_notes WHERE id = ? AND user_id = ?').run(noteId, id);
    recordAdminLog(
      req,
      'players',
      `Note staff #${noteId} supprimée sur « ${existing.pseudo} »`,
      note.content.slice(0, 120)
    );

    res.json({
      message: 'Note staff supprimée.',
      ...listAdminPlayersPayload(),
      detail: getAdminPlayerDetail(id),
    });
  }
);

app.post(
  '/api/admin/players/:id/email',
  requireAdmin,
  requirePermission('players_manage'),
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant joueur invalide.' });
    }
    const existing = db.prepare('SELECT id, pseudo, email FROM users WHERE id = ?').get(id);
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
        subject: `Nocturna Roleplay — ${subject}`,
        text: `Bonjour ${existing.pseudo},\n\nMessage de l'équipe d'administration (${actor.name}) :\n\n${message}\n\nL'équipe Nocturna Roleplay`,
        html: buildEmailLayout({
          title: subject,
          intro: `Bonjour ${existing.pseudo}, message de ${actor.name} (${req.admin?.role_name || 'Administration'}) :`,
          code: message.replace(/\n/g, '<br />'),
          footerNote: 'Message envoyé depuis l’administration Nocturna Roleplay.',
        }),
      });
    } catch (err) {
      console.error('Direct player email failed:', err?.message || err);
      return res
        .status(500)
        .json({ error: 'Impossible d’envoyer l’e-mail au joueur (vérifiez la configuration SMTP).' });
    }

    recordAdminLog(req, 'players', `E-mail envoyé à « ${existing.pseudo} »`, `Objet : ${subject}`);
    res.json({ message: `E-mail envoyé à « ${existing.pseudo} » (${existing.email}).` });
  }
);

app.delete('/api/admin/players/:id', requireAdmin, requirePermission('players_manage'), (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant joueur invalide.' });
  }

  const existing = db.prepare('SELECT id, pseudo, email FROM users WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Compte joueur introuvable.' });
  }

  const tx = db.transaction(() => {
    db.prepare("DELETE FROM sessions WHERE user_id = ? AND role = 'user'").run(id);
    db.prepare('DELETE FROM user_warnings WHERE user_id = ?').run(id);
    db.prepare('DELETE FROM user_staff_notes WHERE user_id = ?').run(id);
    db.prepare('DELETE FROM applications WHERE user_id = ?').run(id);
    db.prepare('DELETE FROM tickets WHERE user_id = ?').run(id);
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
  });
  tx();

  recordAdminLog(req, 'players', `Compte joueur « ${existing.pseudo} » supprimé`, existing.email);

  res.json({
    message: `Compte joueur « ${existing.pseudo} » supprimé.`,
    ...listAdminPlayersPayload(),
  });
});

// --- Admin Discord Webhooks Management ---
app.get('/api/admin/webhooks', requireAdmin, requirePermission('roles_manage'), (_req, res) => {
  res.json({ settings: getDiscordWebhookSettings() });
});

app.put('/api/admin/webhooks', requireAdmin, requirePermission('roles_manage'), (req, res) => {
  const current = getDiscordWebhookSettings();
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

  db.prepare(
    `UPDATE discord_webhook_settings
     SET enabled = ?,
         default_webhook_url = ?,
         applications_webhook_url = ?,
         tickets_webhook_url = ?,
         sanctions_webhook_url = ?,
         notify_applications = ?,
         notify_tickets = ?,
         notify_sanctions = ?,
         updated_at = datetime('now')
     WHERE id = 1`
  ).run(
    enabled ? 1 : 0,
    defaultUrl,
    applicationsUrl,
    ticketsUrl,
    sanctionsUrl,
    notifyApps ? 1 : 0,
    notifyTickets ? 1 : 0,
    notifySanctions ? 1 : 0
  );

  recordAdminLog(
    req,
    'roles',
    `Configuration Webhooks Discord mise à jour (${enabled ? 'Activés' : 'Désactivés'})`
  );

  res.json({
    message: 'Paramètres des webhooks Discord enregistrés.',
    settings: getDiscordWebhookSettings(),
  });
});

app.post('/api/admin/webhooks/test', requireAdmin, requirePermission('roles_manage'), async (req, res) => {
  const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'default';
  const overrideUrl = typeof req.body?.webhook_url === 'string' ? req.body.webhook_url.trim() : '';
  const settings = getDiscordWebhookSettings();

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
      error: 'URL de webhook Discord invalide (doit commencer par https://discord.com/api/webhooks/...).',
    });
  }

  const actor = getAdminActor(req);
  try {
    await postDiscordWebhookPayload(
      resolvedUrl,
      {
        title: 'Test de connexion Webhook — Nocturna Roleplay',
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
});

// --- Staff Dossiers & Sanctions Management ---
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

function listStaffDossiersPayload() {
  syncExpiredStaffSanctions();
  const rows = db
    .prepare(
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
             AND datetime(t.updated_at) >= datetime('now', '-7 days')
         ) AS tickets_7d_count,
         (SELECT COUNT(*) FROM ticket_messages tm WHERE tm.admin_id = a.id) AS messages_sent_count,
         (
           SELECT AVG(MAX(0, (julianday(first_msg.first_at) - julianday(t2.created_at)) * 1440.0))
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
         (SELECT COUNT(*) FROM admin_logs al WHERE al.actor_id = a.id AND datetime(al.created_at) >= datetime('now', '-7 days')) AS actions_7d_count,
         (SELECT COUNT(*) FROM staff_sanctions ss WHERE ss.staff_admin_id = a.id AND ss.is_active = 1) AS active_sanctions_count,
         (SELECT COUNT(*) FROM staff_sanctions ss WHERE ss.staff_admin_id = a.id) AS total_sanctions_count,
         (SELECT COUNT(*) FROM staff_sanctions ss WHERE ss.staff_admin_id = a.id AND ss.type = 'Suspension' AND ss.is_active = 1) AS active_suspensions_count,
         (SELECT COUNT(*) FROM staff_dossier_notes sn WHERE sn.staff_admin_id = a.id) AS notes_count
       FROM admins a
       LEFT JOIN staff_roles r ON r.id = a.role_id
       ORDER BY COALESCE(r.sort_order, 99) ASC, a.id ASC`
    )
    .all();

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

  const roleRows = db
    .prepare('SELECT * FROM staff_roles ORDER BY sort_order ASC, name ASC')
    .all();

  return {
    staff,
    roles: roleRows.map((row) => formatRoleRow(row)),
  };
}

function getStaffDossierDetail(staffAdminId) {
  const payload = listStaffDossiersPayload();
  const staff = payload.staff.find((s) => s.id === staffAdminId);
  if (!staff) return null;

  const ratings = db
    .prepare(
      `SELECT tr.id, tr.ticket_id, COALESCE(t.subject, '') AS ticket_subject,
              COALESCE(t.category, '') AS ticket_category,
              tr.staff_admin_id, tr.staff_name, tr.user_id, tr.player_pseudo,
              tr.rating, tr.comment, tr.created_at
       FROM ticket_ratings tr
       LEFT JOIN tickets t ON t.id = tr.ticket_id
       WHERE tr.staff_admin_id = ?
       ORDER BY tr.id DESC`
    )
    .all(staffAdminId)
    .map((r) => ({ ...r, rating: Number(r.rating) }));

  const sanctions = db
    .prepare(
      `SELECT *
       FROM staff_sanctions
       WHERE staff_admin_id = ?
       ORDER BY is_active DESC, id DESC`
    )
    .all(staffAdminId)
    .map(formatStaffSanctionRow);

  const notes = db
    .prepare(
      `SELECT id, staff_admin_id, author_admin_id, author_name, content, created_at
       FROM staff_dossier_notes
       WHERE staff_admin_id = ?
       ORDER BY id DESC`
    )
    .all(staffAdminId);

  const recentLogs = db
    .prepare(
      `SELECT l.id, l.actor_id, l.actor_name, l.actor_role_name,
              COALESCE(r.name_html, '') AS actor_role_html,
              l.category, l.action, l.details, l.created_at
       FROM admin_logs l
       LEFT JOIN admins a ON a.id = l.actor_id
       LEFT JOIN staff_roles r ON r.id = a.role_id
       WHERE l.actor_id = ?
       ORDER BY l.id DESC
       LIMIT 25`
    )
    .all(staffAdminId);

  return {
    staff,
    ratings,
    sanctions,
    notes,
    recent_logs: recentLogs,
  };
}

app.get(
  '/api/admin/staff-dossiers',
  requireAdmin,
  requireAnyPermission('staff_dossiers_view', 'staff_dossiers_sanction'),
  (_req, res) => {
    res.json(listStaffDossiersPayload());
  }
);

app.get(
  '/api/admin/staff-dossiers/:id',
  requireAdmin,
  requireAnyPermission('staff_dossiers_view', 'staff_dossiers_sanction'),
  (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant staff invalide.' });
    }
    const detail = getStaffDossierDetail(id);
    if (!detail) {
      return res.status(404).json({ error: 'Dossier staff introuvable.' });
    }
    res.json(detail);
  }
);

app.post(
  '/api/admin/staff-dossiers/:id/sanctions',
  requireAdmin,
  requirePermission('staff_dossiers_sanction'),
  (req, res) => {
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

    const target = db.prepare('SELECT * FROM admins WHERE id = ?').get(id);
    if (!target) {
      return res.status(404).json({ error: 'Membre staff introuvable.' });
    }
    if (target.id === req.admin.id) {
      return res.status(400).json({
        error: 'Vous ne pouvez pas appliquer une sanction sur votre propre dossier staff.',
      });
    }
    const targetRole = db.prepare('SELECT * FROM staff_roles WHERE id = ?').get(target.role_id);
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
        expiresAt = new Date(Date.now() + chosen.ms).toISOString();
      }
    }

    let nextRoleRow = null;
    if (type === 'Rétrogradation' && demoteToRoleId) {
      nextRoleRow = db.prepare('SELECT * FROM staff_roles WHERE id = ?').get(demoteToRoleId);
      if (!nextRoleRow) {
        return res.status(400).json({ error: 'Rôle cible de rétrogradation introuvable.' });
      }
      if (nextRoleRow.is_founder && !req.admin.is_founder) {
        return res.status(403).json({ error: 'Rôle cible non autorisé.' });
      }
    }

    const actor = getAdminActor(req);
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO staff_sanctions (staff_admin_id, type, severity, reason, duration_label, expires_at, is_active, issued_by_id, issued_by_name)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
      ).run(target.id, type, severity, reason, durationLabel, expiresAt, req.admin.id, actor.name);

      if (type === 'Suspension') {
        db.prepare("DELETE FROM sessions WHERE role = 'admin' AND user_id = ?").run(target.id);
      }

      if (type === 'Rétrogradation' && nextRoleRow) {
        db.prepare('UPDATE admins SET role_id = ? WHERE id = ?').run(nextRoleRow.id, target.id);
        db.prepare(
          'UPDATE team_members SET role_id = ? WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))'
        ).run(nextRoleRow.id, target.name);
      }
    });
    tx();

    const detailLabel = nextRoleRow
      ? `${type} (${severity}) — Nouveau rôle : ${nextRoleRow.name} · ${reason}`
      : durationLabel
        ? `${type} (${durationLabel}) · ${reason}`
        : `${type} (${severity}) · ${reason}`;

    recordAdminLog(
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
      ...listStaffDossiersPayload(),
      detail: getStaffDossierDetail(target.id),
    });
  }
);

app.patch(
  '/api/admin/staff-dossiers/:id/sanctions/:sanctionId',
  requireAdmin,
  requirePermission('staff_dossiers_sanction'),
  (req, res) => {
    const id = Number(req.params.id);
    const sanctionId = Number(req.params.sanctionId);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(sanctionId) || sanctionId <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }
    const existing = db
      .prepare('SELECT * FROM staff_sanctions WHERE id = ? AND staff_admin_id = ?')
      .get(sanctionId, id);
    const target = db.prepare('SELECT id, name FROM admins WHERE id = ?').get(id);
    if (!existing || !target) {
      return res.status(404).json({ error: 'Sanction staff introuvable.' });
    }

    const nextActive = typeof req.body?.is_active === 'boolean' ? (req.body.is_active ? 1 : 0) : existing.is_active ? 0 : 1;
    const actor = getAdminActor(req);

    db.prepare(
      `UPDATE staff_sanctions
       SET is_active = ?,
           resolved_by_name = ?,
           resolved_at = CASE WHEN ? = 0 THEN datetime('now') ELSE NULL END
       WHERE id = ? AND staff_admin_id = ?`
    ).run(nextActive, nextActive ? '' : actor.name, nextActive, sanctionId, id);

    recordAdminLog(
      req,
      'staff',
      nextActive
        ? `Sanction staff #${sanctionId} réactivée pour « ${target.name} »`
        : `Sanction staff #${sanctionId} levée/classée résolue pour « ${target.name} »`,
      existing.type
    );

    res.json({
      message: nextActive ? 'Sanction réactivée.' : 'Sanction levée / classée résolue.',
      ...listStaffDossiersPayload(),
      detail: getStaffDossierDetail(id),
    });
  }
);

app.delete(
  '/api/admin/staff-dossiers/:id/sanctions/:sanctionId',
  requireAdmin,
  requirePermission('staff_dossiers_sanction'),
  (req, res) => {
    const id = Number(req.params.id);
    const sanctionId = Number(req.params.sanctionId);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(sanctionId) || sanctionId <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }
    const existing = db
      .prepare('SELECT * FROM staff_sanctions WHERE id = ? AND staff_admin_id = ?')
      .get(sanctionId, id);
    const target = db.prepare('SELECT id, name FROM admins WHERE id = ?').get(id);
    if (!existing || !target) {
      return res.status(404).json({ error: 'Sanction introuvable.' });
    }

    db.prepare('DELETE FROM staff_sanctions WHERE id = ? AND staff_admin_id = ?').run(sanctionId, id);
    recordAdminLog(
      req,
      'staff',
      `Sanction staff #${sanctionId} supprimée du dossier de « ${target.name} »`
    );

    res.json({
      message: 'Sanction supprimée du dossier staff.',
      ...listStaffDossiersPayload(),
      detail: getStaffDossierDetail(id),
    });
  }
);

app.post(
  '/api/admin/staff-dossiers/:id/notes',
  requireAdmin,
  requirePermission('staff_dossiers_sanction'),
  (req, res) => {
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
    const target = db.prepare('SELECT id, name FROM admins WHERE id = ?').get(id);
    if (!target) {
      return res.status(404).json({ error: 'Membre staff introuvable.' });
    }

    const actor = getAdminActor(req);
    db.prepare(
      `INSERT INTO staff_dossier_notes (staff_admin_id, author_admin_id, author_name, content)
       VALUES (?, ?, ?, ?)`
    ).run(id, req.admin.id, actor.name, content);

    recordAdminLog(req, 'staff', `Note ajoutée au dossier staff de « ${target.name} »`);

    res.status(201).json({
      message: 'Note ajoutée au dossier staff.',
      ...listStaffDossiersPayload(),
      detail: getStaffDossierDetail(id),
    });
  }
);

app.delete(
  '/api/admin/staff-dossiers/:id/notes/:noteId',
  requireAdmin,
  requirePermission('staff_dossiers_sanction'),
  (req, res) => {
    const id = Number(req.params.id);
    const noteId = Number(req.params.noteId);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(noteId) || noteId <= 0) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }
    const existing = db
      .prepare('SELECT id FROM staff_dossier_notes WHERE id = ? AND staff_admin_id = ?')
      .get(noteId, id);
    if (!existing) {
      return res.status(404).json({ error: 'Note introuvable.' });
    }
    db.prepare('DELETE FROM staff_dossier_notes WHERE id = ? AND staff_admin_id = ?').run(noteId, id);
    res.json({
      message: 'Note supprimée.',
      ...listStaffDossiersPayload(),
      detail: getStaffDossierDetail(id),
    });
  }
);

// --- Admin Quick Summary KPIs ---
app.get('/api/admin/summary', requireAdmin, (_req, res) => {
  syncAllExpiredSanctions();
  processExpiredTicketAutoClosures();
  const pendingApplications = Number(
    db.prepare("SELECT COUNT(*) AS count FROM applications WHERE status = 'En attente'").get()
      ?.count || 0
  );
  const pendingAppAppeals = Number(
    db.prepare("SELECT COUNT(*) AS count FROM applications WHERE appeal_status = 'pending'").get()
      ?.count || 0
  );
  const openTickets = Number(
    db.prepare("SELECT COUNT(*) AS count FROM tickets WHERE status != 'Fermé'").get()?.count || 0
  );
  const playersTotal = Number(db.prepare('SELECT COUNT(*) AS count FROM users').get()?.count || 0);
  const playersSuspended = Number(
    db.prepare('SELECT COUNT(*) AS count FROM users WHERE is_suspended = 1').get()?.count || 0
  );
  const playersWarned = Number(
    db
      .prepare(
        'SELECT COUNT(DISTINCT user_id) AS count FROM user_warnings WHERE is_active = 1'
      )
      .get()?.count || 0
  );
  const pendingWarnAppeals = Number(
    db
      .prepare(
        "SELECT COUNT(*) AS count FROM user_warnings WHERE is_active = 1 AND appeal_status = 'pending'"
      )
      .get()?.count || 0
  );
  const pendingSuspensionAppeals = Number(
    db
      .prepare(
        "SELECT COUNT(*) AS count FROM users WHERE is_suspended = 1 AND COALESCE(suspension_appeal_status, 'none') = 'pending'"
      )
      .get()?.count || 0
  );
  const openOffers = Number(
    db.prepare('SELECT COUNT(*) AS count FROM recruitment_offers WHERE is_open = 1').get()?.count ||
      0
  );
  const totalOffers = Number(
    db.prepare('SELECT COUNT(*) AS count FROM recruitment_offers').get()?.count || 0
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
});

// --- Admin Activity Logs ---
app.get('/api/admin/logs', requireAdmin, requirePermission('logs_view'), (req, res) => {
  const categoryRaw = typeof req.query?.category === 'string' ? req.query.category.trim() : '';
  const queryRaw = typeof req.query?.q === 'string' ? req.query.q.trim() : '';

  const where = [];
  const params = [];

  if (categoryRaw && LOG_CATEGORIES.has(categoryRaw)) {
    where.push('l.category = ?');
    params.push(categoryRaw);
  }

  if (queryRaw) {
    const escaped = queryRaw.replace(/[\\%_]/g, '\\$&');
    const likeTerm = `%${escaped}%`;
    where.push(
      "(COALESCE(a.name, l.actor_name) LIKE ? ESCAPE '\\' OR COALESCE(r.name, l.actor_role_name) LIKE ? ESCAPE '\\' OR l.action LIKE ? ESCAPE '\\' OR l.details LIKE ? ESCAPE '\\')"
    );
    params.push(likeTerm, likeTerm, likeTerm, likeTerm);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db
    .prepare(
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
       LIMIT 200`
    )
    .all(...params);

  res.json({ logs: rows });
});

// --- Serve Built Frontend in Production ---
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'Route API introuvable.' });
});

app.use((err, _req, res, _next) => {
  console.error('Unhandled server error:', err?.message || err);
  res.status(err?.status || 500).json({
    error: 'Erreur interne du serveur.',
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Nocturna Roleplay backend listening on http://localhost:${PORT}`);
});
