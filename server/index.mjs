import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getMysqlConfigSummary, isDbConnectionError } from './db.mjs';
import { ensureDatabaseReady, getDbStatus } from './bootstrap.mjs';
import { logMysqlError } from './mysqlErrorLogger.mjs';
import authRoutes from './routes/authRoutes.mjs';
import playerPortalRoutes from './routes/playerPortalRoutes.mjs';
import communityRoutes from './routes/communityRoutes.mjs';
import adminCoreRoutes from './routes/adminCoreRoutes.mjs';
import adminPlayersBadgesStaffRoutes from './routes/adminPlayersBadgesStaffRoutes.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PORT = Number(process.env.PORT || 3001);
const PUBLIC_SERVICE_UNAVAILABLE_MSG =
  'Le service est momentanément indisponible pour maintenance. Veuillez réessayer dans quelques instants.';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Initialize / verify MySQL database on startup without crashing if local MySQL is temporarily offline
void ensureDatabaseReady()
  .then((status) => {
    if (status?.ready) {
      console.log(
        `MySQL connecté sur ${status.host}:${status.port}/${status.database}`
      );
    }
  })
  .catch((err) => {
    logMysqlError(err, {
      operation: 'startup',
      quietConsole: true,
      ...getMysqlConfigSummary(),
    });
  });

// Ensure MySQL schema/seeds are initialized before handling API routes
app.use('/api', async (req, res, next) => {
  if (
    req.path === '/health' ||
    req.path === '/community/stream' ||
    req.path.startsWith('/admin/mysql-errors')
  ) {
    return next();
  }
  const status = getDbStatus();
  if (!status.ready) {
    try {
      const nextStatus = await ensureDatabaseReady();
      if (!nextStatus?.ready) {
        const cfg = getMysqlConfigSummary();
        const msg =
          nextStatus?.lastError ||
          `Base de données MySQL inaccessible (${cfg.host}:${cfg.port}/${cfg.database}).`;
        logMysqlError(new Error(msg), {
          operation: 'api_middleware',
          code: 'MYSQL_UNAVAILABLE',
          route: `${req.method} ${req.originalUrl}`,
          quietConsole: true,
          ...cfg,
        });
        return res.status(503).json({
          error: PUBLIC_SERVICE_UNAVAILABLE_MSG,
        });
      }
    } catch (err) {
      if (isDbConnectionError(err)) {
        const cfg = getMysqlConfigSummary();
        logMysqlError(err, {
          operation: 'api_middleware',
          route: `${req.method} ${req.originalUrl}`,
          quietConsole: true,
          ...cfg,
        });
        return res.status(503).json({
          error: PUBLIC_SERVICE_UNAVAILABLE_MSG,
        });
      }
      return next(err);
    }
  }
  return next();
});

app.use(authRoutes);
app.use(playerPortalRoutes);
app.use(communityRoutes);
app.use(adminCoreRoutes);
app.use(adminPlayersBadgesStaffRoutes);

// Serve built SPA in production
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

app.use((err, req, res, _next) => {
  const route = `${req?.method || 'REQ'} ${req?.originalUrl || ''}`.trim();
  if (isDbConnectionError(err) || err?.sqlState || err?.errno) {
    logMysqlError(err, {
      operation: 'express_error',
      route,
      ...getMysqlConfigSummary(),
    });
  }
  if (isDbConnectionError(err)) {
    return res.status(503).json({
      error: PUBLIC_SERVICE_UNAVAILABLE_MSG,
    });
  }
  console.error('Unhandled server error:', err?.message || err);
  res.status(err?.status || 500).json({
    error: 'Erreur interne du serveur.',
  });
});

app.listen(PORT, '0.0.0.0', () => {
  const cfg = getMysqlConfigSummary();
  console.log(
    `Nocturna Horror Community backend listening on http://localhost:${PORT} (MySQL ${cfg.host}:${cfg.port}/${cfg.database})`
  );
});
