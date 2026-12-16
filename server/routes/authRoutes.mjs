import express from 'express';
import crypto from 'node:crypto';
import {
  queryAll,
  queryOne,
  execSql,
  withTransaction,
  toMysqlDatetime,
} from '../db.mjs';
import {
  asyncHandler,
  hashPassword,
  verifyPassword,
  generateRecoveryKey,
  hashRecoveryKey,
  verifyRecoveryKey,
  generateSixDigitCode,
  isValidEmail,
  createSession,
  deleteSession,
  authRateLimiter,
  emailRateLimiter,
  sendMailFromDb,
  buildEmailLayout,
  getUserRowById,
  buildUserProfile,
  buildAdminProfile,
  getActiveStaffSuspension,
  requireUser,
  requireNotSuspended,
  requireAdmin,
  syncExpiredUserWarnings,
  syncUserSuspensionExpiry,
  listBadgesStatusForUser,
  getBadgeEvaluationContextForUser,
  evaluateBadgeEligibilityWithContext,
  sendDiscordWebhook,
  recordAdminLog,
} from '../helpers.mjs';

const router = express.Router();

function computeSuspensionUntilMysql(durationKey) {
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
  return toMysqlDatetime(Date.now() + delta);
}

// --- Player Authentication Routes ---
router.post(
  '/api/auth/register',
  emailRateLimiter,
  asyncHandler(async (req, res) => {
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

      const existing = await queryOne(
        'SELECT id, is_verified FROM users WHERE LOWER(email) = ?',
        [email]
      );
      if (existing && Number(existing.is_verified) === 1) {
        return res.status(400).json({ error: 'Cet e-mail est déjà utilisé par un compte vérifié.' });
      }

      const code = generateSixDigitCode();
      const expiresAt = Date.now() + 20 * 60 * 1000;
      const passwordHash = hashPassword(password);

      if (existing) {
        await execSql(
          `UPDATE users
           SET pseudo = ?, password_hash = ?, role_id = 'membre', verification_code = ?, verification_expires_at = ?
           WHERE id = ?`,
          [pseudo, passwordHash, code, expiresAt, existing.id]
        );
      } else {
        await execSql(
          `INSERT INTO users (pseudo, email, password_hash, role_id, is_verified, verification_code, verification_expires_at)
           VALUES (?, ?, ?, 'membre', 0, ?, ?)`,
          [pseudo, email, passwordHash, code, expiresAt]
        );
      }

      await sendMailFromDb({
        to: email,
        subject: 'Nocturna — Code de vérification de votre compte',
        text: `Bonjour ${pseudo},\n\nVotre code de vérification Nocturna est : ${code}\nCe code est valable pendant 20 minutes.\n\nL'équipe Nocturna`,
        html: buildEmailLayout({
          title: 'Vérifiez votre adresse e-mail',
          intro: `Bienvenue sur Nocturna, ${pseudo}. Saisissez le code à 6 chiffres ci-dessous pour activer votre Espace Membre :`,
          code,
          footerNote:
            'Ce code est valable pendant 20 minutes. Si vous n’êtes pas à l’origine de cette inscription, vous pouvez ignorer cet e-mail.',
        }),
      });

      res.status(existing ? 200 : 201).json({
        message: existing
          ? 'Ce compte existe déjà mais n’est pas encore vérifié. Un nouveau code à 6 chiffres vient d’être envoyé par e-mail.'
          : 'Compte créé. Un code de vérification à 6 chiffres vient d’être envoyé par e-mail.',
        email,
      });
    } catch (error) {
      if (error && error.code === 'ER_DUP_ENTRY') {
        return res.status(400).json({ error: 'Cet e-mail est déjà utilisé par un compte vérifié.' });
      }
      console.error('Register error:', error?.message || error);
      res.status(500).json({
        error: "Impossible d'envoyer l'e-mail de vérification. Vérifiez l'adresse ou réessayez plus tard.",
      });
    }
  })
);

router.post(
  '/api/auth/verify',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

    if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'E-mail ou code à 6 chiffres invalide.' });
    }

    const user = await queryOne('SELECT * FROM users WHERE LOWER(email) = ?', [email]);
    if (!user) {
      return res.status(404).json({ error: 'Aucun compte trouvé pour cette adresse e-mail.' });
    }
    if (Number(user.is_verified) === 1) {
      return res.status(400).json({ error: 'Ce compte est déjà vérifié. Vous pouvez vous connecter.' });
    }
    if (!user.verification_code || user.verification_code !== code) {
      return res.status(400).json({ error: 'Code de vérification incorrect.' });
    }
    if (!user.verification_expires_at || Number(user.verification_expires_at) < Date.now()) {
      return res.status(400).json({ error: 'Ce code a expiré (validité 20 min). Demandez un nouveau code.' });
    }

    await execSql(
      `UPDATE users
       SET is_verified = 1, verification_code = NULL, verification_expires_at = NULL
       WHERE id = ?`,
      [user.id]
    );

    const token = await createSession(user.id, 'user');
    const freshUser = await getUserRowById(user.id);
    res.json({
      message: 'Compte vérifié avec succès.',
      token,
      user: await buildUserProfile(freshUser || user),
    });
  })
);

router.post(
  '/api/auth/resend-code',
  emailRateLimiter,
  asyncHandler(async (req, res) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      if (!isValidEmail(email)) {
        return res.status(400).json({ error: 'Adresse e-mail invalide.' });
      }

      const user = await queryOne(
        'SELECT id, pseudo, email, is_verified FROM users WHERE LOWER(email) = ?',
        [email]
      );
      if (!user) {
        return res.status(404).json({ error: 'Aucun compte associé à cette adresse e-mail.' });
      }
      if (Number(user.is_verified) === 1) {
        return res.status(400).json({ error: 'Ce compte est déjà vérifié.' });
      }

      const code = generateSixDigitCode();
      const expiresAt = Date.now() + 20 * 60 * 1000;
      await execSql(
        'UPDATE users SET verification_code = ?, verification_expires_at = ? WHERE id = ?',
        [code, expiresAt, user.id]
      );

      await sendMailFromDb({
        to: user.email,
        subject: 'Nocturna — Nouveau code de vérification',
        text: `Bonjour ${user.pseudo},\n\nVoici votre nouveau code de vérification Nocturna : ${code}\nCe code est valable pendant 20 minutes.\n\nL'équipe Nocturna`,
        html: buildEmailLayout({
          title: 'Nouveau code de vérification',
          intro: `Bonjour ${user.pseudo}, voici votre nouveau code à 6 chiffres pour finaliser la création de votre compte :`,
          code,
          footerNote: 'Ce code est valable pendant 20 minutes.',
        }),
      });

      res.json({ message: 'Un nouveau code de vérification a été envoyé à votre adresse e-mail.' });
    } catch (error) {
      console.error('Resend code error:', error?.message || error);
      res.status(500).json({ error: "Erreur lors de l'envoi du nouveau code par e-mail." });
    }
  })
);

async function handleUserLogin(req, res) {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email) || !password) {
    return res.status(400).json({ error: 'Veuillez renseigner votre e-mail et votre mot de passe.' });
  }

  const user = await queryOne('SELECT * FROM users WHERE LOWER(email) = ?', [email]);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Identifiants incorrects.' });
  }

  if (Number(user.is_verified) !== 1) {
    const code = generateSixDigitCode();
    const expiresAt = Date.now() + 20 * 60 * 1000;
    await execSql(
      'UPDATE users SET verification_code = ?, verification_expires_at = ? WHERE id = ?',
      [code, expiresAt, user.id]
    );

    let emailSent = true;
    try {
      await sendMailFromDb({
        to: user.email,
        subject: 'Nocturna — Code de vérification de votre compte',
        text: `Bonjour ${user.pseudo},\n\nVotre code de vérification Nocturna est : ${code}\nCe code est valable pendant 20 minutes.\n\nL'équipe Nocturna`,
        html: buildEmailLayout({
          title: 'Vérifiez votre adresse e-mail',
          intro: `Bonjour ${user.pseudo}, saisissez ce nouveau code à 6 chiffres pour activer votre Espace Membre :`,
          code,
          footerNote: 'Ce code est valable pendant 20 minutes.',
        }),
      });
    } catch (mailError) {
      emailSent = false;
      console.error('Login verification mail error:', mailError?.message || mailError);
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

  if (Number(user.two_factor_enabled) === 1) {
    const code = generateSixDigitCode();
    const expiresAt = Date.now() + 10 * 60 * 1000;
    const pendingToken = crypto.randomBytes(32).toString('hex');
    await execSql(
      `UPDATE users
       SET two_factor_code = ?, two_factor_expires_at = ?, two_factor_pending_token = ?, two_factor_attempts = 0
       WHERE id = ?`,
      [code, expiresAt, pendingToken, user.id]
    );

    try {
      await sendMailFromDb({
        to: user.email,
        subject: 'Nocturna — Code de connexion (2FA)',
        text: `Bonjour ${user.pseudo},\n\nVotre code de sécurité à 2 facteurs pour vous connecter est : ${code}\nCe code est valable pendant 10 minutes.\n\nSi vous n'êtes pas à l'origine de cette connexion, changez immédiatement votre mot de passe.\nL'équipe Nocturna`,
        html: buildEmailLayout({
          title: 'Code d’authentification à deux facteurs',
          intro: `Bonjour ${user.pseudo}, saisissez ce code à 6 chiffres pour finaliser la connexion à votre Espace Membre :`,
          code,
          footerNote:
            'Ce code est valable 10 minutes. Si vous n’êtes pas à l’origine de cette tentative, sécurisez votre mot de passe immédiatement.',
        }),
      });
    } catch (mailError) {
      await execSql(
        'UPDATE users SET two_factor_code = NULL, two_factor_expires_at = NULL, two_factor_pending_token = NULL, two_factor_attempts = 0 WHERE id = ?',
        [user.id]
      );
      console.error('2FA login mail error:', mailError?.message || mailError);
      return res.status(500).json({
        error: "Impossible d'envoyer votre code 2FA par e-mail pour le moment. Réessayez dans quelques instants.",
      });
    }

    return res.json({
      requiresTwoFactor: true,
      twoFactorToken: pendingToken,
      email: user.email,
      message: `Un code de sécurité à 6 chiffres vient d'être envoyé à ${user.email}.`,
    });
  }

  const token = await createSession(user.id, 'user');
  return res.json({
    token,
    user: await buildUserProfile(user),
  });
}

async function handleAdminLogin(req, res) {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email) || !password) {
    return res.status(400).json({ error: 'Veuillez saisir votre e-mail et mot de passe administrateur.' });
  }

  const admin = await queryOne('SELECT * FROM admins WHERE LOWER(email) = ?', [email]);
  if (!admin || !verifyPassword(password, admin.password_hash)) {
    return res.status(401).json({ error: 'Identifiants administrateur invalides.' });
  }

  const activeSuspension = await getActiveStaffSuspension(admin.id);
  if (activeSuspension) {
    return res.status(403).json({
      error: `Votre accès staff est actuellement suspendu (${activeSuspension.reason}).`,
    });
  }

  const token = await createSession(admin.id, 'admin');
  return res.json({
    token,
    admin: await buildAdminProfile(admin),
  });
}

router.post('/api/auth/login', authRateLimiter, asyncHandler(handleUserLogin));

router.post(
  '/api/auth/login-2fa',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const twoFactorToken =
      typeof req.body?.twoFactorToken === 'string' ? req.body.twoFactorToken.trim() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

    if (!/^[a-f0-9]{64}$/i.test(twoFactorToken) || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Session 2FA ou code à 6 chiffres invalide.' });
    }

    const user = await queryOne(
      'SELECT * FROM users WHERE two_factor_pending_token = ? AND is_verified = 1',
      [twoFactorToken]
    );
    if (!user || Number(user.two_factor_enabled) !== 1) {
      return res
        .status(401)
        .json({ error: 'Session de vérification 2FA expirée ou introuvable. Reconnectez-vous.' });
    }
    if (!user.two_factor_expires_at || Number(user.two_factor_expires_at) < Date.now()) {
      await execSql(
        'UPDATE users SET two_factor_code = NULL, two_factor_expires_at = NULL, two_factor_pending_token = NULL, two_factor_attempts = 0 WHERE id = ?',
        [user.id]
      );
      return res.status(401).json({ error: 'Ce code 2FA a expiré (10 min). Veuillez vous reconnecter.' });
    }

    const currentAttempts = Number(user.two_factor_attempts || 0);
    if (currentAttempts >= 5) {
      await execSql(
        'UPDATE users SET two_factor_code = NULL, two_factor_expires_at = NULL, two_factor_pending_token = NULL, two_factor_attempts = 0 WHERE id = ?',
        [user.id]
      );
      return res.status(429).json({
        error: 'Trop de codes incorrects. Veuillez recommencer votre connexion.',
      });
    }

    if (!user.two_factor_code || user.two_factor_code !== code) {
      const nextAttempts = currentAttempts + 1;
      if (nextAttempts >= 5) {
        await execSql(
          'UPDATE users SET two_factor_code = NULL, two_factor_expires_at = NULL, two_factor_pending_token = NULL, two_factor_attempts = 0 WHERE id = ?',
          [user.id]
        );
        return res.status(429).json({
          error: 'Code incorrect (5 essais maximum dépassés). Veuillez vous reconnecter.',
        });
      }
      await execSql('UPDATE users SET two_factor_attempts = ? WHERE id = ?', [nextAttempts, user.id]);
      return res.status(400).json({
        error: `Code 2FA incorrect (${5 - nextAttempts} tentative${5 - nextAttempts > 1 ? 's' : ''} restante${5 - nextAttempts > 1 ? 's' : ''}).`,
      });
    }

    await execSql(
      'UPDATE users SET two_factor_code = NULL, two_factor_expires_at = NULL, two_factor_pending_token = NULL, two_factor_attempts = 0 WHERE id = ?',
      [user.id]
    );

    const token = await createSession(user.id, 'user');
    const fresh = (await getUserRowById(user.id)) || user;
    res.json({
      token,
      user: await buildUserProfile(fresh),
    });
  })
);

router.post(
  '/api/auth/resend-2fa-code',
  emailRateLimiter,
  asyncHandler(async (req, res) => {
    try {
      const twoFactorToken =
        typeof req.body?.twoFactorToken === 'string' ? req.body.twoFactorToken.trim() : '';
      if (!/^[a-f0-9]{64}$/i.test(twoFactorToken)) {
        return res.status(400).json({ error: 'Jeton de vérification 2FA invalide.' });
      }
      const user = await queryOne(
        'SELECT id, pseudo, email, two_factor_enabled FROM users WHERE two_factor_pending_token = ? AND is_verified = 1',
        [twoFactorToken]
      );
      if (!user || Number(user.two_factor_enabled) !== 1) {
        return res.status(401).json({ error: 'Session 2FA expirée. Veuillez vous reconnecter.' });
      }

      const code = generateSixDigitCode();
      const expiresAt = Date.now() + 10 * 60 * 1000;
      await execSql(
        'UPDATE users SET two_factor_code = ?, two_factor_expires_at = ?, two_factor_attempts = 0 WHERE id = ?',
        [code, expiresAt, user.id]
      );

      await sendMailFromDb({
        to: user.email,
        subject: 'Nocturna — Nouveau code 2FA',
        text: `Bonjour ${user.pseudo},\n\nVoici votre nouveau code de connexion à deux facteurs : ${code}\nCe code est valable pendant 10 minutes.\n\nL'équipe Nocturna`,
        html: buildEmailLayout({
          title: 'Nouveau code de sécurité (2FA)',
          intro: `Bonjour ${user.pseudo}, utilisez ce nouveau code à 6 chiffres pour valider votre connexion :`,
          code,
          footerNote: 'Ce code est valable 10 minutes.',
        }),
      });

      res.json({ message: 'Un nouveau code de sécurité à 6 chiffres vient d’être envoyé par e-mail.' });
    } catch (error) {
      console.error('Resend 2FA code error:', error?.message || error);
      res.status(500).json({ error: "Impossible d'envoyer un nouveau code par e-mail." });
    }
  })
);

router.post(
  '/api/login',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    if (req.body?.role === 'admin') {
      return handleAdminLogin(req, res);
    }
    return handleUserLogin(req, res);
  })
);

const handleLogout = asyncHandler(async (req, res) => {
  const auth = req.headers.authorization;
  const token = auth && auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
  if (token) {
    await deleteSession(token);
  }
  res.json({ ok: true, message: 'Déconnexion réussie.' });
});

router.post('/api/logout', handleLogout);
router.post('/api/auth/logout', handleLogout);
router.post('/api/admin/logout', handleLogout);

router.post(
  '/api/auth/forgot-password',
  emailRateLimiter,
  asyncHandler(async (req, res) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      if (!isValidEmail(email)) {
        return res.status(400).json({ error: 'Adresse e-mail invalide.' });
      }

      const user = await queryOne(
        'SELECT id, pseudo, email, is_verified FROM users WHERE LOWER(email) = ?',
        [email]
      );

      if (user && Number(user.is_verified) === 1) {
        const code = generateSixDigitCode();
        const expiresAt = Date.now() + 20 * 60 * 1000;
        await execSql('UPDATE users SET reset_code = ?, reset_expires_at = ? WHERE id = ?', [
          code,
          expiresAt,
          user.id,
        ]);

        await sendMailFromDb({
          to: user.email,
          subject: 'Nocturna — Réinitialisation de votre mot de passe',
          text: `Bonjour ${user.pseudo},\n\nVotre code de réinitialisation de mot de passe est : ${code}\nCe code est valable pendant 20 minutes.\n\nL'équipe Nocturna`,
          html: buildEmailLayout({
            title: 'Réinitialisation de mot de passe',
            intro: `Bonjour ${user.pseudo}, utilisez le code à 6 chiffres ci-dessous pour définir un nouveau mot de passe sur Nocturna :`,
            code,
            footerNote:
              "Ce code expire dans 20 minutes. Si vous n'avez pas demandé cette réinitialisation, ignorez simplement cet e-mail.",
          }),
        });
      }

      res.json({
        message: 'Si un compte vérifié correspond à cet e-mail, un code à 6 chiffres vient d’être envoyé.',
      });
    } catch (error) {
      console.error('Forgot password error:', error?.message || error);
      res.status(500).json({ error: "Impossible d'envoyer l'e-mail de réinitialisation." });
    }
  })
);

router.post(
  '/api/auth/reset-password',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'E-mail ou code à 6 chiffres invalide.' });
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' });
    }

    const user = await queryOne(
      'SELECT * FROM users WHERE LOWER(email) = ? AND is_verified = 1',
      [email]
    );
    if (!user || !user.reset_code || user.reset_code !== code) {
      return res.status(400).json({ error: 'Code de réinitialisation invalide.' });
    }
    if (!user.reset_expires_at || Number(user.reset_expires_at) < Date.now()) {
      return res.status(400).json({ error: 'Ce code a expiré (validité 20 min). Veuillez en demander un nouveau.' });
    }

    await execSql(
      'UPDATE users SET password_hash = ?, reset_code = NULL, reset_expires_at = NULL WHERE id = ?',
      [hashPassword(newPassword), user.id]
    );
    await execSql("DELETE FROM sessions WHERE user_id = ? AND role = 'user'", [user.id]);

    res.json({ message: 'Votre mot de passe a été réinitialisé. Vous pouvez maintenant vous connecter.' });
  })
);

// --- Player Recovery Key Reset & Regeneration ---
router.post(
  '/api/auth/recovery-key/reset',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const recoveryKey = typeof req.body?.recoveryKey === 'string' ? req.body.recoveryKey.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!isValidEmail(email) || !recoveryKey) {
      return res
        .status(400)
        .json({ error: 'Veuillez renseigner votre adresse e-mail et votre clé de sécurité.' });
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' });
    }

    const user = await queryOne(
      'SELECT id, recovery_key_hash, is_verified FROM users WHERE LOWER(email) = ?',
      [email]
    );
    if (
      !user ||
      Number(user.is_verified) !== 1 ||
      !user.recovery_key_hash ||
      !verifyRecoveryKey(recoveryKey, user.recovery_key_hash)
    ) {
      return res.status(401).json({
        error: 'E-mail ou clé de sécurité secrète invalide.',
      });
    }

    await execSql(
      'UPDATE users SET password_hash = ?, reset_code = NULL, reset_expires_at = NULL WHERE id = ?',
      [hashPassword(newPassword), user.id]
    );
    await execSql("DELETE FROM sessions WHERE user_id = ? AND role = 'user'", [user.id]);

    res.json({
      message:
        'Mot de passe réinitialisé grâce à votre clé de sécurité. Vous pouvez maintenant vous connecter.',
    });
  })
);

router.post(
  '/api/me/recovery-key/regenerate',
  requireUser,
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const fullUser = await queryOne('SELECT id, password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!fullUser || !currentPassword || !verifyPassword(currentPassword, fullUser.password_hash)) {
      return res.status(400).json({ error: 'Mot de passe actuel incorrect.' });
    }

    const rawKey = generateRecoveryKey();
    const keyHash = hashRecoveryKey(rawKey);
    await execSql(
      'UPDATE users SET recovery_key_hash = ?, recovery_key_updated_at = UTC_TIMESTAMP() WHERE id = ?',
      [keyHash, req.user.id]
    );

    const updated = await getUserRowById(req.user.id);
    res.json({
      message:
        'Nouvelle clé de sécurité générée. Conservez-la précieusement : elle ne sera plus réaffichée.',
      recovery_key: rawKey,
      user: await buildUserProfile(updated, true),
    });
  })
);

// --- Authenticated Player Routes ---
router.get('/api/me', requireUser, (req, res) => {
  res.json({ user: req.user });
});

router.patch(
  '/api/me',
  requireUser,
  requireNotSuspended,
  asyncHandler(async (req, res) => {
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
      const fullUser = await queryOne('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
      if (!currentPassword || !verifyPassword(currentPassword, fullUser.password_hash)) {
        return res.status(400).json({ error: 'Le mot de passe actuel est incorrect.' });
      }
      await execSql('UPDATE users SET pseudo = ?, password_hash = ? WHERE id = ?', [
        pseudo,
        hashPassword(newPassword),
        req.user.id,
      ]);
    } else {
      await execSql('UPDATE users SET pseudo = ? WHERE id = ?', [pseudo, req.user.id]);
    }

    const updated = await getUserRowById(req.user.id);
    res.json({ message: 'Paramètres mis à jour avec succès.', user: await buildUserProfile(updated) });
  })
);

router.post(
  '/api/me/2fa/start-enable',
  requireUser,
  requireNotSuspended,
  emailRateLimiter,
  asyncHandler(async (req, res) => {
    try {
      const currentPassword =
        typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const fullUser = await queryOne(
        'SELECT id, pseudo, email, password_hash, two_factor_enabled FROM users WHERE id = ?',
        [req.user.id]
      );

      if (!fullUser || !currentPassword || !verifyPassword(currentPassword, fullUser.password_hash)) {
        return res.status(400).json({ error: 'Mot de passe actuel incorrect.' });
      }
      if (Number(fullUser.two_factor_enabled) === 1) {
        return res.status(400).json({ error: 'La double authentification (2FA) est déjà activée.' });
      }

      const code = generateSixDigitCode();
      const expiresAt = Date.now() + 10 * 60 * 1000;
      await execSql(
        `UPDATE users
         SET two_factor_code = ?, two_factor_expires_at = ?, two_factor_pending_token = NULL, two_factor_attempts = 0
         WHERE id = ?`,
        [code, expiresAt, fullUser.id]
      );

      await sendMailFromDb({
        to: fullUser.email,
        subject: 'Nocturna — Activation de la double authentification (2FA)',
        text: `Bonjour ${fullUser.pseudo},\n\nVoici votre code de confirmation pour activer l'authentification à deux facteurs par e-mail : ${code}\nCe code est valable pendant 10 minutes.\n\nL'équipe Nocturna`,
        html: buildEmailLayout({
          title: 'Activer la double authentification (2FA)',
          intro: `Bonjour ${fullUser.pseudo}, saisissez ce code à 6 chiffres dans votre Espace Membre pour activer la 2FA par e-mail sur votre compte :`,
          code,
          footerNote: 'Ce code est valable 10 minutes.',
        }),
      });

      res.json({
        message: `Un code de confirmation à 6 chiffres a été envoyé à ${fullUser.email}.`,
      });
    } catch (error) {
      await execSql(
        'UPDATE users SET two_factor_code = NULL, two_factor_expires_at = NULL, two_factor_attempts = 0 WHERE id = ?',
        [req.user.id]
      );
      console.error('Start 2FA enable error:', error?.message || error);
      res.status(500).json({
        error: "Impossible d'envoyer l'e-mail de confirmation 2FA. Vérifiez votre messagerie et réessayez.",
      });
    }
  })
);

router.post(
  '/api/me/2fa/confirm-enable',
  requireUser,
  requireNotSuspended,
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Veuillez saisir un code à 6 chiffres valide.' });
    }

    const fullUser = await queryOne(
      'SELECT id, two_factor_enabled, two_factor_code, two_factor_expires_at, two_factor_attempts FROM users WHERE id = ?',
      [req.user.id]
    );
    if (!fullUser || Number(fullUser.two_factor_enabled) === 1) {
      return res.status(400).json({ error: 'La 2FA est déjà activée ou aucune demande n’est en cours.' });
    }
    if (
      !fullUser.two_factor_code ||
      !fullUser.two_factor_expires_at ||
      Number(fullUser.two_factor_expires_at) < Date.now()
    ) {
      await execSql(
        'UPDATE users SET two_factor_code = NULL, two_factor_expires_at = NULL, two_factor_attempts = 0 WHERE id = ?',
        [req.user.id]
      );
      return res.status(400).json({ error: 'Ce code a expiré. Veuillez demander un nouveau code.' });
    }

    const attempts = Number(fullUser.two_factor_attempts || 0);
    if (attempts >= 5) {
      await execSql(
        'UPDATE users SET two_factor_code = NULL, two_factor_expires_at = NULL, two_factor_attempts = 0 WHERE id = ?',
        [req.user.id]
      );
      return res.status(429).json({ error: 'Trop de codes erronés. Demandez un nouveau code.' });
    }

    if (fullUser.two_factor_code !== code) {
      await execSql('UPDATE users SET two_factor_attempts = ? WHERE id = ?', [
        attempts + 1,
        req.user.id,
      ]);
      return res.status(400).json({ error: 'Code de confirmation incorrect.' });
    }

    await execSql(
      `UPDATE users
       SET two_factor_enabled = 1, two_factor_code = NULL, two_factor_expires_at = NULL, two_factor_pending_token = NULL, two_factor_attempts = 0
       WHERE id = ?`,
      [req.user.id]
    );

    const refreshedUser = await getUserRowById(req.user.id);
    res.json({
      message: 'Authentification à deux facteurs (2FA) par e-mail activée avec succès.',
      user: await buildUserProfile(refreshedUser, true),
    });
  })
);

router.post(
  '/api/me/2fa/disable',
  requireUser,
  requireNotSuspended,
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const fullUser = await queryOne(
      'SELECT id, password_hash, two_factor_enabled FROM users WHERE id = ?',
      [req.user.id]
    );

    if (!fullUser || !currentPassword || !verifyPassword(currentPassword, fullUser.password_hash)) {
      return res.status(400).json({ error: 'Mot de passe actuel incorrect.' });
    }
    if (Number(fullUser.two_factor_enabled) !== 1) {
      return res.status(400).json({ error: 'La 2FA par e-mail n’est pas activée sur ce compte.' });
    }

    await execSql(
      `UPDATE users
       SET two_factor_enabled = 0, two_factor_code = NULL, two_factor_expires_at = NULL, two_factor_pending_token = NULL, two_factor_attempts = 0
       WHERE id = ?`,
      [req.user.id]
    );

    const refreshedUser = await getUserRowById(req.user.id);
    res.json({
      message: 'Authentification à deux facteurs (2FA) désactivée.',
      user: await buildUserProfile(refreshedUser, true),
    });
  })
);

router.post(
  '/api/me/sessions/revoke-others',
  requireUser,
  asyncHandler(async (req, res) => {
    const info = await execSql(
      "DELETE FROM sessions WHERE user_id = ? AND role = 'user' AND token != ?",
      [req.user.id, req.sessionToken]
    );
    const refreshedUser = await getUserRowById(req.user.id);
    res.json({
      message:
        info.affectedRows > 0
          ? `${info.affectedRows} autre${info.affectedRows > 1 ? 's' : ''} session${info.affectedRows > 1 ? 's' : ''} déconnectée${info.affectedRows > 1 ? 's' : ''}.`
          : 'Aucune autre session active à déconnecter.',
      user: await buildUserProfile(refreshedUser, true),
    });
  })
);

router.get(
  '/api/me/export',
  requireUser,
  asyncHandler(async (req, res) => {
    const applications = await queryAll(
      `SELECT id, position, age, discord, status, refusal_reason, total_score, created_at
       FROM applications WHERE user_id = ? ORDER BY id DESC`,
      [req.user.id]
    );
    const tickets = await queryAll(
      `SELECT id, category, subject, status, created_at, updated_at, closed_at
       FROM tickets WHERE user_id = ? ORDER BY id DESC`,
      [req.user.id]
    );

    const payload = {
      exported_at: new Date().toISOString(),
      account: {
        id: req.user.id,
        pseudo: req.user.pseudo,
        email: req.user.email,
        role: req.user.role_name,
        two_factor_enabled: Boolean(req.user.two_factor_enabled),
        has_recovery_key: Boolean(req.user.has_recovery_key),
        standing_status: req.user.standing_label,
        created_at: req.user.created_at,
      },
      badges: req.user.badges || [],
      warnings: req.user.warnings || [],
      applications,
      tickets,
    };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="nocturna-mon-compte.json"');
    res.send(JSON.stringify(payload, null, 2));
  })
);

router.post(
  '/api/me/self-suspend',
  requireUser,
  requireNotSuspended,
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const rawReason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    const duration = typeof req.body?.duration === 'string' ? req.body.duration.trim() : 'indefinite';

    const fullUser = await queryOne(
      'SELECT id, pseudo, email, password_hash, is_suspended FROM users WHERE id = ?',
      [req.user.id]
    );
    if (!fullUser || !currentPassword || !verifyPassword(currentPassword, fullUser.password_hash)) {
      return res.status(400).json({ error: 'Mot de passe actuel incorrect.' });
    }
    if (rawReason.length > 240) {
      return res.status(400).json({ error: 'Le motif ne doit pas dépasser 240 caractères.' });
    }

    const allowedDurations = new Set(['indefinite', '7d', '14d', '30d']);
    const safeDuration = allowedDurations.has(duration) ? duration : 'indefinite';
    const untilMysql = safeDuration === 'indefinite' ? null : computeSuspensionUntilMysql(safeDuration);
    const finalReason = rawReason || 'Compte mis en pause volontairement par le membre.';

    await withTransaction(async (conn) => {
      await execSql(
        `UPDATE users
         SET is_suspended = 1,
             self_suspended = 1,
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
        [finalReason, untilMysql, req.user.pseudo, req.user.id],
        conn
      );
      await execSql(
        "DELETE FROM sessions WHERE user_id = ? AND role = 'user' AND token != ?",
        [req.user.id, req.sessionToken],
        conn
      );
    });

    try {
      await sendMailFromDb({
        to: fullUser.email,
        subject: 'Nocturna — Votre compte a été mis en pause',
        text: `Bonjour ${fullUser.pseudo},\n\nVotre compte Nocturna vient d'être suspendu (mis en pause) à votre demande.\nVous pouvez le réactiver à tout moment depuis votre Espace Membre.\n\nL'équipe Nocturna`,
        html: buildEmailLayout({
          title: 'Compte mis en pause',
          intro: `Bonjour ${fullUser.pseudo}, la suspension temporaire de votre compte a bien été enregistrée. Vous pourrez le réactiver à tout moment en vous reconnectant à votre Espace Membre.`,
          code: 'PAUSE',
          footerNote:
            'Si vous n’êtes pas à l’origine de cette action, réactivez votre compte et changez votre mot de passe.',
        }),
      });
    } catch {
      // Non-blocking notification
    }

    const refreshedUser = await getUserRowById(req.user.id);
    res.json({
      message:
        'Votre compte a été suspendu (mis en pause). Vous pouvez le réactiver à tout moment avec votre mot de passe.',
      user: await buildUserProfile(refreshedUser, true),
    });
  })
);

router.post(
  '/api/me/reactivate',
  requireUser,
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const fullUser = await queryOne(
      'SELECT id, password_hash, is_suspended, COALESCE(self_suspended, 0) AS self_suspended FROM users WHERE id = ?',
      [req.user.id]
    );

    if (!fullUser || !currentPassword || !verifyPassword(currentPassword, fullUser.password_hash)) {
      return res.status(400).json({ error: 'Mot de passe actuel incorrect.' });
    }
    if (!fullUser.is_suspended) {
      return res.status(400).json({ error: 'Votre compte est déjà actif.' });
    }
    if (Number(fullUser.self_suspended) !== 1) {
      return res.status(403).json({
        error: 'Cette suspension a été prononcée par le staff et ne peut pas être levée manuellement.',
      });
    }

    await execSql(
      `UPDATE users
       SET is_suspended = 0,
           self_suspended = 0,
           suspension_reason = '',
           suspended_until = NULL,
           suspended_at = NULL,
           suspended_by_name = ''
       WHERE id = ?`,
      [req.user.id]
    );

    const refreshedUser = await getUserRowById(req.user.id);
    res.json({
      message: 'Votre compte a été réactivé avec succès !',
      user: await buildUserProfile(refreshedUser, true),
    });
  })
);

router.delete(
  '/api/me',
  requireUser,
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const confirmation =
      typeof req.body?.confirmation === 'string' ? req.body.confirmation.trim().toUpperCase() : '';

    if (confirmation !== 'SUPPRIMER') {
      return res.status(400).json({
        error: 'Veuillez saisir exactement le mot SUPPRIMER pour confirmer la suppression définitive.',
      });
    }

    const fullUser = await queryOne(
      'SELECT id, pseudo, email, password_hash FROM users WHERE id = ?',
      [req.user.id]
    );
    if (!fullUser || !currentPassword || !verifyPassword(currentPassword, fullUser.password_hash)) {
      return res.status(400).json({ error: 'Mot de passe actuel incorrect.' });
    }

    await withTransaction(async (conn) => {
      await execSql("DELETE FROM sessions WHERE user_id = ? AND role = 'user'", [req.user.id], conn);
      await execSql('DELETE FROM user_warnings WHERE user_id = ?', [req.user.id], conn);
      await execSql('DELETE FROM user_staff_notes WHERE user_id = ?', [req.user.id], conn);
      await execSql('DELETE FROM user_badges WHERE user_id = ?', [req.user.id], conn);
      await execSql('DELETE FROM ticket_ratings WHERE user_id = ?', [req.user.id], conn);
      await execSql('DELETE FROM applications WHERE user_id = ?', [req.user.id], conn);
      await execSql('DELETE FROM tickets WHERE user_id = ?', [req.user.id], conn);
      await execSql('DELETE FROM users WHERE id = ?', [req.user.id], conn);
    });

    try {
      await sendMailFromDb({
        to: fullUser.email,
        subject: 'Nocturna — Suppression définitive de votre compte',
        text: `Bonjour ${fullUser.pseudo},\n\nVotre compte Nocturna ainsi que toutes vos données associées ont été supprimés conformément à votre demande.\n\nL'équipe Nocturna`,
        html: buildEmailLayout({
          title: 'Compte supprimé',
          intro: `Bonjour ${fullUser.pseudo}, la suppression définitive de votre compte Nocturna a bien été effectuée.`,
          footerNote: 'Merci d’avoir fait partie de Nocturna.',
        }),
      });
    } catch {
      // Non-blocking notification
    }

    res.json({
      ok: true,
      message: 'Votre compte et toutes vos données associées ont été définitivement supprimés.',
    });
  })
);

router.get(
  '/api/my-badges',
  requireUser,
  asyncHandler(async (req, res) => {
    const badges = await listBadgesStatusForUser(req.user.id, false);
    const refreshedUser = await getUserRowById(req.user.id);
    res.json({
      badges,
      user: refreshedUser ? await buildUserProfile(refreshedUser) : req.user,
    });
  })
);

router.post(
  '/api/my-badges/:id/claim',
  requireUser,
  requireNotSuspended,
  asyncHandler(async (req, res) => {
    const badgeId = Number(req.params.id);
    if (!Number.isInteger(badgeId) || badgeId <= 0) {
      return res.status(400).json({ error: 'Identifiant de badge invalide.' });
    }

    const badgeRow = await queryOne('SELECT * FROM badges WHERE id = ?', [badgeId]);
    if (!badgeRow || !badgeRow.is_active) {
      return res.status(404).json({ error: 'Ce badge est introuvable ou désactivé.' });
    }

    const already = await queryOne(
      'SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ?',
      [req.user.id, badgeId]
    );
    if (already) {
      return res.status(409).json({ error: 'Vous possédez déjà ce badge.' });
    }

    if (badgeRow.attribution_mode !== 'claimable') {
      return res.status(400).json({
        error:
          badgeRow.attribution_mode === 'manual'
            ? 'Ce badge est attribué manuellement par le staff.'
            : 'Ce badge est attribué automatiquement lorsque la condition est remplie.',
      });
    }

    const ctx = await getBadgeEvaluationContextForUser(req.user.id);
    const evalRes = evaluateBadgeEligibilityWithContext(ctx, badgeRow);
    if (!evalRes.eligible) {
      return res.status(400).json({ error: evalRes.reason });
    }

    await execSql(
      `INSERT INTO user_badges (user_id, badge_id, awarded_source, awarded_by_name, award_note)
       VALUES (?, ?, 'claim', ?, ?)`,
      [req.user.id, badgeId, req.user.pseudo, 'Réclamé par le membre']
    );

    const badges = await listBadgesStatusForUser(req.user.id, false);
    const refreshedUser = await getUserRowById(req.user.id);

    res.status(201).json({
      message: `Badge « ${badgeRow.name} » réclamé avec succès !`,
      badges,
      user: refreshedUser ? await buildUserProfile(refreshedUser) : req.user,
    });
  })
);

router.post(
  '/api/me/warnings/:warningId/appeal',
  requireUser,
  asyncHandler(async (req, res) => {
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

    await syncExpiredUserWarnings(req.user.id);
    const warning = await queryOne(
      'SELECT * FROM user_warnings WHERE id = ? AND user_id = ?',
      [warningId, req.user.id]
    );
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

    await execSql(
      `UPDATE user_warnings
       SET appeal_status = 'pending',
           appeal_message = ?,
           appeal_reply = '',
           appeal_created_at = UTC_TIMESTAMP(),
           appeal_reviewed_by = '',
           appeal_reviewed_at = NULL
       WHERE id = ? AND user_id = ?`,
      [appealMessage, warningId, req.user.id]
    );

    sendDiscordWebhook('sanctions', {
      title: `Contestation d'avertissement — ${req.user.pseudo}`,
      color: 0xf59e0b,
      fields: [
        { name: 'Membre', value: `${req.user.pseudo} (#${req.user.id})`, inline: true },
        { name: 'Avertissement', value: `#${warningId} (${warning.severity})`, inline: true },
        { name: 'Motif initial', value: warning.reason.slice(0, 300), inline: false },
        { name: 'Message du membre', value: appealMessage.slice(0, 900), inline: false },
      ],
    });

    const refreshedUser = await getUserRowById(req.user.id);
    res.json({
      message: 'Votre contestation d’avertissement a été transmise au staff.',
      user: await buildUserProfile(refreshedUser, true),
    });
  })
);

router.post(
  '/api/me/suspension/appeal',
  requireUser,
  asyncHandler(async (req, res) => {
    const appealMessage =
      typeof req.body?.appeal_message === 'string' ? req.body.appeal_message.trim() : '';
    if (appealMessage.length < 10 || appealMessage.length > 2000) {
      return res.status(400).json({
        error: 'Votre message de contestation doit contenir entre 10 et 2000 caractères.',
      });
    }

    const rawUser = await getUserRowById(req.user.id);
    const currentUser = await syncUserSuspensionExpiry(rawUser);
    if (!currentUser || !currentUser.is_suspended) {
      return res.status(400).json({
        error: 'Votre compte ne fait pas l’objet d’une suspension active.',
      });
    }
    if (Number(currentUser.self_suspended) === 1) {
      return res.status(400).json({
        error: 'Votre compte est en pause volontaire. Utilisez « Réactiver mon compte ».',
      });
    }
    if (currentUser.suspension_appeal_status && currentUser.suspension_appeal_status !== 'none') {
      return res.status(400).json({
        error: 'Une contestation a déjà été déposée pour cette suspension.',
      });
    }

    await execSql(
      `UPDATE users
       SET suspension_appeal_status = 'pending',
           suspension_appeal_message = ?,
           suspension_appeal_reply = '',
           suspension_appeal_created_at = UTC_TIMESTAMP(),
           suspension_appeal_reviewed_by = '',
           suspension_appeal_reviewed_at = NULL
       WHERE id = ?`,
      [appealMessage, req.user.id]
    );

    sendDiscordWebhook('sanctions', {
      title: `Contestation de suspension — ${req.user.pseudo}`,
      color: 0xf43f5e,
      fields: [
        { name: 'Membre', value: `${req.user.pseudo} (#${req.user.id})`, inline: true },
        {
          name: 'Expiration',
          value: currentUser.suspended_until ? String(currentUser.suspended_until) : 'Permanente',
          inline: true,
        },
        {
          name: 'Motif de suspension',
          value: (currentUser.suspension_reason || 'Non précisé').slice(0, 300),
          inline: false,
        },
        { name: 'Message du membre', value: appealMessage.slice(0, 900), inline: false },
      ],
    });

    const refreshedUser = await getUserRowById(req.user.id);
    res.json({
      message: 'Votre contestation de suspension a bien été envoyée à l’administration.',
      user: await buildUserProfile(refreshedUser, true),
    });
  })
);

// --- Admin Authentication & Recovery Key Routes ---
router.post('/api/admin/login', authRateLimiter, asyncHandler(handleAdminLogin));

router.get('/api/admin/me', requireAdmin, (req, res) => {
  res.json({ admin: req.admin });
});

router.post(
  '/api/admin/recovery-key/reset',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const recoveryKey = typeof req.body?.recoveryKey === 'string' ? req.body.recoveryKey.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!isValidEmail(email) || !recoveryKey) {
      return res
        .status(400)
        .json({ error: 'Veuillez renseigner votre e-mail staff et votre clé de sécurité.' });
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' });
    }

    const admin = await queryOne(
      'SELECT id, name, email, role_id, recovery_key_hash FROM admins WHERE LOWER(email) = ?',
      [email]
    );
    if (!admin || !admin.recovery_key_hash || !verifyRecoveryKey(recoveryKey, admin.recovery_key_hash)) {
      return res.status(401).json({
        error: 'E-mail staff ou clé de sécurité invalide.',
      });
    }

    const activeSuspension = await getActiveStaffSuspension(admin.id);
    if (activeSuspension) {
      return res.status(403).json({
        error: `Accès staff suspendu (${activeSuspension.reason}).`,
      });
    }

    await execSql('UPDATE admins SET password_hash = ? WHERE id = ?', [
      hashPassword(newPassword),
      admin.id,
    ]);
    await execSql("DELETE FROM sessions WHERE user_id = ? AND role = 'admin'", [admin.id]);

    const profile = await buildAdminProfile(admin);
    await recordAdminLog(
      { admin: profile },
      'staff',
      `Mot de passe staff réinitialisé via clé de sécurité (${profile.name})`
    );

    res.json({
      message:
        'Mot de passe staff réinitialisé via clé de sécurité. Vous pouvez maintenant vous connecter.',
    });
  })
);

router.post(
  '/api/admin/me/recovery-key/regenerate',
  requireAdmin,
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const fullAdmin = await queryOne('SELECT * FROM admins WHERE id = ?', [req.admin.id]);
    if (!fullAdmin || !currentPassword || !verifyPassword(currentPassword, fullAdmin.password_hash)) {
      return res.status(400).json({ error: 'Mot de passe administrateur actuel incorrect.' });
    }

    const rawKey = generateRecoveryKey();
    const keyHash = hashRecoveryKey(rawKey);
    await execSql(
      'UPDATE admins SET recovery_key_hash = ?, recovery_key_updated_at = UTC_TIMESTAMP() WHERE id = ?',
      [keyHash, req.admin.id]
    );

    const refreshed = await queryOne(
      'SELECT id, email, name, role_id, recovery_key_hash, recovery_key_updated_at, created_at FROM admins WHERE id = ?',
      [req.admin.id]
    );
    await recordAdminLog(req, 'staff', `Clé de sécurité régénérée par ${req.admin.name}`);

    res.json({
      message:
        'Clé de sécurité staff générée. Notez-la précieusement : elle ne sera plus réaffichée.',
      recovery_key: rawKey,
      admin: await buildAdminProfile(refreshed),
    });
  })
);

export default router;
