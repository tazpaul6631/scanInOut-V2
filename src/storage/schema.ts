export const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS schema_meta (
    version INTEGER PRIMARY KEY
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    sku TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    barcode TEXT,
    price REAL NOT NULL DEFAULT 0,
    stock INTEGER NOT NULL DEFAULT 0,
    weight REAL,
    unit TEXT NOT NULL DEFAULT 'pcs',
    note TEXT,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER,
    sync_status TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS outbox (
    id TEXT PRIMARY KEY,
    entity TEXT NOT NULL,
    action TEXT NOT NULL,
    payload TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    retries INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS scan_logs (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    value TEXT NOT NULL,
    format TEXT,
    direction TEXT NOT NULL DEFAULT 'in',
    location TEXT NOT NULL DEFAULT '',
    user_code TEXT,
    created_at INTEGER NOT NULL,
    synced INTEGER NOT NULL DEFAULT 0,
    status INTEGER NOT NULL DEFAULT 0,
    box_state TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS idx_scan_logs_value ON scan_logs(value)`,
  `CREATE INDEX IF NOT EXISTS idx_scan_logs_location ON scan_logs(location)`,
  `CREATE INDEX IF NOT EXISTS idx_scan_logs_synced ON scan_logs(synced)`,
  `CREATE INDEX IF NOT EXISTS idx_scan_logs_status ON scan_logs(status)`,
  `CREATE TABLE IF NOT EXISTS box_state_base (
    id INTEGER PRIMARY KEY,
    code TEXT,
    name TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode)`,
  `CREATE INDEX IF NOT EXISTS idx_products_sync ON products(sync_status)`,
  `CREATE INDEX IF NOT EXISTS idx_outbox_created ON outbox(created_at)`,
  `CREATE TABLE IF NOT EXISTS storage_name_inventory (
    name TEXT PRIMARY KEY
  )`,
  `CREATE TABLE IF NOT EXISTS storage_name_temporary (
    name TEXT PRIMARY KEY
  )`,
]

export const SCHEMA_VERSION = 6
