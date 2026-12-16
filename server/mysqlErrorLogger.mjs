import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const LOGS_DIR = path.join(ROOT_DIR, 'logs');
const LOG_FILE_PATH = path.join(LOGS_DIR, 'mysql-errors.jsonl');

const MAX_MEMORY_ENTRIES = 500;
const MAX_FILE_ENTRIES = 1500;
const DEDUP_WINDOW_MS = 5000;
const CONSOLE_WARN_THROTTLE_MS = 60000;

const CONNECTION_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ECONNRESET',
  'ECONNABORTED',
  'EPIPE',
  'PROTOCOL_CONNECTION_LOST',
  'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR',
  'ER_ACCESS_DENIED_ERROR',
  'ER_BAD_DB_ERROR',
  'MYSQL_UNAVAILABLE',
]);

let initialized = false;
let errorBuffer = [];
let lastConnWarnAt = 0;

function ensureLogsDir() {
  try {
    if (!fs.existsSync(LOGS_DIR)) {
      fs.mkdirSync(LOGS_DIR, { recursive: true });
    }
  } catch {
    // Ignore filesystem errors so logging never crashes the app
  }
}

function loadExistingErrorsFromDisk() {
  if (initialized) return;
  initialized = true;
  ensureLogsDir();
  try {
    if (!fs.existsSync(LOG_FILE_PATH)) {
      errorBuffer = [];
      return;
    }
    const raw = fs.readFileSync(LOG_FILE_PATH, 'utf8');
    const lines = raw
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const parsed = [];
    for (const line of lines.slice(-MAX_MEMORY_ENTRIES)) {
      try {
        const entry = JSON.parse(line);
        if (entry && typeof entry === 'object' && entry.message) {
          parsed.push(entry);
        }
      } catch {
        // Skip malformed lines
      }
    }
    errorBuffer = parsed.reverse();
  } catch {
    errorBuffer = [];
  }
}

function rewriteLogFile(entriesNewestFirst) {
  ensureLogsDir();
  try {
    const oldestFirst = [...entriesNewestFirst].slice(0, MAX_FILE_ENTRIES).reverse();
    const content =
      oldestFirst.length > 0
        ? `${oldestFirst.map((item) => JSON.stringify(item)).join('\n')}\n`
        : '';
    fs.writeFileSync(LOG_FILE_PATH, content, 'utf8');
  } catch {
    // Never throw from logger
  }
}

function appendEntryToDisk(entry) {
  ensureLogsDir();
  try {
    fs.appendFileSync(LOG_FILE_PATH, `${JSON.stringify(entry)}\n`, 'utf8');
    const stat = fs.statSync(LOG_FILE_PATH);
    if (stat.size > 4 * 1024 * 1024) {
      rewriteLogFile(errorBuffer);
    }
  } catch {
    // Never throw from logger
  }
}

function sanitizeSqlPreview(rawSql) {
  if (typeof rawSql !== 'string') return '';
  const collapsed = rawSql.replace(/\s+/g, ' ').trim();
  if (!collapsed) return '';
  return collapsed.length > 320 ? `${collapsed.slice(0, 317)}...` : collapsed;
}

function formatStackPreview(err) {
  const stack = typeof err?.stack === 'string' ? err.stack : '';
  if (!stack) return '';
  return stack
    .split('\n')
    .slice(1, 5)
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' | ')
    .slice(0, 450);
}

export function logMysqlError(err, context = {}) {
  loadExistingErrorsFromDisk();

  if (err && typeof err === 'object' && err.__mysqlLogEntry) {
    const existing = err.__mysqlLogEntry;
    const incomingRoute = typeof context?.route === 'string' ? context.route.slice(0, 160) : '';
    if (incomingRoute && !existing.route) {
      existing.route = incomingRoute;
      rewriteLogFile(errorBuffer);
    }
    return existing;
  }

  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const code = String(
    err?.code || err?.errors?.[0]?.code || context?.code || 'MYSQL_ERROR'
  ).slice(0, 64);
  const errno =
    typeof err?.errno === 'number' && Number.isFinite(err.errno) ? err.errno : null;
  const sqlState = typeof err?.sqlState === 'string' ? err.sqlState.slice(0, 16) : '';
  const message = String(
    err?.message || err?.errors?.[0]?.message || err || 'Erreur MySQL inconnue'
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 800);
  const operation = String(context?.operation || 'query').slice(0, 48);
  const route = typeof context?.route === 'string' ? context.route.slice(0, 160) : '';
  const sqlPreview = sanitizeSqlPreview(context?.sql || err?.sql || '');
  const host = String(context?.host || process.env.MYSQL_HOST || '192.168.1.188').trim();
  const port = Number(context?.port || process.env.MYSQL_PORT || 3306);
  const database = String(
    context?.database || process.env.MYSQL_DATABASE || 'nocturna'
  ).trim();

  // Deduplicate identical consecutive errors arriving within 5 seconds
  const latest = errorBuffer[0];
  if (latest) {
    const latestMs = Date.parse(latest.last_seen_at || latest.first_seen_at || '');
    const sameSignature =
      latest.code === code &&
      latest.operation === operation &&
      latest.route === route &&
      latest.message === message &&
      latest.sql_preview === sqlPreview;

    if (sameSignature && Number.isFinite(latestMs) && nowMs - latestMs <= DEDUP_WINDOW_MS) {
      latest.last_seen_at = nowIso;
      latest.occurrences = Number(latest.occurrences || 1) + 1;
      rewriteLogFile(errorBuffer);
      return latest;
    }
  }

  const entry = {
    id: `${nowMs}-${crypto.randomBytes(3).toString('hex')}`,
    first_seen_at: nowIso,
    last_seen_at: nowIso,
    occurrences: 1,
    operation,
    code,
    errno,
    sql_state: sqlState,
    message,
    sql_preview: sqlPreview,
    route,
    host,
    port,
    database,
    stack_preview: formatStackPreview(err),
  };

  errorBuffer.unshift(entry);
  if (errorBuffer.length > MAX_MEMORY_ENTRIES) {
    errorBuffer = errorBuffer.slice(0, MAX_MEMORY_ENTRIES);
  }

  if (err && typeof err === 'object') {
    try {
      Object.defineProperty(err, '__mysqlLogEntry', {
        value: entry,
        configurable: true,
        writable: true,
        enumerable: false,
      });
    } catch {
      // Ignore non-extensible error objects
    }
  }

  appendEntryToDisk(entry);

  if (!context?.quietConsole) {
    if (CONNECTION_ERROR_CODES.has(entry.code)) {
      if (nowMs - lastConnWarnAt >= CONSOLE_WARN_THROTTLE_MS) {
        lastConnWarnAt = nowMs;
        console.log(
          `[MySQL] Base distante hors ligne ou en attente (${entry.host}:${entry.port}/${entry.database}) — suivi disponible dans le journal Admin.`
        );
      }
    } else {
      console.error(
        `[MySQL][${entry.code}][${entry.operation}]${entry.route ? `[${entry.route}]` : ''} ${entry.message}`
      );
    }
  }

  return entry;
}

export function getMysqlErrors({ limit = 200, code = '', search = '' } = {}) {
  loadExistingErrorsFromDisk();

  const normalizedCode = String(code || '').trim().toUpperCase();
  const normalizedSearch = String(search || '').trim().toLowerCase();
  const cappedLimit = Math.max(1, Math.min(500, Number(limit) || 200));

  let filtered = errorBuffer;

  if (normalizedCode) {
    filtered = filtered.filter((item) => String(item.code || '').toUpperCase() === normalizedCode);
  }

  if (normalizedSearch) {
    filtered = filtered.filter((item) => {
      const haystack = [
        item.code,
        item.operation,
        item.message,
        item.sql_preview,
        item.route,
        item.sql_state,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedSearch);
    });
  }

  return filtered.slice(0, cappedLimit);
}

export function getMysqlErrorStats() {
  loadExistingErrorsFromDisk();

  const codesSet = new Set();
  let totalOccurrences = 0;
  for (const item of errorBuffer) {
    if (item.code) codesSet.add(item.code);
    totalOccurrences += Number(item.occurrences || 1);
  }

  return {
    total_unique: errorBuffer.length,
    total_occurrences: totalOccurrences,
    distinct_codes: Array.from(codesSet).sort(),
    last_error_at: errorBuffer[0]?.last_seen_at || null,
    last_error_code: errorBuffer[0]?.code || null,
    last_error_message: errorBuffer[0]?.message || null,
    log_file: 'logs/mysql-errors.jsonl',
  };
}

export function clearMysqlErrors() {
  loadExistingErrorsFromDisk();
  errorBuffer = [];
  rewriteLogFile([]);
}
