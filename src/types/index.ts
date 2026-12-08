export type SyncStatus = 'synced' | 'pending' | 'conflict'
export type ScanKind = 'qr' | 'barcode' | 'nfc' | 'manual'
export type ScanDirection = 'in' | 'out'
export type OutboxAction = 'create' | 'update' | 'delete'
export type OutboxEntity = 'product' | 'media' | 'scale_reading' | 'scan'

export interface Product {
  id: string
  sku: string
  name: string
  barcode: string | null
  price: number
  stock: number
  weight: number | null
  unit: string
  note: string | null
  updatedAt: number
  deletedAt: number | null
  syncStatus: SyncStatus
}

export interface OutboxItem {
  id: string
  entity: OutboxEntity
  action: OutboxAction
  payload: string
  createdAt: number
  retries: number
}

export interface ScanLog {
  id: string
  kind: ScanKind
  value: string
  format: string | null
  direction: ScanDirection
  location: string
  userCode: string | null
  userEmail: string | null
  createdAt: number
  /** 0 = active scan, -1 = pending/confirmed delete */
  status: number
  synced: boolean
  boxState: string
}

export interface Session {
  email: string
  loggedInAt: number
  userId?: string
  code?: string
  name?: string
  roleId?: string
  roleName?: string
  isAdmin?: boolean
  accessToken?: string
  refreshToken?: string
  warehouse?: string
  scanType?: string
}

export interface AppSettings {
  apiUrl: string
  companyName: string
  scaleBaudRate: number
  bleServiceUuid: string
  bleCharacteristicUuid: string
  autoBackupMinutes: number
  locale: string
}

export interface DashboardStats {
  products: number
  pending: number
  scans: number
  media: number
  lastBackupAt: number | null
}

export interface ScanResult {
  value: string
  format: string
  kind: ScanKind
  direction?: ScanDirection
}
