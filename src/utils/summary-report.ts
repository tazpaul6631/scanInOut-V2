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

export const SUMMARY_METRIC_FORMULAS = {
  scannedCount: '(A) = C+D+E',
  damagedCount: '(B)',
  validStorageCount: '(C)',
  invalidStorageCount: '(D)',
  notFoundScannedCount: '(E)',
  unscannedStorageCount: '(F)',
  erpTotalCount: '(G)',
  validStorageRate: '(H) = C/A',
  invalidStorageRate: '(I) = D/A',
  notFoundStorageRate: '(J) = E/A',
  unscannedStorageRate: '(K) = F/G',
  damagedRate: '(L) = B/A',
} as const

export type SummaryMetricKey = keyof typeof SUMMARY_METRIC_FORMULAS
