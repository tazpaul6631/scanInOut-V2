import { Capacitor } from '@capacitor/core'
import {
  CapacitorSQLite,
  SQLiteConnection,
  type SQLiteDBConnection,
} from '@capacitor-community/sqlite'
import initSqlJs from 'sql.js/dist/sql-wasm.js'
import type { Database as SqlJsDatabase } from 'sql.js'
import { SCHEMA_STATEMENTS, SCHEMA_VERSION } from '@/storage/schema'
import { persistFlag, writeBinaryFile, readBinaryFile, fileExists } from '@/storage/files'
import { trError } from '@/i18n'

const DB_NAME = 'scaninoutv2'
const WEB_DB_PATH = 'db/scaninoutv2.db'

type BindValue = string | number | null

let nativeDb: SQLiteDBConnection | null = null
let webDb: SqlJsDatabase | null = null
let persistTimer: ReturnType<typeof setTimeout> | null = null
let ready = false

function isNative(): boolean {
  return Capacitor.isNativePlatform()
}

async function persistWebDb(): Promise<void> {
  if (!webDb) return
  const bytes = webDb.export()
  await writeBinaryFile(WEB_DB_PATH, bytes)
}

function schedulePersist(): void {
  if (isNative() || !webDb) return
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    void persistWebDb()
  }, 250)
}

async function initNative(): Promise<void> {
  const sqlite = new SQLiteConnection(CapacitorSQLite)
  await sqlite.checkConnectionsConsistency()
  const connected = await sqlite.isConnection(DB_NAME, false)
  if (connected.result) {
    nativeDb = await sqlite.retrieveConnection(DB_NAME, false)
  } else {
    nativeDb = await sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false)
    await nativeDb.open()
  }
  // Android execSQL cannot run PRAGMA statements that return rows.
  await nativeDb.query('PRAGMA journal_mode = WAL;')
  await nativeDb.query('PRAGMA synchronous = FULL;')
}

async function initWeb(): Promise<void> {
  await persistFlag()
  const factory =
    typeof initSqlJs === 'function'
      ? initSqlJs
      : (initSqlJs as unknown as { default: typeof initSqlJs }).default
  const SQL = await factory({
    locateFile: (file: string) => `/${file}`,
  })

  if (await fileExists(WEB_DB_PATH)) {
    const blob = await readBinaryFile(WEB_DB_PATH)
    const buffer = new Uint8Array(await blob.arrayBuffer())
    webDb = new SQL.Database(buffer)
  } else {
    webDb = new SQL.Database()
  }
}

async function ensureColumn(table: string, column: string, ddl: string): Promise<void> {
  const cols = await query<{ name: string }>(`PRAGMA table_info(${table})`)
  if (cols.some((c) => c.name === column)) return
  await execute(ddl)
}

async function migrateSchema(fromVersion: number): Promise<void> {
  if (fromVersion < 2) {
    await ensureColumn(
      'scan_logs',
      'direction',
      `ALTER TABLE scan_logs ADD COLUMN direction TEXT NOT NULL DEFAULT 'in'`,
    )
  }
  if (fromVersion < 3) {
    await ensureColumn(
      'scan_logs',
      'location',
      `ALTER TABLE scan_logs ADD COLUMN location TEXT NOT NULL DEFAULT ''`,
    )
    await ensureColumn(
      'scan_logs',
      'user_code',
      `ALTER TABLE scan_logs ADD COLUMN user_code TEXT`,
    )
    await execute(`CREATE INDEX IF NOT EXISTS idx_scan_logs_value ON scan_logs(value)`)
    await execute(`CREATE INDEX IF NOT EXISTS idx_scan_logs_location ON scan_logs(location)`)
  }
  if (fromVersion < 4) {
    await ensureColumn(
      'scan_logs',
      'synced',
      `ALTER TABLE scan_logs ADD COLUMN synced INTEGER NOT NULL DEFAULT 0`,
    )
    await execute(`CREATE INDEX IF NOT EXISTS idx_scan_logs_synced ON scan_logs(synced)`)
  }
  if (fromVersion < 5) {
    await ensureColumn(
      'scan_logs',
      'status',
      `ALTER TABLE scan_logs ADD COLUMN status INTEGER NOT NULL DEFAULT 0`,
    )
    await execute(`CREATE INDEX IF NOT EXISTS idx_scan_logs_status ON scan_logs(status)`)
  }
  if (fromVersion < 6) {
    await ensureBoxStateArtifacts()
  }
}

/** Idempotent: safe to call every init / after HMR when schema_meta already ≥ 6. */
async function ensureBoxStateArtifacts(): Promise<void> {
  await ensureColumn(
    'scan_logs',
    'box_state',
    `ALTER TABLE scan_logs ADD COLUMN box_state TEXT NOT NULL DEFAULT ''`,
  )
  await execute(
    `CREATE TABLE IF NOT EXISTS box_state_base (
      id INTEGER PRIMARY KEY,
      code TEXT,
      name TEXT
    )`,
  )
}

async function applySchema(): Promise<void> {
  for (const statement of SCHEMA_STATEMENTS) {
    await execute(statement)
  }
  const rows = await query<{ version: number }>('SELECT version FROM schema_meta LIMIT 1')
  if (!rows.length) {
    await migrateSchema(0)
    await run('INSERT INTO schema_meta (version) VALUES (?)', [SCHEMA_VERSION])
    await ensureBoxStateArtifacts()
    return
  }
  const current = Number(rows[0]?.version ?? 0)
  if (current < SCHEMA_VERSION) {
    await migrateSchema(current)
    await run('UPDATE schema_meta SET version = ?', [SCHEMA_VERSION])
  }
  await ensureBoxStateArtifacts()
}

export async function initDatabase(): Promise<void> {
  if (ready) return
  if (isNative()) {
    await initNative()
  } else {
    await initWeb()
  }
  await applySchema()
  ready = true
}

/** Re-run idempotent column/table ensures (e.g. after HMR when init already ran). */
export async function ensureSchema(): Promise<void> {
  if (!ready) {
    await initDatabase()
    return
  }
  await ensureBoxStateArtifacts()
}

export async function query<T = Record<string, unknown>>(
  sql: string,
  params: BindValue[] = [],
): Promise<T[]> {
  if (isNative()) {
    if (!nativeDb) throw new Error(trError('sqliteNative'))
    const result = await nativeDb.query(sql, params)
    return (result.values ?? []) as T[]
  }
  if (!webDb) throw new Error(trError('sqliteWeb'))
  const stmt = webDb.prepare(sql)
  stmt.bind(params)
  const rows: T[] = []
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T)
  }
  stmt.free()
  return rows
}

export async function run(sql: string, params: BindValue[] = []): Promise<void> {
  if (isNative()) {
    if (!nativeDb) throw new Error(trError('sqliteNative'))
    await nativeDb.run(sql, params)
    return
  }
  if (!webDb) throw new Error(trError('sqliteWeb'))
  webDb.run(sql, params)
  schedulePersist()
}

export async function execute(sql: string): Promise<void> {
  if (isNative()) {
    if (!nativeDb) throw new Error(trError('sqliteNative'))
    await nativeDb.execute(sql)
    return
  }
  if (!webDb) throw new Error(trError('sqliteWeb'))
  webDb.exec(sql)
  schedulePersist()
}

export async function withTransaction(work: () => Promise<void>): Promise<void> {
  await execute('BEGIN')
  try {
    await work()
    await execute('COMMIT')
  } catch (error) {
    await execute('ROLLBACK')
    throw error
  }
}

/**
 * One transaction for a batch. Android uses the plugin transaction API.
 * `execute('BEGIN'/'COMMIT')` closes its own transaction and then COMMIT fails.
 */
export async function runInTransaction(
  statements: { sql: string; params?: BindValue[] }[],
): Promise<void> {
  if (!statements.length) return
  if (isNative()) {
    if (!nativeDb) throw new Error(trError('sqliteNative'))
    await nativeDb.executeTransaction(
      statements.map((statement) => ({
        statement: statement.sql,
        values: statement.params ?? [],
      })),
    )
    return
  }
  if (!webDb) throw new Error(trError('sqliteWeb'))
  webDb.exec('BEGIN')
  try {
    for (const statement of statements) {
      webDb.run(statement.sql, statement.params ?? [])
    }
    webDb.exec('COMMIT')
  } catch (error) {
    try {
      webDb.exec('ROLLBACK')
    } catch {
      // no open transaction
    }
    throw error
  }
  schedulePersist()
}

/** One native executeSet. Avoids one bridge call per row. */
export async function runStatementSet(
  statements: { sql: string; params?: BindValue[] }[],
): Promise<void> {
  if (!statements.length) return
  if (isNative()) {
    if (!nativeDb) throw new Error(trError('sqliteNative'))
    await nativeDb.executeSet(
      statements.map((statement) => ({
        statement: statement.sql,
        values: statement.params ?? [],
      })),
      true,
    )
    return
  }
  if (!webDb) throw new Error(trError('sqliteWeb'))
  webDb.exec('BEGIN')
  try {
    for (const statement of statements) {
      webDb.run(statement.sql, statement.params ?? [])
    }
    webDb.exec('COMMIT')
  } catch (error) {
    try {
      webDb.exec('ROLLBACK')
    } catch {
      // no open transaction
    }
    throw error
  }
  schedulePersist()
}

export async function exportSqliteBytes(): Promise<Uint8Array> {
  if (isNative()) {
    if (!nativeDb) throw new Error(trError('sqliteNative'))
    const json = await nativeDb.exportToJson('full')
    const text = JSON.stringify(json.export || json)
    return new TextEncoder().encode(text)
  }
  if (!webDb) throw new Error(trError('sqliteWeb'))
  await persistWebDb()
  return webDb.export()
}

export async function flushDatabase(): Promise<void> {
  if (!isNative()) await persistWebDb()
}

export function isDatabaseReady(): boolean {
  return ready
}
