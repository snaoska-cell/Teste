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
  .get('admin@aetheria-rp.fr');

if (!existingDefaultAdmin) {
  db.prepare('INSERT INTO admins (email, password_hash) VALUES (?, ?)').run(
    'admin@aetheria-rp.fr',
    hashPassword('admin123')
  );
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
    from: `"Aetheria RP" <${config.smtp_email}>`,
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
          Aetheria RP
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

// --- Recruitment Offers Catalog ---
const RECRUITMENT_OFFERS = [
  {
    id: 'helper',
    title: 'Helper',
    department: 'Accueil & Support Communautaire',
    commitment: '10h / semaine minimum',
    slots: '4 postes ouverts',
    summary:
      "Accompagnez les nouveaux joueurs dès leur arrivée, répondez à leurs questions sur le règlement ou le gameplay et assurez un support communautaire réactif.",
    requirements: [
      'Excellente connaissance du règlement d’Aetheria RP et des bases du Roleplay',
      'Sens de l’écoute, pédagogie et patience auprès des nouveaux arrivants',
      'Microphone fonctionnel et maîtrise claire du français écrit et oral',
      'Disponibilité régulière en soirée et le week-end sur Discord et en jeu',
    ],
  },
  {
    id: 'developpeur',
    title: 'Développeur',
    department: 'Pôle Technique',
    commitment: 'Flexible selon sprints',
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
    commitment: '8h / semaine',
    slots: '2 postes ouverts',
    summary:
      "Façonnez l'histoire vivante d'Aetheria RP : arcs narratifs saisonniers, communiqués gouvernementaux, journaux en jeu et dossiers de factions.",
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
    commitment: '10h / semaine',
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
    commitment: '10h / semaine',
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

// --- Public Routes ---
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/offers', (_req, res) => {
  res.json({ offers: RECRUITMENT_OFFERS });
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
      subject: 'Aetheria RP — Code de vérification de votre compte',
      text: `Bonjour ${pseudo},\n\nVotre code de vérification Aetheria RP est : ${code}\nCe code est valable pendant 20 minutes.\n\nL'équipe Aetheria RP`,
      html: buildEmailLayout({
        title: 'Vérifiez votre adresse e-mail',
        intro: `Bienvenue sur Aetheria RP, ${pseudo}. Saisissez le code à 6 chiffres ci-dessous pour activer votre Espace Joueur :`,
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
      subject: 'Aetheria RP — Nouveau code de vérification',
      text: `Bonjour ${user.pseudo},\n\nVoici votre nouveau code de vérification Aetheria RP : ${code}\nCe code est valable pendant 20 minutes.\n\nL'équipe Aetheria RP`,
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
        subject: 'Aetheria RP — Code de vérification de votre compte',
        text: `Bonjour ${user.pseudo},\n\nVotre code de vérification Aetheria RP est : ${code}\nCe code est valable pendant 20 minutes.\n\nL'équipe Aetheria RP`,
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
        subject: 'Aetheria RP — Réinitialisation de votre mot de passe',
        text: `Bonjour ${user.pseudo},\n\nVotre code de réinitialisation de mot de passe est : ${code}\nCe code est valable pendant 20 minutes.\n\nL'équipe Aetheria RP`,
        html: buildEmailLayout({
          title: 'Réinitialisation de mot de passe',
          intro: `Bonjour ${user.pseudo}, utilisez le code à 6 chiffres ci-dessous pour définir un nouveau mot de passe sur Aetheria RP :`,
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
      `SELECT id, user_id, pseudo, email, position, age, discord, has_microphone, was_staff_before,
              rp_seniority, rules_read, availability, experience, conflict_situation, impartiality_situation,
              urgency_situation, why_aetheria, strengths_weaknesses, motivation, status, refusal_reason,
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
      `SELECT id, user_id, pseudo, email, position, age, discord, has_microphone, was_staff_before,
              rp_seniority, rules_read, availability, experience, conflict_situation, impartiality_situation,
              urgency_situation, why_aetheria, strengths_weaknesses, motivation, status, refusal_reason,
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
  const wasStaffBefore =
    typeof req.body?.was_staff_before === 'string' ? req.body.was_staff_before.trim() : '';
  const rpSeniority =
    typeof req.body?.rp_seniority === 'string' ? req.body.rp_seniority.trim() : '';
  const rulesRead =
    typeof req.body?.rules_read === 'string' ? req.body.rules_read.trim() : '';
  const availability = typeof req.body?.availability === 'string' ? req.body.availability.trim() : '';
  const experience = typeof req.body?.experience === 'string' ? req.body.experience.trim() : '';
  const conflictSituation =
    typeof req.body?.conflict_situation === 'string' ? req.body.conflict_situation.trim() : '';
  const impartialitySituation =
    typeof req.body?.impartiality_situation === 'string'
      ? req.body.impartiality_situation.trim()
      : '';
  const urgencySituation =
    typeof req.body?.urgency_situation === 'string' ? req.body.urgency_situation.trim() : '';
  const whyAetheria =
    typeof req.body?.why_aetheria === 'string' ? req.body.why_aetheria.trim() : '';
  const strengthsWeaknesses =
    typeof req.body?.strengths_weaknesses === 'string' ? req.body.strengths_weaknesses.trim() : '';
  const motivation = typeof req.body?.motivation === 'string' ? req.body.motivation.trim() : '';

  if (!position || position.length > 80) {
    return res.status(400).json({ error: 'Veuillez sélectionner un poste valide.' });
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
  if (!availability || availability.length < 2 || availability.length > 500) {
    return res.status(400).json({ error: 'Veuillez préciser vos disponibilités & investissement.' });
  }
  if (!whyAetheria || whyAetheria.length < 10 || whyAetheria.length > 2000) {
    return res
      .status(400)
      .json({ error: 'Veuillez expliquer pourquoi vous choisissez Aetheria RP (au moins 10 caractères).' });
  }
  if (!motivation || motivation.length < 20 || motivation.length > 4000) {
    return res.status(400).json({ error: 'Votre motivation générale doit contenir au moins 20 caractères.' });
  }
  if (!conflictSituation || conflictSituation.length < 10 || conflictSituation.length > 2000) {
    return res
      .status(400)
      .json({ error: 'Veuillez répondre à la mise en situation 1 (au moins 10 caractères).' });
  }
  if (!impartialitySituation || impartialitySituation.length < 10 || impartialitySituation.length > 2000) {
    return res
      .status(400)
      .json({ error: 'Veuillez répondre à la mise en situation 2 (au moins 10 caractères).' });
  }
  if (!urgencySituation || urgencySituation.length < 10 || urgencySituation.length > 2000) {
    return res
      .status(400)
      .json({ error: 'Veuillez répondre à la mise en situation 3 (au moins 10 caractères).' });
  }

  const result = db
    .prepare(
      `INSERT INTO applications (
         user_id, pseudo, email, position, age, discord, has_microphone, was_staff_before,
         rp_seniority, rules_read, availability, experience, conflict_situation,
         impartiality_situation, urgency_situation, why_aetheria, strengths_weaknesses,
         motivation, status
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'En attente')`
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
      rpSeniority.slice(0, 80),
      rulesRead.slice(0, 80),
      availability.slice(0, 500),
      experience.slice(0, 2000),
      conflictSituation.slice(0, 2000),
      impartialitySituation.slice(0, 2000),
      urgencySituation.slice(0, 2000),
      whyAetheria.slice(0, 2000),
      strengthsWeaknesses.slice(0, 1000),
      motivation
    );

  const created = db
    .prepare(
      `SELECT id, user_id, pseudo, email, position, age, discord, has_microphone, was_staff_before,
              rp_seniority, rules_read, availability, experience, conflict_situation,
              impartiality_situation, urgency_situation, why_aetheria, strengths_weaknesses,
              motivation, status, refusal_reason, appeal_message,
              COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply, created_at
       FROM applications
       WHERE id = ?`
    )
    .get(result.lastInsertRowid);

  res.status(201).json({
    message: 'Votre candidature a bien été enregistrée.',
    application: created,
  });
});

// --- Contact Route ---
app.post('/api/contact', contactRateLimiter, (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
  const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

  if (name.length < 2 || name.length > 80) {
    return res.status(400).json({ error: 'Veuillez saisir votre nom ou pseudo (2 à 80 caractères).' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Adresse e-mail invalide.' });
  }
  if (!category || category.length > 80) {
    return res.status(400).json({ error: 'Veuillez choisir une catégorie.' });
  }
  if (subject.length < 3 || subject.length > 150) {
    return res.status(400).json({ error: 'Le sujet doit contenir entre 3 et 150 caractères.' });
  }
  if (message.length < 10 || message.length > 5000) {
    return res.status(400).json({ error: 'Le message doit contenir au moins 10 caractères.' });
  }

  const result = db
    .prepare(
      `INSERT INTO contact_messages (name, email, category, subject, message, status)
       VALUES (?, ?, ?, ?, ?, 'Nouveau')`
    )
    .run(name, email, category, subject, message);

  res.status(201).json({
    message: 'Votre message a bien été envoyé à l’équipe Aetheria RP.',
    id: result.lastInsertRowid,
  });
});

// --- Admin Authentication & Protected Management Routes ---
app.post('/api/admin/login', authRateLimiter, handleAdminLogin);

app.get('/api/admin/me', requireAdmin, (req, res) => {
  res.json({ admin: req.admin });
});

const APPLICATION_SCORE_MAX_POINTS = {
  availability: 15,
  why_aetheria: 15,
  motivation: 20,
  conflict_situation: 15,
  impartiality_situation: 15,
  urgency_situation: 20,
};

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
      `SELECT id, user_id, pseudo, email, position, age, discord, has_microphone, was_staff_before,
              rp_seniority, rules_read, availability, experience, conflict_situation,
              impartiality_situation, urgency_situation, why_aetheria, strengths_weaknesses,
              motivation, status, refusal_reason, scores_json, total_score,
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
          error: 'Veuillez évaluer les 6 questions (score /100) avant de valider la décision.',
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
          error: 'Veuillez évaluer les 6 questions (score /100) avant de valider le refus.',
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
      `SELECT id, user_id, pseudo, email, position, age, discord, has_microphone, was_staff_before,
              rp_seniority, rules_read, availability, experience, conflict_situation,
              impartiality_situation, urgency_situation, why_aetheria, strengths_weaknesses,
              motivation, status, refusal_reason, scores_json, total_score,
              appeal_message, COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply,
              created_at
       FROM applications
       WHERE id = ?`
    )
    .get(id);

  let emailSent = false;
  let emailNotice = '';

  if (hasStatusPayload && (nextStatus === 'Refusée' || nextStatus === 'Acceptée')) {
    try {
      if (nextStatus === 'Refusée') {
        const formattedReason = escapeHtml(nextRefusalReason).replace(/\n/g, '<br />');
        await sendMailFromDb({
          to: existing.email,
          subject: `Aetheria RP — Décision concernant votre candidature (${existing.position})`,
          text: `Bonjour ${existing.pseudo},\n\nVotre candidature pour le poste « ${existing.position} » sur Aetheria RP n'a pas été retenue pour le moment.\nScore obtenu : ${nextTotalScore}/100.\n\nMotif du refus communiqué par l'équipe :\n${nextRefusalReason}\n\nVous pouvez consulter votre résultat et ce motif dans votre Espace Joueur.\n\nL'équipe Aetheria RP`,
          html: buildEmailLayout({
            title: 'Mise à jour de votre candidature',
            intro: `Bonjour ${existing.pseudo}, notre équipe a examiné votre candidature pour le poste « ${existing.position} » (score final : ${nextTotalScore}/100). Celle-ci n’a malheureusement pas été retenue.`,
            bodyHtml: `
              <div style="background-color:#1a0d10;border:1px solid #7f1d1d;border-radius:8px;padding:18px;margin-bottom:20px;">
                <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#f87171;margin-bottom:8px;">
                  Motif du refus
                </div>
                <div style="font-size:14px;line-height:1.6;color:#fecaca;">
                  ${formattedReason}
                </div>
              </div>
            `,
            footerNote:
              "Vous pouvez retrouver votre score et cette décision dans votre Espace Joueur (Mes candidatures). Merci pour l'intérêt porté à Aetheria RP.",
          }),
        });
        emailSent = true;
      } else if (nextStatus === 'Acceptée') {
        await sendMailFromDb({
          to: existing.email,
          subject: `Aetheria RP — Votre candidature (${existing.position}) a été acceptée`,
          text: `Bonjour ${existing.pseudo},\n\nBonne nouvelle ! Votre candidature pour le poste « ${existing.position} » sur Aetheria RP a été acceptée avec un score de ${nextTotalScore}/100.\n\nUn membre de l'administration vous contactera très prochainement sur Discord (${existing.discord || existing.pseudo}) pour la suite de votre intégration.\n\nL'équipe Aetheria RP`,
          html: buildEmailLayout({
            title: 'Candidature acceptée',
            intro: `Félicitations ${existing.pseudo} ! Votre candidature pour le poste « ${existing.position} » sur Aetheria RP a été acceptée (score final : ${nextTotalScore}/100).`,
            bodyHtml: `
              <div style="background-color:#0b1a14;border:1px solid #065f46;border-radius:8px;padding:18px;margin-bottom:20px;color:#a7f3d0;font-size:14px;line-height:1.6;">
                Un membre de l'équipe d'administration va vous contacter prochainement sur Discord pour planifier votre intégration.
              </div>
            `,
            footerNote: "Bienvenue dans l'équipe Aetheria RP.",
          }),
        });
        emailSent = true;
      }
    } catch (mailError) {
      console.error('Decision email error:', mailError.message);
      emailNotice = " (décision enregistrée, mais l'envoi de l'e-mail a échoué)";
    }
  }

  let message = 'Modifications enregistrées.';
  if (hasStatusPayload && hasScoresPayload) {
    message = `Évaluation et statut « ${nextStatus} » enregistrés${emailNotice}.`;
  } else if (hasStatusPayload) {
    message =
      nextStatus === 'Refusée'
        ? `Candidature refusée${emailSent ? ' et joueur notifié par e-mail' : emailNotice}.`
        : nextStatus === 'Acceptée'
          ? `Candidature acceptée${emailSent ? ' et joueur notifié par e-mail' : emailNotice}.`
          : 'Statut repassé à « En attente ».';
  } else if (hasScoresPayload) {
    message = `Évaluation enregistrée (${nextTotalScore} / 100).`;
  }

  res.json({ message, application: updated, emailSent });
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
      `SELECT id, user_id, pseudo, email, position, age, discord, has_microphone, was_staff_before,
              rp_seniority, rules_read, availability, experience, conflict_situation,
              impartiality_situation, urgency_situation, why_aetheria, strengths_weaknesses,
              motivation, status, refusal_reason, scores_json, total_score,
              appeal_message, COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply,
              created_at
       FROM applications
       WHERE id = ?`
    )
    .get(id);

  let emailSent = false;
  let emailNotice = '';
  try {
    const formattedReply = escapeHtml(appealReply).replace(/\n/g, '<br />');
    await sendMailFromDb({
      to: existing.email,
      subject: `Aetheria RP — Contestation acceptée (${existing.position})`,
      text: `Bonjour ${existing.pseudo},\n\nBonne nouvelle ! L'équipe d'administration d'Aetheria RP a accepté votre contestation concernant votre candidature #${existing.id} (${existing.position}). Votre dossier a été remis au statut « En attente » pour réévaluation.\n\nMessage de l'équipe :\n${appealReply}\n\nL'équipe Aetheria RP`,
      html: buildEmailLayout({
        title: 'Contestation acceptée',
        intro: `Bonjour ${existing.pseudo}, notre équipe a examiné votre contestation concernant votre candidature #${existing.id} (${existing.position}). Celle-ci a été acceptée et votre dossier est repassé en attente de réévaluation.`,
        bodyHtml: `
          <div style="background-color:#0b1a14;border:1px solid #065f46;border-radius:8px;padding:18px;color:#a7f3d0;font-size:14px;line-height:1.6;margin-bottom:20px;">
            <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#34d399;margin-bottom:8px;">
              Réponse de l'administration
            </div>
            <div>${formattedReply}</div>
          </div>
        `,
        footerNote: 'Vous pouvez consulter le suivi de votre dossier dans votre Espace Joueur (Mon compte).',
      }),
    });
    emailSent = true;
  } catch (mailError) {
    console.error('Accept appeal email error:', mailError.message);
    emailNotice = " (décision enregistrée, mais l'envoi de l'e-mail a échoué)";
  }

  res.json({
    message: emailSent
      ? 'Contestation acceptée, dossier repassé en attente et joueur notifié par e-mail.'
      : `Contestation acceptée et dossier repassé en attente${emailNotice}.`,
    application: updated,
    emailSent,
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
      `SELECT id, user_id, pseudo, email, position, age, discord, has_microphone, was_staff_before,
              rp_seniority, rules_read, availability, experience, conflict_situation,
              impartiality_situation, urgency_situation, why_aetheria, strengths_weaknesses,
              motivation, status, refusal_reason, scores_json, total_score,
              appeal_message, COALESCE(appeal_status, 'none') AS appeal_status, appeal_reply,
              created_at
       FROM applications
       WHERE id = ?`
    )
    .get(id);

  let emailSent = false;
  let emailNotice = '';
  try {
    const formattedReply = escapeHtml(appealReply).replace(/\n/g, '<br />');
    await sendMailFromDb({
      to: existing.email,
      subject: `Aetheria RP — Contestation refusée (${existing.position})`,
      text: `Bonjour ${existing.pseudo},\n\nL'équipe d'administration d'Aetheria RP a examiné votre contestation concernant votre candidature #${existing.id} (${existing.position}). Celle-ci n'a pas été retenue et votre dossier reste définitivement refusé.\n\nMile / Message de l'équipe :\n${appealReply}\n\nL'équipe Aetheria RP`,
      html: buildEmailLayout({
        title: 'Contestation refusée',
        intro: `Bonjour ${existing.pseudo}, notre équipe a examiné votre contestation concernant votre candidature #${existing.id} (${existing.position}). Celle-ci n’a pas été retenue et votre refus est maintenu définitif.`,
        bodyHtml: `
          <div style="background-color:#1a0d10;border:1px solid #7f1d1d;border-radius:8px;padding:18px;margin-bottom:20px;">
            <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#f87171;margin-bottom:8px;">
              Réponse de l'administration
            </div>
            <div style="font-size:14px;line-height:1.6;color:#fecaca;">
              ${formattedReply}
            </div>
          </div>
        `,
        footerNote: 'Vous pouvez consulter le suivi de votre dossier dans votre Espace Joueur (Mon compte).',
      }),
    });
    emailSent = true;
  } catch (mailError) {
    console.error('Reject appeal email error:', mailError.message);
    emailNotice = " (décision enregistrée, mais l'envoi de l'e-mail a échoué)";
  }

  res.json({
    message: emailSent
      ? 'Contestation refusée, statut maintenu à Refusée et joueur notifié par e-mail.'
      : `Contestation refusée et statut maintenu à Refusée${emailNotice}.`,
    application: updated,
    emailSent,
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

function listAllContactsHandler(_req, res) {
  const rows = db
    .prepare(
      `SELECT id, name, email, category, subject, message, status, admin_reply, replied_at, created_at
       FROM contact_messages
       ORDER BY datetime(created_at) DESC, id DESC`
    )
    .all();
  res.json({ contacts: rows });
}

async function replyContactHandler(req, res) {
  try {
    const id = Number(req.params.id);
    const replyMessage =
      typeof req.body?.replyMessage === 'string' ? req.body.replyMessage.trim() : '';

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Identifiant de message invalide.' });
    }
    if (replyMessage.length < 5 || replyMessage.length > 5000) {
      return res.status(400).json({ error: 'La réponse doit contenir au moins 5 caractères.' });
    }

    const contact = db.prepare('SELECT * FROM contact_messages WHERE id = ?').get(id);
    if (!contact) {
      return res.status(404).json({ error: 'Message introuvable.' });
    }

    const formattedBody = escapeHtml(replyMessage).replace(/\n/g, '<br />');
    await sendMailFromDb({
      to: contact.email,
      subject: `Re: [Aetheria RP] ${contact.subject}`,
      text: `Bonjour ${contact.name},\n\n${replyMessage}\n\n---\nVotre message initial (${contact.category}) :\n${contact.message}\n\nCordialement,\nL'administration Aetheria RP`,
      html: buildEmailLayout({
        title: `Réponse à votre demande : ${contact.subject}`,
        intro: `Bonjour ${contact.name}, notre équipe a traité votre message concernant « ${contact.category} » :`,
        bodyHtml: `
          <div style="background-color:#0f0f14;border:1px solid #262633;border-radius:8px;padding:18px;color:#f4f4f7;font-size:15px;line-height:1.6;margin-bottom:20px;">
            ${formattedBody}
          </div>
          <div style="font-size:13px;color:#8e8ea3;padding-top:12px;border-top:1px solid #262633;">
            <strong>Votre message initial :</strong><br />
            ${escapeHtml(contact.message).replace(/\n/g, '<br />')}
          </div>
        `,
        footerNote: "Cet e-mail vous a été envoyé depuis l'administration d'Aetheria RP.",
      }),
    });

    db.prepare(
      `UPDATE contact_messages
       SET status = 'Répondu', admin_reply = ?, replied_at = datetime('now')
       WHERE id = ?`
    ).run(replyMessage, id);

    const updated = db.prepare('SELECT * FROM contact_messages WHERE id = ?').get(id);
    res.json({ message: 'Réponse envoyée par e-mail avec succès.', contact: updated });
  } catch (error) {
    console.error('Admin reply error:', error.message);
    res.status(500).json({ error: "Impossible d'envoyer la réponse par e-mail via le SMTP." });
  }
}

function deleteContactHandler(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant invalide.' });
  }
  const info = db.prepare('DELETE FROM contact_messages WHERE id = ?').run(id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Message introuvable.' });
  }
  res.json({ message: 'Message supprimé.' });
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

app.get('/api/contact-messages', requireAdmin, listAllContactsHandler);
app.post('/api/contact-messages/:id/reply', requireAdmin, replyContactHandler);
app.delete('/api/contact-messages/:id', requireAdmin, deleteContactHandler);

app.get('/api/admin/contacts', requireAdmin, listAllContactsHandler);
app.post('/api/admin/contacts/:id/reply', requireAdmin, replyContactHandler);
app.delete('/api/admin/contacts/:id', requireAdmin, deleteContactHandler);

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
  console.log(`Aetheria RP backend listening on http://localhost:${PORT}`);
});
