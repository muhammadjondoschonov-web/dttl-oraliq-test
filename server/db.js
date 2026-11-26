import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
for (const envFile of ['.env.local', '.env']) {
  const envPath = path.resolve(__dirname, '..', envFile);
  if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  }
}

const DEFAULT_SETTINGS = {
  timer_minutes: '30',
  pin_required: 'false',
  exam_active: 'true',
  show_review: 'false',
};

let mode = null; // 'pg' | 'sqlite'
let pool = null;
let sqliteDb = null;
let initPromise = null;

export async function ensureDb() {
  if (!initPromise) {
    initPromise = initDbInternal().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

function normalizePgUrl(rawUrl) {
  if (!rawUrl) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.searchParams.get('sslmode') === 'require' && !parsed.searchParams.has('uselibpqcompat')) {
      parsed.searchParams.set('uselibpqcompat', 'true');
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

async function pgQuery(text, params = []) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await pool.query(text, params);
    } catch (err) {
      const transient =
        err?.code === 'ECONNRESET' ||
        err?.code === 'ETIMEDOUT' ||
        err?.code === 'EPIPE' ||
        err?.code === '57P01' ||
        err?.message?.includes('Connection terminated');
      if (!transient || attempt === 2) throw err;
      await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
    }
  }
}

async function initDbInternal() {
  const databaseUrl = normalizePgUrl(process.env.DATABASE_URL?.trim());
  const unpooledUrl = normalizePgUrl(process.env.DATABASE_URL_UNPOOLED?.trim()) || databaseUrl;
  if (databaseUrl) {
    const pg = await import('pg');
    const Pool = pg.default?.Pool || pg.Pool;
    const Client = pg.default?.Client || pg.Client;
    const needsSsl =
      !databaseUrl.includes('localhost') &&
      !databaseUrl.includes('127.0.0.1') &&
      !databaseUrl.includes('sslmode=disable');

    // Use direct/unpooled connection for schema DDL per Neon best practices,
    // and pooled connection (-pooler) for runtime application queries.
    const schemaClient = new Client({
      connectionString: unpooledUrl,
      ssl: needsSsl ? { rejectUnauthorized: false } : false,
      connectionTimeoutMillis: 15000,
    });
    await schemaClient.connect();
    try {
      await schemaClient.query(`
        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
      `);

      await schemaClient.query(`
        CREATE TABLE IF NOT EXISTS attempts (
          id SERIAL PRIMARY KEY,
          taker_student_id INTEGER NOT NULL UNIQUE,
          taker_name TEXT NOT NULL,
          taker_group TEXT NOT NULL,
          author_student_id INTEGER NOT NULL,
          author_name TEXT NOT NULL,
          author_group TEXT NOT NULL,
          question_order_json TEXT NOT NULL,
          answers_json TEXT NOT NULL DEFAULT '{}',
          score INTEGER NOT NULL DEFAULT 0,
          total_questions INTEGER NOT NULL DEFAULT 30,
          status TEXT NOT NULL DEFAULT 'in_progress',
          started_at TEXT NOT NULL,
          submitted_at TEXT,
          time_spent_seconds INTEGER NOT NULL DEFAULT 0
        );
      `);

      for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
        await schemaClient.query(
          `INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING`,
          [k, v]
        );
      }
    } finally {
      await schemaClient.end();
    }

    pool = new Pool({
      connectionString: databaseUrl,
      ssl: needsSsl ? { rejectUnauthorized: false } : false,
      max: 10,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
    });
    pool.on('error', (err) => {
      console.error('PG pool idle client error:', err.message);
    });
    mode = 'pg';
    return;
  }

  // Local SQLite fallback via Node 22 built-in node:sqlite
  const { DatabaseSync } = await import('node:sqlite');
  const dataDir = path.resolve(__dirname, '..', 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'exam.db');
  sqliteDb = new DatabaseSync(dbPath);
  mode = 'sqlite';

  sqliteDb.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      taker_student_id INTEGER NOT NULL UNIQUE,
      taker_name TEXT NOT NULL,
      taker_group TEXT NOT NULL,
      author_student_id INTEGER NOT NULL,
      author_name TEXT NOT NULL,
      author_group TEXT NOT NULL,
      question_order_json TEXT NOT NULL,
      answers_json TEXT NOT NULL DEFAULT '{}',
      score INTEGER NOT NULL DEFAULT 0,
      total_questions INTEGER NOT NULL DEFAULT 30,
      status TEXT NOT NULL DEFAULT 'in_progress',
      started_at TEXT NOT NULL,
      submitted_at TEXT,
      time_spent_seconds INTEGER NOT NULL DEFAULT 0
    );
  `);

  const insertSetting = sqliteDb.prepare(
    `INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`
  );
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    insertSetting.run(k, v);
  }
}

export function getDbMode() {
  return mode || (process.env.DATABASE_URL ? 'pg' : 'sqlite');
}

export async function getSettings() {
  await ensureDb();
  let rows;
  if (mode === 'pg') {
    const res = await pgQuery(`SELECT key, value FROM settings`);
    rows = res.rows;
  } else {
    rows = sqliteDb.prepare(`SELECT key, value FROM settings`).all();
  }
  const map = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    map[r.key] = r.value;
  }
  return {
    timerMinutes: Number(map.timer_minutes) || 0,
    pinRequired: map.pin_required === 'true',
    examActive: map.exam_active !== 'false',
    showReview: map.show_review === 'true',
  };
}

export async function updateSettings(patch) {
  await ensureDb();
  const updates = [];
  if (patch.timerMinutes !== undefined) {
    const mins = Math.max(0, Math.min(180, Math.round(Number(patch.timerMinutes) || 0)));
    updates.push(['timer_minutes', String(mins)]);
  }
  if (patch.pinRequired !== undefined) {
    updates.push(['pin_required', patch.pinRequired ? 'true' : 'false']);
  }
  if (patch.examActive !== undefined) {
    updates.push(['exam_active', patch.examActive ? 'true' : 'false']);
  }
  if (patch.showReview !== undefined) {
    updates.push(['show_review', patch.showReview ? 'true' : 'false']);
  }

  if (mode === 'pg') {
    for (const [k, v] of updates) {
      await pgQuery(
        `INSERT INTO settings (key, value) VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [k, v]
      );
    }
  } else {
    const stmt = sqliteDb.prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    );
    for (const [k, v] of updates) {
      stmt.run(k, v);
    }
  }
  return getSettings();
}

export async function getAttemptByTakerId(takerStudentId) {
  await ensureDb();
  if (mode === 'pg') {
    const res = await pgQuery(
      `SELECT * FROM attempts WHERE taker_student_id = $1 LIMIT 1`,
      [takerStudentId]
    );
    return res.rows[0] || null;
  }
  return (
    sqliteDb
      .prepare(`SELECT * FROM attempts WHERE taker_student_id = ? LIMIT 1`)
      .get(takerStudentId) || null
  );
}

export async function getAllAttempts() {
  await ensureDb();
  if (mode === 'pg') {
    const res = await pgQuery(
      `SELECT * FROM attempts ORDER BY submitted_at DESC NULLS LAST, started_at DESC`
    );
    return res.rows;
  }
  return sqliteDb
    .prepare(
      `SELECT * FROM attempts ORDER BY CASE WHEN submitted_at IS NULL THEN 1 ELSE 0 END, submitted_at DESC, started_at DESC`
    )
    .all();
}

export async function createAttempt(attempt) {
  await ensureDb();
  const params = [
    attempt.takerStudentId,
    attempt.takerName,
    attempt.takerGroup,
    attempt.authorStudentId,
    attempt.authorName,
    attempt.authorGroup,
    JSON.stringify(attempt.questionOrder),
    JSON.stringify(attempt.answers || {}),
    attempt.totalQuestions,
    attempt.startedAt,
  ];

  if (mode === 'pg') {
    const res = await pgQuery(
      `INSERT INTO attempts (
         taker_student_id, taker_name, taker_group,
         author_student_id, author_name, author_group,
         question_order_json, answers_json, total_questions, status, started_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'in_progress',$10)
       ON CONFLICT (taker_student_id) DO NOTHING
       RETURNING *`,
      params
    );
    if (res.rows[0]) return res.rows[0];
    return getAttemptByTakerId(attempt.takerStudentId);
  }

  sqliteDb
    .prepare(
      `INSERT OR IGNORE INTO attempts (
         taker_student_id, taker_name, taker_group,
         author_student_id, author_name, author_group,
         question_order_json, answers_json, total_questions, status, started_at
       ) VALUES (?,?,?,?,?,?,?,?,?,'in_progress',?)`
    )
    .run(...params);
  return getAttemptByTakerId(attempt.takerStudentId);
}

export async function updateAttemptAnswers(takerStudentId, answers) {
  await ensureDb();
  const answersJson = JSON.stringify(answers);
  if (mode === 'pg') {
    const res = await pgQuery(
      `UPDATE attempts SET answers_json = $1
       WHERE taker_student_id = $2 AND status = 'in_progress'
       RETURNING *`,
      [answersJson, takerStudentId]
    );
    return res.rows[0] || null;
  }
  sqliteDb
    .prepare(
      `UPDATE attempts SET answers_json = ?
       WHERE taker_student_id = ? AND status = 'in_progress'`
    )
    .run(answersJson, takerStudentId);
  return getAttemptByTakerId(takerStudentId);
}

export async function completeAttempt(takerStudentId, { answers, score, submittedAt, timeSpentSeconds }) {
  await ensureDb();
  const answersJson = JSON.stringify(answers);
  if (mode === 'pg') {
    const res = await pgQuery(
      `UPDATE attempts
       SET answers_json = $1,
           score = $2,
           status = 'completed',
           submitted_at = $3,
           time_spent_seconds = $4
       WHERE taker_student_id = $5 AND status = 'in_progress'
       RETURNING *`,
      [answersJson, score, submittedAt, timeSpentSeconds, takerStudentId]
    );
    return res.rows[0] || getAttemptByTakerId(takerStudentId);
  }
  sqliteDb
    .prepare(
      `UPDATE attempts
       SET answers_json = ?,
           score = ?,
           status = 'completed',
           submitted_at = ?,
           time_spent_seconds = ?
       WHERE taker_student_id = ? AND status = 'in_progress'`
    )
    .run(answersJson, score, submittedAt, timeSpentSeconds, takerStudentId);
  return getAttemptByTakerId(takerStudentId);
}

export async function deleteAttemptByTakerId(takerStudentId) {
  await ensureDb();
  if (mode === 'pg') {
    await pgQuery(`DELETE FROM attempts WHERE taker_student_id = $1`, [takerStudentId]);
    return;
  }
  sqliteDb.prepare(`DELETE FROM attempts WHERE taker_student_id = ?`).run(takerStudentId);
}

export async function deleteAllAttempts() {
  await ensureDb();
  if (mode === 'pg') {
    await pgQuery(`DELETE FROM attempts`);
    return;
  }
  sqliteDb.prepare(`DELETE FROM attempts`).run();
}

export async function closeDb() {
  if (pool) {
    await pool.end();
    pool = null;
  }
  if (sqliteDb) {
    sqliteDb.close();
    sqliteDb = null;
  }
  initPromise = null;
}

