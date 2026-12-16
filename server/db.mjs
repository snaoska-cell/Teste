import mysql from 'mysql2/promise';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { logMysqlError } from './mysqlErrorLogger.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCHEMA_SQL_PATH = path.resolve(__dirname, '..', 'database', 'schema.sql');

const MYSQL_HOST = (process.env.MYSQL_HOST || '192.168.1.188').trim();
const MYSQL_PORT = Number(process.env.MYSQL_PORT || 3306);
const MYSQL_USER = (process.env.MYSQL_USER || 'root').trim();
const MYSQL_PASSWORD = process.env.MYSQL_PASSWORD ?? '';
const MYSQL_DATABASE = (process.env.MYSQL_DATABASE || 'nocturna').trim() || 'nocturna';

const SAFE_DB_IDENT = /^[A-Za-z0-9_]{1,64}$/.test(MYSQL_DATABASE)
  ? MYSQL_DATABASE
  : 'nocturna';

let pool = null;

export function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: MYSQL_HOST,
      port: MYSQL_PORT,
      user: MYSQL_USER,
      password: MYSQL_PASSWORD,
      database: SAFE_DB_IDENT,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      connectTimeout: 4000,
      enableKeepAlive: true,
      charset: 'utf8mb4',
      dateStrings: true,
      timezone: 'Z',
    });
    pool.on('error', (err) => {
      logMysqlError(err, {
        operation: 'pool_error',
        ...getMysqlConfigSummary(),
      });
    });
  }
  return pool;
}

export function getMysqlConfigSummary() {
  return {
    host: MYSQL_HOST,
    port: MYSQL_PORT,
    user: MYSQL_USER,
    database: SAFE_DB_IDENT,
  };
}

export async function pingMysql() {
  const startedAt = Date.now();
  try {
    await getPool().query('SELECT 1 AS ok');
    return {
      ok: true,
      latency_ms: Date.now() - startedAt,
      error: null,
    };
  } catch (err) {
    logMysqlError(err, {
      operation: 'health_ping',
      sql: 'SELECT 1 AS ok',
      ...getMysqlConfigSummary(),
    });
    return {
      ok: false,
      latency_ms: Date.now() - startedAt,
      error: err?.message || String(err),
      code: err?.code || 'MYSQL_ERROR',
    };
  }
}

export function toMysqlDatetime(input = new Date()) {
  if (input === null || input === undefined) return null;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toISOString().slice(0, 19).replace('T', ' ');
  }
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

export function isDbConnectionError(err) {
  if (!err) return false;
  const code = String(err.code || err.errors?.[0]?.code || '');
  return (
    code === 'ECONNREFUSED' ||
    code === 'ETIMEDOUT' ||
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN' ||
    code === 'EHOSTUNREACH' ||
    code === 'ENETUNREACH' ||
    code === 'ECONNRESET' ||
    code === 'ECONNABORTED' ||
    code === 'EPIPE' ||
    code === 'PROTOCOL_CONNECTION_LOST' ||
    code === 'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR' ||
    code === 'ER_ACCESS_DENIED_ERROR' ||
    code === 'ER_BAD_DB_ERROR'
  );
}

export async function queryAll(sql, params = [], conn = null) {
  const executor = conn || getPool();
  try {
    const [rows] = await executor.query(sql, params);
    return Array.isArray(rows) ? rows : [];
  } catch (err) {
    logMysqlError(err, {
      operation: 'queryAll',
      sql,
      ...getMysqlConfigSummary(),
    });
    throw err;
  }
}

export async function queryOne(sql, params = [], conn = null) {
  const rows = await queryAll(sql, params, conn);
  return rows.length > 0 ? rows[0] : null;
}

export async function execSql(sql, params = [], conn = null) {
  const executor = conn || getPool();
  try {
    const [result] = await executor.execute(sql, params);
    return {
      insertId: Number(result?.insertId || 0),
      affectedRows: Number(result?.affectedRows || 0),
    };
  } catch (err) {
    logMysqlError(err, {
      operation: 'execSql',
      sql,
      ...getMysqlConfigSummary(),
    });
    throw err;
  }
}

export async function withTransaction(fn) {
  let conn = null;
  try {
    conn = await getPool().getConnection();
    await conn.beginTransaction();
    const res = await fn(conn);
    await conn.commit();
    return res;
  } catch (err) {
    logMysqlError(err, {
      operation: 'transaction',
      ...getMysqlConfigSummary(),
    });
    if (conn) {
      try {
        await conn.rollback();
      } catch {
        // Ignore rollback errors
      }
    }
    throw err;
  } finally {
    if (conn) {
      conn.release();
    }
  }
}

export async function getColumnNames(tableName, conn = null) {
  const rows = await queryAll(
    `SELECT COLUMN_NAME AS name
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?`,
    [SAFE_DB_IDENT, tableName],
    conn
  );
  return new Set(rows.map((r) => String(r.name)));
}

export async function ensureColumn(tableName, colName, colDefinition, existingColsSet = null) {
  const cols = existingColsSet || (await getColumnNames(tableName));
  if (!cols.has(colName)) {
    const sql = `ALTER TABLE \`${tableName}\` ADD COLUMN \`${colName}\` ${colDefinition}`;
    try {
      await getPool().query(sql);
      cols.add(colName);
    } catch (err) {
      logMysqlError(err, {
        operation: 'schema_alter',
        sql,
        ...getMysqlConfigSummary(),
      });
      throw err;
    }
  }
}

function splitSqlStatements(rawSql) {
  const withoutComments = rawSql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');

  return withoutComments
    .split(';')
    .map((stmt) => stmt.trim())
    .filter((stmt) => stmt.length > 0);
}

export async function ensureDbSchema() {
  // 1. Ensure database exists first via bootstrap connection without database selected
  let bootstrapConn = null;
  try {
    bootstrapConn = await mysql.createConnection({
      host: MYSQL_HOST,
      port: MYSQL_PORT,
      user: MYSQL_USER,
      password: MYSQL_PASSWORD,
      connectTimeout: 4000,
      charset: 'utf8mb4',
    });
    const createDbSql = `CREATE DATABASE IF NOT EXISTS \`${SAFE_DB_IDENT}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`;
    await bootstrapConn.query(createDbSql);
  } catch (err) {
    logMysqlError(err, {
      operation: 'schema_bootstrap',
      sql: `CREATE DATABASE IF NOT EXISTS ${SAFE_DB_IDENT}`,
      ...getMysqlConfigSummary(),
    });
    throw err;
  } finally {
    if (bootstrapConn) {
      try {
        await bootstrapConn.end();
      } catch {
        // Ignore close errors
      }
    }
  }

  // 2. Run all CREATE TABLE IF NOT EXISTS statements from database/schema.sql
  const rawSql = await fs.readFile(SCHEMA_SQL_PATH, 'utf8');
  const statements = splitSqlStatements(rawSql).filter((stmt) => {
    const upper = stmt.toUpperCase();
    return !upper.startsWith('CREATE DATABASE') && !upper.startsWith('USE ');
  });

  let conn = null;
  try {
    conn = await getPool().getConnection();
    for (const stmt of statements) {
      try {
        await conn.query(stmt);
      } catch (err) {
        logMysqlError(err, {
          operation: 'schema_table',
          sql: stmt,
          ...getMysqlConfigSummary(),
        });
        throw err;
      }
    }
  } catch (err) {
    logMysqlError(err, {
      operation: 'schema_init',
      ...getMysqlConfigSummary(),
    });
    throw err;
  } finally {
    if (conn) {
      conn.release();
    }
  }

  // 3. Safe incremental column checks for any pre-existing tables
  const userCols = await getColumnNames('users');
  await ensureColumn('users', 'role_id', "VARCHAR(64) NOT NULL DEFAULT 'membre'", userCols);
  await ensureColumn('users', 'recovery_key_hash', 'VARCHAR(255) NULL', userCols);
  await ensureColumn('users', 'recovery_key_updated_at', 'DATETIME NULL', userCols);
  await ensureColumn('users', 'is_suspended', 'TINYINT(1) NOT NULL DEFAULT 0', userCols);
  await ensureColumn('users', 'self_suspended', 'TINYINT(1) NOT NULL DEFAULT 0', userCols);
  await ensureColumn('users', 'suspension_reason', "VARCHAR(500) NOT NULL DEFAULT ''", userCols);
  await ensureColumn('users', 'suspended_until', 'DATETIME NULL', userCols);
  await ensureColumn('users', 'suspended_at', 'DATETIME NULL', userCols);
  await ensureColumn('users', 'suspended_by_name', "VARCHAR(80) NOT NULL DEFAULT ''", userCols);
  await ensureColumn('users', 'suspension_appeal_status', "VARCHAR(24) NOT NULL DEFAULT 'none'", userCols);
  await ensureColumn('users', 'suspension_appeal_message', 'TEXT NULL', userCols);
  await ensureColumn('users', 'suspension_appeal_reply', 'TEXT NULL', userCols);
  await ensureColumn('users', 'suspension_appeal_created_at', 'DATETIME NULL', userCols);
  await ensureColumn('users', 'suspension_appeal_reviewed_by', "VARCHAR(80) NOT NULL DEFAULT ''", userCols);
  await ensureColumn('users', 'suspension_appeal_reviewed_at', 'DATETIME NULL', userCols);
  await ensureColumn('users', 'two_factor_enabled', 'TINYINT(1) NOT NULL DEFAULT 0', userCols);
  await ensureColumn('users', 'two_factor_code', 'VARCHAR(16) NULL', userCols);
  await ensureColumn('users', 'two_factor_expires_at', 'BIGINT NULL', userCols);
  await ensureColumn('users', 'two_factor_pending_token', 'VARCHAR(128) NULL', userCols);
  await ensureColumn('users', 'two_factor_attempts', 'INT NOT NULL DEFAULT 0', userCols);

  const adminCols = await getColumnNames('admins');
  await ensureColumn('admins', 'name', "VARCHAR(80) NOT NULL DEFAULT 'Staff Nocturna'", adminCols);
  await ensureColumn('admins', 'role_id', "VARCHAR(64) NOT NULL DEFAULT 'fondateur'", adminCols);
  await ensureColumn('admins', 'specialty', "VARCHAR(160) NOT NULL DEFAULT ''", adminCols);
  await ensureColumn('admins', 'show_on_team', 'TINYINT(1) NOT NULL DEFAULT 1', adminCols);
  await ensureColumn('admins', 'recovery_key_hash', 'VARCHAR(255) NULL', adminCols);
  await ensureColumn('admins', 'recovery_key_updated_at', 'DATETIME NULL', adminCols);

  const roleCols = await getColumnNames('staff_roles');
  await ensureColumn('staff_roles', 'name_html', 'TEXT NULL', roleCols);

  const channelCols = await getColumnNames('social_channels');
  await ensureColumn('social_channels', 'is_closed', 'TINYINT(1) NOT NULL DEFAULT 0', channelCols);
  await ensureColumn('social_channels', 'closed_reason', "VARCHAR(260) NOT NULL DEFAULT ''", channelCols);
  await ensureColumn('social_channels', 'closed_by_name', "VARCHAR(80) NOT NULL DEFAULT ''", channelCols);
  await ensureColumn('social_channels', 'closed_at', 'DATETIME NULL', channelCols);

  const badgeCols = await getColumnNames('badges');
  await ensureColumn('badges', 'rule_end_date', "VARCHAR(40) NOT NULL DEFAULT ''", badgeCols);

  const ticketCols = await getColumnNames('tickets');
  await ensureColumn('tickets', 'handled_by_admin_id', 'INT NULL', ticketCols);
  await ensureColumn('tickets', 'handled_by_admin_name', "VARCHAR(80) NOT NULL DEFAULT ''", ticketCols);
  await ensureColumn('tickets', 'auto_close_at', 'DATETIME NULL', ticketCols);
  await ensureColumn('tickets', 'closing_initiated_by', "VARCHAR(80) NOT NULL DEFAULT ''", ticketCols);
  await ensureColumn('tickets', 'rating_expires_at', 'DATETIME NULL', ticketCols);
  await ensureColumn('tickets', 'rating_dismissed', 'TINYINT(1) NOT NULL DEFAULT 0', ticketCols);

  const ticketMsgCols = await getColumnNames('ticket_messages');
  await ensureColumn('ticket_messages', 'admin_id', 'INT NULL', ticketMsgCols);
}
