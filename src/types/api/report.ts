export interface SummaryReportRequest {
  scanAtFrom?: string | null
  scanAtTo?: string | null
  IsStockOut?: boolean | null
}

export interface ViewSummaryReport {
  stt?: number | null
  startDate?: string | null
  endDate?: string | null
  scanType?: string | null
  warehouseName?: string | null
  scannedCount?: number | null
  damagedCount?: number | null
  validStorageCount?: number | null
  invalidStorageCount?: number | null
  notFoundScannedCount?: number | null
  unscannedStorageCount?: number | null
  erpTotalCount?: number | null
  validStorageRate?: number | null
  invalidStorageRate?: number | null
  notFoundStorageRate?: number | null
  unscannedStorageRate?: number | null
  damagedRate?: number | null
}
