import ExcelJS from 'exceljs'
import { writeXlsxFile } from '@/services/export'
import { formatDate } from '@/utils/format'
import {
  formatScanType,
  SUMMARY_METRIC_FORMULAS,
  type SummaryMetricKey,
} from '@/utils/summary-report'
import { i18n } from '@/i18n'
import type { ViewSummaryReport } from '@/types/api'

type SummaryExportKey =
  | 'startDate'
  | 'endDate'
  | 'warehouseName'
  | 'scanType'
  | SummaryMetricKey

const FROZEN_EXPORT_KEYS = ['startDate', 'endDate', 'warehouseName', 'scanType'] as const
const METRIC_EXPORT_KEYS = Object.keys(SUMMARY_METRIC_FORMULAS) as SummaryMetricKey[]

const SUMMARY_EXPORT_KEYS: SummaryExportKey[] = [...FROZEN_EXPORT_KEYS, ...METRIC_EXPORT_KEYS]

const HEADER_FILL: Record<SummaryExportKey, string> = {
  startDate: 'FFDAE9F8',
  endDate: 'FFDAE9F8',
  warehouseName: 'FFDAE9F8',
  scanType: 'FFDAE9F8',
  scannedCount: 'FFC0E6F5',
  damagedCount: 'FFC0E6F5',
  validStorageCount: 'FFC0E6F5',
  invalidStorageCount: 'FFC0E6F5',
  notFoundScannedCount: 'FFC0E6F5',
  unscannedStorageCount: 'FFFBE2D5',
  erpTotalCount: 'FFFBE2D5',
  validStorageRate: 'FFFFFFCC',
  invalidStorageRate: 'FFFFFFCC',
  notFoundStorageRate: 'FFFFFFCC',
  unscannedStorageRate: 'FFFFFFCC',
  damagedRate: 'FFFFFFCC',
}

const COLUMN_WIDTH: Record<SummaryExportKey, number> = {
  startDate: 18,
  endDate: 18,
  warehouseName: 25,
  scanType: 25,
  scannedCount: 25,
  damagedCount: 25,
  validStorageCount: 25,
  invalidStorageCount: 25,
  notFoundScannedCount: 25,
  unscannedStorageCount: 25,
  erpTotalCount: 25,
  validStorageRate: 25,
  invalidStorageRate: 25,
  notFoundStorageRate: 25,
  unscannedStorageRate: 25,
  damagedRate: 25,
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
}

const BASE_FONT: Partial<ExcelJS.Font> = { name: 'Aptos Narrow', size: 12 }
const HEADER_FONT: Partial<ExcelJS.Font> = { ...BASE_FONT, bold: true }
const RED_FONT: Partial<ExcelJS.Font> = { ...BASE_FONT, color: { argb: 'FFDC2626' } }

const FROZEN_COL_COUNT = 1 + FROZEN_EXPORT_KEYS.length

function headerLabel(key: SummaryExportKey) {
  return String(i18n.global.t(`summaryReport.${key}`))
}

function formatCellValue(row: ViewSummaryReport, key: SummaryExportKey): string | number {
  if (key === 'startDate' || key === 'endDate') {
    return formatDate(row[key]) || ''
  }
  if (key === 'scanType') {
    return formatScanType(row.scanType)
  }
  if (key === 'warehouseName') {
    return row.warehouseName?.trim() || ''
  }
  const value = row[key]
  if (value == null || Number.isNaN(value)) return ''
  if (
    key === 'validStorageRate' ||
    key === 'invalidStorageRate' ||
    key === 'notFoundStorageRate' ||
    key === 'unscannedStorageRate' ||
    key === 'damagedRate'
  ) {
    return `${value}%`
  }
  return value
}

function isRedValue(row: ViewSummaryReport, key: SummaryExportKey): boolean {
  const rate = (value: number | null | undefined) => value ?? null
  switch (key) {
    case 'validStorageCount':
      return rate(row.validStorageRate) === 0
    case 'invalidStorageCount':
      return (rate(row.invalidStorageRate) ?? 0) > 0
    case 'notFoundScannedCount':
      return (rate(row.notFoundScannedCount) ?? 0) > 0
    case 'unscannedStorageCount':
      return (rate(row.unscannedStorageCount) ?? 0) > 0
    case 'validStorageRate': {
      const value = rate(row.validStorageRate)
      return value != null && value >= 0 && value < 100
    }
    case 'invalidStorageRate':
      return (rate(row.invalidStorageRate) ?? 0) > 0
    case 'notFoundStorageRate':
      return (rate(row.notFoundStorageRate) ?? 0) > 0
    case 'unscannedStorageRate':
      return (rate(row.unscannedStorageRate) ?? 0) > 0
    case 'damagedRate':
      return (rate(row.damagedRate) ?? 0) > 0
    default:
      return false
  }
}

function styleHeaderCell(cell: ExcelJS.Cell, fillArgb?: string) {
  if (fillArgb) {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: fillArgb },
    }
  }
  cell.font = HEADER_FONT
  cell.border = THIN_BORDER
  cell.alignment = {
    vertical: 'middle',
    horizontal: 'center',
    wrapText: true,
  }
}

function styleDataCell(cell: ExcelJS.Cell, font: Partial<ExcelJS.Font> = BASE_FONT) {
  cell.border = THIN_BORDER
  cell.alignment = {
    vertical: 'middle',
    horizontal: 'center',
    wrapText: true,
  }
  cell.font = font
}

export async function exportSummaryReportWorkbook(filename: string, rows: ViewSummaryReport[]) {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Summary')

  ws.getColumn(1).width = 8
  SUMMARY_EXPORT_KEYS.forEach((key, index) => {
    ws.getColumn(index + 2).width = COLUMN_WIDTH[key]
  })

  const titleRow = ws.addRow(['#', ...SUMMARY_EXPORT_KEYS.map((key) => headerLabel(key))])
  const locale = (i18n.global.locale as unknown as { value: string }).value
  titleRow.height = locale === 'zh-TW' ? 80 : 120
  styleHeaderCell(titleRow.getCell(1))
  SUMMARY_EXPORT_KEYS.forEach((key, index) => {
    styleHeaderCell(titleRow.getCell(index + 2), HEADER_FILL[key])
  })

  const formulaRow = ws.addRow([
    '',
    ...FROZEN_EXPORT_KEYS.map(() => ''),
    ...METRIC_EXPORT_KEYS.map((key) => SUMMARY_METRIC_FORMULAS[key]),
  ])
  formulaRow.height = 30
  for (let col = 1; col <= FROZEN_COL_COUNT; col += 1) {
    styleHeaderCell(formulaRow.getCell(col), col === 1 ? undefined : HEADER_FILL[FROZEN_EXPORT_KEYS[col - 2]])
  }
  METRIC_EXPORT_KEYS.forEach((key, index) => {
    styleHeaderCell(formulaRow.getCell(FROZEN_COL_COUNT + index + 1), HEADER_FILL[key])
  })

  for (let col = 1; col <= FROZEN_COL_COUNT; col += 1) {
    ws.mergeCells(1, col, 2, col)
    styleHeaderCell(ws.getCell(1, col), col === 1 ? undefined : HEADER_FILL[FROZEN_EXPORT_KEYS[col - 2]])
  }

  rows.forEach((row, index) => {
    const excelRow = ws.addRow([
      index + 1,
      ...SUMMARY_EXPORT_KEYS.map((key) => formatCellValue(row, key)),
    ])
    excelRow.height = 35
    styleDataCell(excelRow.getCell(1))
    SUMMARY_EXPORT_KEYS.forEach((key, keyIndex) => {
      styleDataCell(
        excelRow.getCell(keyIndex + 2),
        isRedValue(row, key) ? RED_FONT : BASE_FONT,
      )
    })
  })

  await writeXlsxFile(filename, wb)
  return rows.length
}
