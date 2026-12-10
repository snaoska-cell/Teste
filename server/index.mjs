import 'dotenv/config';
import express from 'express';
import Database from 'better-sqlite3';
import nodemailer from 'nodemailer';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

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

// Seed default administrator account if absent
const existingDefaultAdmin = db
  .prepare('SELECT id FROM admins WHERE email = ?')
  .get('admin@nocturna-rp.fr');

if (!existingDefaultAdmin) {
  db.prepare('INSERT INTO admins (email, password_hash) VALUES (?, ?)').run(
    'admin@nocturna-rp.fr',
    hashPassword('admin123')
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

function requireUser(req, res, next) {
  const token = extractBearer(req);
  const session = getValidSession(token, 'user');
  if (!session) {
    return res.status(401).json({ error: 'Authentification requise.' });
  }
  const user = db
    .prepare('SELECT id, pseudo, email, is_verified, created_at FROM users WHERE id = ?')
    .get(session.user_id);
  if (!user || !user.is_verified) {
    deleteSession(token);
    return res.status(401).json({ error: 'Session invalide ou compte non vérifié.' });
  }
  req.user = user;
  req.sessionToken = token;
  next();
}

function requireAdmin(req, res, next) {
  const token = extractBearer(req);
  const session = getValidSession(token, 'admin');
  if (!session) {
    return res.status(401).json({ error: 'Accès administrateur requis.' });
  }
  const admin = db.prepare('SELECT id, email, created_at FROM admins WHERE id = ?').get(session.user_id);
  if (!admin) {
    deleteSession(token);
    return res.status(401).json({ error: 'Compte administrateur invalide.' });
  }
  req.admin = admin;
  req.sessionToken = token;
  next();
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
         SET pseudo = ?, password_hash = ?, verification_code = ?, verification_expires_at = ?
         WHERE id = ?`
      ).run(pseudo, passwordHash, code, expiresAt, existing.id);
    } else {
      db.prepare(
        `INSERT INTO users (pseudo, email, password_hash, is_verified, verification_code, verification_expires_at)
         VALUES (?, ?, ?, 0, ?, ?)`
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
    user: {
      id: user.id,
      pseudo: user.pseudo,
      email: user.email,
      created_at: user.created_at,
    },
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
    user: {
      id: user.id,
      pseudo: user.pseudo,
      email: user.email,
      created_at: user.created_at,
    },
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

  const token = createSession(admin.id, 'admin');
  return res.json({
    token,
    admin: { id: admin.id, email: admin.email },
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

app.patch('/api/me', requireUser, (req, res) => {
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
    .prepare('SELECT id, pseudo, email, created_at FROM users WHERE id = ?')
    .get(req.user.id);
  res.json({ message: 'Paramètres mis à jour avec succès.', user: updated });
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

app.post('/api/applications/:id/appeal', requireUser, (req, res) => {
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

  res.json({
    message: 'Votre contestation a bien été envoyée à l’équipe d’administration.',
    application: updated,
  });
});

app.post('/api/applications', requireUser, (req, res) => {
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

  res.status(201).json({
    message: 'Votre candidature a bien été enregistrée.',
    application: created,
  });
});

// --- Player Ticket Routes ---
function getTicketWithMessages(ticketId) {
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId);
  if (!ticket) return null;
  const messages = db
    .prepare(
      `SELECT id, ticket_id, sender_role, sender_name, message, created_at
       FROM ticket_messages
       WHERE ticket_id = ?
       ORDER BY datetime(created_at) ASC, id ASC`
    )
    .all(ticketId);
  return {
    ...ticket,
    messages_count: messages.length,
    last_sender_role: messages.length > 0 ? messages[messages.length - 1].sender_role : null,
    messages,
  };
}

app.get('/api/tickets', requireUser, (req, res) => {
  const rows = db
    .prepare(
      `SELECT t.*,
              (SELECT COUNT(*) FROM ticket_messages tm WHERE tm.ticket_id = t.id) AS messages_count,
              (SELECT tm.sender_role FROM ticket_messages tm WHERE tm.ticket_id = t.id ORDER BY datetime(tm.created_at) DESC, tm.id DESC LIMIT 1) AS last_sender_role
       FROM tickets t
       WHERE t.user_id = ?
       ORDER BY CASE WHEN t.status = 'Fermé' THEN 1 ELSE 0 END ASC, datetime(t.updated_at) DESC, t.id DESC`
    )
    .all(req.user.id);
  res.json({ tickets: rows });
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

app.post('/api/tickets', requireUser, contactRateLimiter, (req, res) => {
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

  res.status(201).json({
    message: `Ticket #${createdId} créé avec succès.`,
    ticket: createdTicket,
  });
});

app.post('/api/tickets/:id/messages', requireUser, (req, res) => {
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
       SET status = 'Ouvert', updated_at = datetime('now')
       WHERE id = ?`
    ).run(id);
  });

  replyTx();
  const updated = getTicketWithMessages(id);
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

  db.prepare(
    `UPDATE tickets
     SET status = 'Fermé', closed_at = datetime('now'), updated_at = datetime('now')
     WHERE id = ?`
  ).run(id);

  const updated = getTicketWithMessages(id);
  res.json({ message: `Ticket #${id} clôturé.`, ticket: updated });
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
  const info = db.prepare('DELETE FROM applications WHERE id = ?').run(id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Candidature introuvable.' });
  }
  res.json({ message: 'Candidature supprimée.' });
}

function listAllTicketsAdminHandler(_req, res) {
  const rows = db
    .prepare(
      `SELECT t.*,
              (SELECT COUNT(*) FROM ticket_messages tm WHERE tm.ticket_id = t.id) AS messages_count,
              (SELECT tm.sender_role FROM ticket_messages tm WHERE tm.ticket_id = t.id ORDER BY datetime(tm.created_at) DESC, tm.id DESC LIMIT 1) AS last_sender_role
       FROM tickets t
       ORDER BY CASE WHEN t.status = 'Fermé' THEN 1 ELSE 0 END ASC, datetime(t.updated_at) DESC, t.id DESC`
    )
    .all();
  res.json({ tickets: rows });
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
  if (message.length < 2 || message.length > 5000) {
    return res.status(400).json({ error: 'La réponse doit contenir entre 2 et 5000 caractères.' });
  }

  const existing = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Ticket introuvable.' });
  }

  const nextStatus = closeAfter ? 'Fermé' : 'Répondu';
  const replyTx = db.transaction(() => {
    db.prepare(
      `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
       VALUES (?, 'admin', 'Administration Nocturna', ?)`
    ).run(id, message);

    db.prepare(
      `UPDATE tickets
       SET status = ?,
           closed_at = CASE WHEN ? = 'Fermé' THEN datetime('now') ELSE NULL END,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(nextStatus, nextStatus, id);
  });

  replyTx();
  const updated = getTicketWithMessages(id);
  res.json({
    message: closeAfter ? 'Réponse envoyée et ticket clôturé.' : 'Réponse envoyée sur le ticket.',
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

  db.prepare(
    `UPDATE tickets
     SET status = ?,
         closed_at = CASE WHEN ? = 'Fermé' THEN datetime('now') ELSE NULL END,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(status, status, id);

  const updated = getTicketWithMessages(id);
  res.json({ message: `Statut du ticket mis à jour (« ${status} »).`, ticket: updated });
}

function deleteTicketAdminHandler(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant invalide.' });
  }
  const info = db.prepare('DELETE FROM tickets WHERE id = ?').run(id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Ticket introuvable.' });
  }
  res.json({ message: `Ticket #${id} supprimé.` });
}

// Protected Admin routes (both canonical and /api/admin/* paths strictly locked with requireAdmin)
app.get('/api/applications', requireAdmin, listAllApplicationsHandler);
app.patch('/api/applications/:id', requireAdmin, updateApplicationStatusHandler);
app.post('/api/applications/:id/accept-appeal', requireAdmin, handleAcceptAppeal);
app.post('/api/applications/:id/reject-appeal', requireAdmin, handleRejectAppeal);
app.delete('/api/applications/:id', requireAdmin, deleteApplicationHandler);

app.get('/api/admin/applications', requireAdmin, listAllApplicationsHandler);
app.patch('/api/admin/applications/:id', requireAdmin, updateApplicationStatusHandler);
app.post('/api/admin/applications/:id/accept-appeal', requireAdmin, handleAcceptAppeal);
app.post('/api/admin/applications/:id/reject-appeal', requireAdmin, handleRejectAppeal);
app.delete('/api/admin/applications/:id', requireAdmin, deleteApplicationHandler);

app.get('/api/admin/tickets', requireAdmin, listAllTicketsAdminHandler);
app.get('/api/admin/tickets/:id', requireAdmin, getTicketAdminHandler);
app.post('/api/admin/tickets/:id/reply', requireAdmin, replyTicketAdminHandler);
app.patch('/api/admin/tickets/:id/status', requireAdmin, updateTicketStatusAdminHandler);
app.delete('/api/admin/tickets/:id', requireAdmin, deleteTicketAdminHandler);

// Admin Recruitment Offers Management
app.get('/api/admin/offers', requireAdmin, (_req, res) => {
  res.json({ offers: getAllRecruitmentOffers() });
});

app.post('/api/admin/offers/toggle-all', requireAdmin, (req, res) => {
  const isOpen = req.body?.is_open ? 1 : 0;
  db.prepare('UPDATE recruitment_offers SET is_open = ?').run(isOpen);
  res.json({
    message: isOpen
      ? 'Toutes les candidatures ont été ouvertes.'
      : 'Toutes les candidatures ont été fermées.',
    offers: getAllRecruitmentOffers(),
  });
});

app.post('/api/admin/offers', requireAdmin, (req, res) => {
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

  res.status(201).json({
    message: `Poste « ${title} » ajouté.`,
    offers: getAllRecruitmentOffers(),
  });
});

app.patch('/api/admin/offers/:id', requireAdmin, (req, res) => {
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

app.delete('/api/admin/offers/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id || '').trim();
  const info = db.prepare('DELETE FROM recruitment_offers WHERE id = ?').run(id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Poste introuvable.' });
  }
  res.json({
    message: 'Poste supprimé.',
    offers: getAllRecruitmentOffers(),
  });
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
