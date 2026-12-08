export const SCAN_TYPE_ZH_PREFIX: Record<string, string> = {
  'Kiểm kê': '盤點',
  'Xuất kho': '出庫',
  'Nhập kho': '入庫',
  'Lưu tạm': '暫存',
}

export function formatScanType(value: string | null | undefined): string {
  const text = value?.trim() || ''
  if (!text) return ''
  const prefix = SCAN_TYPE_ZH_PREFIX[text]
  return prefix ? `${prefix} — ${text}` : text
}

export function isTemporaryScanType(value: string | null | undefined) {
  return value?.trim() === 'Lưu tạm'
}

export const SUMMARY_METRIC_FORMULAS = {
  scannedCount: '(A)',
  damagedCount: '(B)',
  // validStorageCount: '(C)',
  notFoundScannedCount: '(C)',
  invalidStorageCount: '(D)',
  unscannedStorageCount: '(E)',
  erpTotalCount: '(F)',
  // validStorageRate: '(H) = C/A',
  // invalidStorageRate: '(I) = D/A',
  // notFoundStorageRate: '(J) = E/A',
  // unscannedStorageRate: '(K) = F/G',
  // damagedRate: '(L) = B/A',
} as const

export type SummaryMetricKey = keyof typeof SUMMARY_METRIC_FORMULAS

/** Fixed column order shared by DataTable header and Excel export. */
export const SUMMARY_METRIC_KEYS: SummaryMetricKey[] = [
  'scannedCount',
  'damagedCount',
  'notFoundScannedCount',
  'invalidStorageCount',
  'unscannedStorageCount',
  'erpTotalCount',
]
