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
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

// --- SQLite Initialization (100% Pure SQLite, No ORM) ---
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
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
    availability TEXT,
    experience TEXT,
    motivation TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'En attente',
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
`);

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

function signToken(payload) {
  const fullPayload = {
    ...payload,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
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
    <div style="background-color:#0f0f14;color:#f4f4f7;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;padding:32px 16px;">
      <div style="max-width:560px;margin:0 auto;background-color:#16161e;border:1px solid #262633;border-radius:12px;padding:32px;">
        <div style="font-size:18px;font-weight:700;color:#2dd4bf;letter-spacing:0.02em;margin-bottom:20px;">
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
            ? `<div style="background-color:#0f0f14;border:1px solid #2dd4bf;border-radius:8px;padding:18px;text-align:center;margin-bottom:24px;">
                 <span style="font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:0.22em;color:#2dd4bf;">${escapeHtml(code)}</span>
               </div>`
            : ''
        }
        ${bodyHtml || ''}
        <p style="font-size:13px;line-height:1.5;color:#8e8ea3;margin:20px 0 0 0;border-top:1px solid #262633;padding-top:16px;">
          ${escapeHtml(footerNote)}
        </p>
      </div>
    </div>
  `;
}

// --- Express App & Middlewares ---
const app = express();
app.use(express.json({ limit: '1mb' }));

function extractBearer(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

function requireUser(req, res, next) {
  const token = extractBearer(req);
  const decoded = verifyToken(token);
  if (!decoded || decoded.role !== 'user') {
    return res.status(401).json({ error: 'Authentification requise.' });
  }
  const user = db
    .prepare('SELECT id, pseudo, email, is_verified, created_at FROM users WHERE id = ?')
    .get(decoded.sub);
  if (!user || !user.is_verified) {
    return res.status(401).json({ error: 'Session invalide ou compte non vérifié.' });
  }
  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  const token = extractBearer(req);
  const decoded = verifyToken(token);
  if (!decoded || decoded.role !== 'admin') {
    return res.status(401).json({ error: 'Accès administrateur requis.' });
  }
  const admin = db.prepare('SELECT id, email, created_at FROM admins WHERE id = ?').get(decoded.sub);
  if (!admin) {
    return res.status(401).json({ error: 'Compte administrateur invalide.' });
  }
  req.admin = admin;
  next();
}

// --- Recruitment Offers Catalog ---
const RECRUITMENT_OFFERS = [
  {
    id: 'moderateur',
    title: 'Modérateur',
    department: 'Équipe Modération',
    commitment: '12h / semaine minimum',
    slots: '3 postes ouverts',
    summary:
      "Garantissez la qualité du jeu de rôle en accompagnant la communauté, en arbitrant les tickets et en veillant au respect du règlement d'Aetheria RP.",
    requirements: [
      'Âge minimum de 18 ans et excellente maîtrise du français écrit et oral',
      'Expérience confirmée sur serveur Roleplay sérieux (FiveM / GTA RP)',
      'Impartialité, sang-froid et pédagogie lors de la résolution de conflits',
      'Disponibilité régulière en soirée et le week-end',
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
app.post('/api/auth/register', async (req, res) => {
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

    const existing = db.prepare('SELECT id, is_verified FROM users WHERE email = ?').get(email);
    if (existing && existing.is_verified === 1) {
      return res.status(409).json({ error: 'Un compte vérifié existe déjà avec cette adresse e-mail.' });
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

    res.status(201).json({
      message: 'Compte créé. Un code de vérification à 6 chiffres vient d’être envoyé par e-mail.',
      email,
    });
  } catch (error) {
    console.error('Register error:', error.message);
    res.status(500).json({
      error: "Impossible d'envoyer l'e-mail de vérification. Vérifiez l'adresse ou réessayez plus tard.",
    });
  }
});

app.post('/api/auth/verify', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

  if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'E-mail ou code à 6 chiffres invalide.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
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

  const token = signToken({ sub: user.id, role: 'user', email: user.email });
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

app.post('/api/auth/resend-code', async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Adresse e-mail invalide.' });
    }

    const user = db.prepare('SELECT id, pseudo, email, is_verified FROM users WHERE email = ?').get(email);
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

app.post('/api/auth/login', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email) || !password) {
    return res.status(400).json({ error: 'Veuillez renseigner votre e-mail et votre mot de passe.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Identifiants incorrects.' });
  }

  if (user.is_verified !== 1) {
    return res.status(403).json({
      error: "Votre compte n'est pas encore vérifié. Veuillez entrer le code à 6 chiffres envoyé par e-mail.",
      needsVerification: true,
      email: user.email,
    });
  }

  const token = signToken({ sub: user.id, role: 'user', email: user.email });
  res.json({
    token,
    user: {
      id: user.id,
      pseudo: user.pseudo,
      email: user.email,
      created_at: user.created_at,
    },
  });
});

app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Adresse e-mail invalide.' });
    }

    const user = db
      .prepare('SELECT id, pseudo, email, is_verified FROM users WHERE email = ?')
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

app.post('/api/auth/reset-password', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'E-mail ou code à 6 chiffres invalide.' });
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ? AND is_verified = 1').get(email);
  if (!user || !user.reset_code || user.reset_code !== code) {
    return res.status(400).json({ error: 'Code de réinitialisation invalide.' });
  }
  if (!user.reset_expires_at || user.reset_expires_at < Date.now()) {
    return res.status(400).json({ error: 'Ce code a expiré (validité 20 min). Veuillez en demander un nouveau.' });
  }

  db.prepare(
    'UPDATE users SET password_hash = ?, reset_code = NULL, reset_expires_at = NULL WHERE id = ?'
  ).run(hashPassword(newPassword), user.id);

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
  const rows = db
    .prepare(
      `SELECT id, user_id, pseudo, email, position, age, discord, availability, experience, motivation, status, created_at
       FROM applications
       WHERE user_id = ?
       ORDER BY datetime(created_at) DESC, id DESC`
    )
    .all(req.user.id);
  res.json({ applications: rows });
});

app.post('/api/applications', requireUser, (req, res) => {
  const position = typeof req.body?.position === 'string' ? req.body.position.trim() : '';
  const ageRaw = req.body?.age;
  const age = ageRaw !== undefined && ageRaw !== '' ? Number(ageRaw) : null;
  const discord = typeof req.body?.discord === 'string' ? req.body.discord.trim() : '';
  const availability = typeof req.body?.availability === 'string' ? req.body.availability.trim() : '';
  const experience = typeof req.body?.experience === 'string' ? req.body.experience.trim() : '';
  const motivation = typeof req.body?.motivation === 'string' ? req.body.motivation.trim() : '';

  if (!position || position.length > 80) {
    return res.status(400).json({ error: 'Veuillez sélectionner un poste valide.' });
  }
  if (age !== null && (!Number.isInteger(age) || age < 13 || age > 99)) {
    return res.status(400).json({ error: 'Âge invalide.' });
  }
  if (!discord || discord.length < 2 || discord.length > 64) {
    return res.status(400).json({ error: 'Veuillez indiquer votre identifiant Discord.' });
  }
  if (!motivation || motivation.length < 20 || motivation.length > 4000) {
    return res.status(400).json({ error: 'Votre lettre de motivation doit contenir au moins 20 caractères.' });
  }

  const result = db
    .prepare(
      `INSERT INTO applications (user_id, pseudo, email, position, age, discord, availability, experience, motivation, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'En attente')`
    )
    .run(
      req.user.id,
      req.user.pseudo,
      req.user.email,
      position,
      age,
      discord,
      availability.slice(0, 300),
      experience.slice(0, 2000),
      motivation
    );

  const created = db
    .prepare('SELECT * FROM applications WHERE id = ?')
    .get(result.lastInsertRowid);

  res.status(201).json({
    message: 'Votre candidature a bien été enregistrée.',
    application: created,
  });
});

// --- Contact Route ---
app.post('/api/contact', (req, res) => {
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

// --- Admin Authentication & Management Routes ---
app.post('/api/admin/login', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email) || !password) {
    return res.status(400).json({ error: 'Veuillez saisir votre e-mail et mot de passe administrateur.' });
  }

  const admin = db.prepare('SELECT * FROM admins WHERE email = ?').get(email);
  if (!admin || !verifyPassword(password, admin.password_hash)) {
    return res.status(401).json({ error: 'Identifiants administrateur invalides.' });
  }

  const token = signToken({ sub: admin.id, role: 'admin', email: admin.email });
  res.json({
    token,
    admin: { id: admin.id, email: admin.email },
  });
});

app.get('/api/admin/me', requireAdmin, (req, res) => {
  res.json({ admin: req.admin });
});

app.get('/api/admin/applications', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, user_id, pseudo, email, position, age, discord, availability, experience, motivation, status, created_at
       FROM applications
       ORDER BY datetime(created_at) DESC, id DESC`
    )
    .all();
  res.json({ applications: rows });
});

app.patch('/api/admin/applications/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
  const allowedStatuses = ['En attente', 'Acceptée', 'Refusée'];

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant de candidature invalide.' });
  }
  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ error: 'Statut non autorisé.' });
  }

  const info = db.prepare('UPDATE applications SET status = ? WHERE id = ?').run(status, id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Candidature introuvable.' });
  }

  const updated = db.prepare('SELECT * FROM applications WHERE id = ?').get(id);
  res.json({ message: 'Statut mis à jour.', application: updated });
});

app.delete('/api/admin/applications/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant invalide.' });
  }
  const info = db.prepare('DELETE FROM applications WHERE id = ?').run(id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Candidature introuvable.' });
  }
  res.json({ message: 'Candidature supprimée.' });
});

app.get('/api/admin/contacts', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, name, email, category, subject, message, status, admin_reply, replied_at, created_at
       FROM contact_messages
       ORDER BY datetime(created_at) DESC, id DESC`
    )
    .all();
  res.json({ contacts: rows });
});

app.post('/api/admin/contacts/:id/reply', requireAdmin, async (req, res) => {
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
});

app.delete('/api/admin/contacts/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Identifiant invalide.' });
  }
  const info = db.prepare('DELETE FROM contact_messages WHERE id = ?').run(id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Message introuvable.' });
  }
  res.json({ message: 'Message supprimé.' });
});

// --- Serve Built Frontend in Production ---
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Aetheria RP backend listening on http://localhost:${PORT}`);
});
