<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from 'primevue/usetoast'
import dayjs from 'dayjs'
import Checkbox from 'primevue/checkbox'
import DatePicker from 'primevue/datepicker'
import FloatLabel from 'primevue/floatlabel'
import Skeleton from 'primevue/skeleton'
import ColumnGroup from 'primevue/columngroup'
import Row from 'primevue/row'
import Button from '@/components/ui/AppButton.vue'
import DataTable from '@/components/ui/AppDataTable.vue'
import Column from '@/components/ui/AppColumn.vue'
import { querySummaryReport } from '@/services/api/report'
import { readApiFailure } from '@/services/api/error'
import { exportSummaryReportWorkbook } from '@/services/summary-report-export'
import { formatDate, toLocalFileStamp } from '@/utils/format'
import { formatScanType, isTemporaryScanType, SUMMARY_METRIC_FORMULAS, SUMMARY_METRIC_KEYS } from '@/utils/summary-report'
import { detectDeviceShell, type DeviceShell } from '@/adapters/platform'
import type { SummaryReportRequest, ViewSummaryReport } from '@/types/api'

const { t } = useI18n()
const toast = useToast()
const rows = ref<ViewSummaryReport[]>([])
const loading = ref(false)
const exportingAll = ref(false)
function todayScanAtRange(): [Date, Date] {
  const today = dayjs().startOf('day').toDate()
  return [today, today]
}

const filterScanAt = ref<Date[] | null>(todayScanAtRange())
const isStockOut = ref(true)
const shell = ref<DeviceShell>(detectDeviceShell())
const compact = computed(() => shell.value === 'mobile')
const skeletonRows = Array.from({ length: 8 }, (_, index) => ({ stt: -(index + 1) }))
const tableRows = computed(() => (loading.value ? skeletonRows : rows.value))

const COL_W = {
  130: 'width: 130px; min-width: 130px; max-width: 130px',
  140: 'width: 140px; min-width: 140px; max-width: 140px',
  160: 'width: 160px; min-width: 160px; max-width: 160px',
  180: 'width: 180px; min-width: 180px; max-width: 180px',
} as const

const COL_BG = {
  sky: 'background: rgb(218,233,248)',
  blue: 'background: rgb(192,230,245)',
  red: 'background: rgb(251,226,213)',
  yellow: 'background: rgb(255,255,204)',
} as const

type ColTone = keyof typeof COL_BG

function colHeaderStyle(tone: ColTone, width?: string) {
  return [COL_BG[tone], width, 'text-align: center'].filter(Boolean).join('; ')
}

const frozenHeaderCols = [
  { key: 'stt', headerStyle: 'text-align: center', bodyStyle: 'text-align: center' },
  { key: 'startDate', headerStyle: colHeaderStyle('sky', COL_W[130]), bodyStyle: COL_W[130] },
  { key: 'endDate', headerStyle: colHeaderStyle('sky', COL_W[130]), bodyStyle: COL_W[130] },
  { key: 'warehouseName', headerStyle: colHeaderStyle('sky', COL_W[160]), bodyStyle: COL_W[160] },
  { key: 'scanType', headerStyle: colHeaderStyle('sky', COL_W[180]), bodyStyle: COL_W[180] },
] as const

const METRIC_COL_META: Record<
  (typeof SUMMARY_METRIC_KEYS)[number],
  { tone: ColTone; width: string }
> = {
  scannedCount: { tone: 'blue', width: COL_W[140] },
  damagedCount: { tone: 'blue', width: COL_W[160] },
  notFoundScannedCount: { tone: 'blue', width: COL_W[180] },
  invalidStorageCount: { tone: 'blue', width: COL_W[160] },
  unscannedStorageCount: { tone: 'red', width: COL_W[160] },
  erpTotalCount: { tone: 'red', width: COL_W[160] },
}

const metricHeaderCols = SUMMARY_METRIC_KEYS.map((key) => ({
  key,
  ...METRIC_COL_META[key],
  formula: SUMMARY_METRIC_FORMULAS[key],
}))

function isCompleteScanAtRange(value: Date[] | null | undefined): value is [Date, Date] {
  return Boolean(value?.[0] && value?.[1])
}

function normalizeScanAtRange(
  value: Date | Date[] | (Date | null)[] | null | undefined,
): Date[] | null {
  if (!value) return null
  if (!Array.isArray(value)) return [value]
  const from = value[0] ?? null
  const to = value[1] ?? null
  if (!from && !to) return null
  return [from, to].filter((d): d is Date => d instanceof Date)
}

function formatNumber(value: number | null | undefined) {
  if (value == null || Number.isNaN(value)) return '—'
  return String(value)
}

function buildQueryParams(): SummaryReportRequest {
  const params: SummaryReportRequest = {}
  if (isCompleteScanAtRange(filterScanAt.value)) {
    const [from, to] = filterScanAt.value
    params.scanAtFrom = `${dayjs(from).format('YYYY-MM-DD')}T00:00:00`
    params.scanAtTo = `${dayjs(to).format('YYYY-MM-DD')}T23:59:59`
  }
  if (isStockOut.value) params.IsStockOut = false
  return params
}

function onStockOutChange(checked: boolean) {
  isStockOut.value = checked
  void load()
}

function onScanAtRangeUpdate(value: Date | Date[] | (Date | null)[] | null | undefined) {
  const next = normalizeScanAtRange(value)
  filterScanAt.value = next
  if (!next || isCompleteScanAtRange(next)) void load()
}

function refreshShell() {
  shell.value = detectDeviceShell()
}

async function load() {
  loading.value = true
  try {
    const res = await querySummaryReport(buildQueryParams())
    if (!res.success) {
      rows.value = []
      toast.add({
        severity: 'error',
        summary: res.message || t('summaryReport.loadError'),
        life: 3500,
      })
      return
    }
    rows.value = res.data ?? []
  } catch (err) {
    rows.value = []
    toast.add({
      severity: 'error',
      summary: readApiFailure(err) || t('summaryReport.loadError'),
      life: 3500,
    })
  } finally {
    loading.value = false
  }
}

async function exportExcelAll() {
  exportingAll.value = true
  try {
    if (!rows.value.length) {
      toast.add({ severity: 'warn', summary: t('summaryReport.emptyTitle'), life: 2500 })
      return
    }
    const filename = `summary-report-${toLocalFileStamp()}.xlsx`
    await exportSummaryReportWorkbook(filename, rows.value)
    toast.add({
      severity: 'success',
      summary: t('sync.exported', { file: filename }),
      life: 3500,
    })
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: readApiFailure(err) || (err instanceof Error ? err.message : String(err)),
      life: 3500,
    })
  } finally {
    exportingAll.value = false
  }
}

onMounted(() => {
  refreshShell()
  window.addEventListener('resize', refreshShell)
  void load()
})

onUnmounted(() => {
  window.removeEventListener('resize', refreshShell)
})
</script>

<template>
  <div class="page-fill summary-page" :data-shell="shell">
    <div class="page-fill-panel col-span-full rounded-2xl border border-line bg-white p-2.5 shadow-panel">
      <div class="mb-3 flex shrink-0 flex-nowrap items-center justify-end gap-2">
        <div class="flex min-w-0 items-center gap-2 border border-line rounded-lg p-1">
          <Checkbox :model-value="isStockOut" binary class="shrink-0" size="large"
            inputId="summary-report-stock-out-filter" @update:model-value="onStockOutChange" />
          <label for="summary-report-stock-out-filter"
            class="m-0 min-w-0 cursor-pointer whitespace-normal break-words text-ink">
            {{ t('scanResult.isStockOut') }}
          </label>
        </div>
        <FloatLabel variant="on" class="min-w-0 w-full max-w-64">
          <DatePicker id="summary-report-scan-at" v-model="filterScanAt" selection-mode="range" :manual-input="false"
            class="w-full min-w-0 max-w-full" size="small" date-format="dd/mm/yy" show-icon
            @update:model-value="onScanAtRangeUpdate" />
          <label for="summary-report-scan-at">{{ t('scanResult.scanAt') }}</label>
        </FloatLabel>
        <Button :label="compact ? undefined : t('scanResult.excelAll')" :ripple="false" icon="pi pi-file-export"
          class="shrink-0" size="small" :loading="exportingAll" :disabled="exportingAll"
          :aria-label="t('scanResult.excelAll')" @click="exportExcelAll" />
      </div>
      <div class="table-wrap-fill w-full max-w-full overflow-x-auto">
        <DataTable class="summary-report-table" :value="tableRows" data-key="stt" scrollable showGridlines
          :stripedRows="false" scroll-height="flex">
          <ColumnGroup type="header">
            <Row>
              <Column v-for="col in frozenHeaderCols" :key="col.key" :header="t(`summaryReport.${col.key}`)"
                :header-style="col.headerStyle" :body-style="col.bodyStyle" :rowspan="2" />
              <Column v-for="col in metricHeaderCols" :key="col.key" :header="t(`summaryReport.${col.key}`)"
                :header-style="colHeaderStyle(col.tone, col.width)" :body-style="`${col.width}; text-align: center`" />
            </Row>
            <Row>
              <Column v-for="col in metricHeaderCols" :key="`formula-${col.key}`" :header="col.formula"
                :header-style="colHeaderStyle(col.tone)" body-style="text-align: center" />
            </Row>
          </ColumnGroup>
          <Column field="stt" :show-filter-menu="false" :header-style="`text-align: center`"
            :body-style="`text-align: center`">
            <template #body="{ index }">
              <Skeleton v-if="loading" width="1.5rem" height="1rem" />
              <template v-else>{{ index + 1 }}</template>
            </template>
          </Column>
          <Column field="startDate" :header="t('summaryReport.startDate')" :show-filter-menu="false">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="70%" height="1rem" />
              <template v-else>{{ formatDate(data.startDate) }}</template>
            </template>
          </Column>
          <Column field="endDate" :header="t('summaryReport.endDate')" :show-filter-menu="false">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="70%" height="1rem" />
              <template v-else>{{ formatDate(data.endDate) }}</template>
            </template>
          </Column>
          <Column field="warehouseName" :header="t('summaryReport.warehouseName')" :show-filter-menu="false">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="70%" height="1rem" />
              <template v-else>{{ data.warehouseName?.trim() }}</template>
            </template>
          </Column>
          <Column field="scanType" :header="t('summaryReport.scanType')" :show-filter-menu="false">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="60%" height="1rem" />
              <template v-else>{{ formatScanType(data.scanType) }}</template>
            </template>
          </Column>
          <Column field="scannedCount" :header="t('summaryReport.scannedCount')" :show-filter-menu="false"
            header-class="summary-metric-header" body-class="summary-metric-body">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="2rem" height="1rem" class="mx-auto" />
              <template v-else>{{ formatNumber(data.scannedCount) }}</template>
            </template>
          </Column>
          <Column field="damagedCount" :header="t('summaryReport.damagedCount')" :show-filter-menu="false"
            header-class="summary-metric-header" body-class="summary-metric-body">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="2rem" height="1rem" class="mx-auto" />
              <template v-else>{{ formatNumber(data.damagedCount) }}</template>
            </template>
          </Column>
          <!-- <Column field="validStorageCount" :header="t('summaryReport.validStorageCount')" :show-filter-menu="false"
            header-class="summary-metric-header" body-class="summary-metric-body">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="2rem" height="1rem" class="mx-auto" />
              <template v-else>
                <span :class="data.validStorageRate === 0 ? 'text-red-600' : ''">
                  {{ formatNumber(data.validStorageCount) }}
                </span>
              </template>
            </template>
          </Column> -->
          <Column field="notFoundScannedCount" :header="t('summaryReport.notFoundScannedCount')"
            :show-filter-menu="false" header-class="summary-metric-header" body-class="summary-metric-body">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="2rem" height="1rem" class="mx-auto" />
              <template v-else-if="isTemporaryScanType(data.scanType)">—</template>
              <template v-else>
                <span :class="data.notFoundScannedCount > 0 ? 'text-red-600' : ''">
                  {{ formatNumber(data.notFoundScannedCount) }}
                </span>
              </template>
            </template>
          </Column>
          <Column field="invalidStorageCount" :header="t('summaryReport.invalidStorageCount')" :show-filter-menu="false"
            header-class="summary-metric-header" body-class="summary-metric-body">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="2rem" height="1rem" class="mx-auto" />
              <template v-else-if="isTemporaryScanType(data.scanType)">—</template>
              <template v-else>
                <span :class="data.invalidStorageRate > 0 ? 'text-red-600' : ''">
                  {{ formatNumber(data.invalidStorageCount) }}
                </span>
              </template>
            </template>
          </Column>
          <Column field="unscannedStorageCount" :header="t('summaryReport.unscannedStorageCount')"
            :show-filter-menu="false" header-class="summary-metric-header" body-class="summary-metric-body">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="2rem" height="1rem" class="mx-auto" />
              <template v-else-if="isTemporaryScanType(data.scanType)">—</template>
              <template v-else>
                <span :class="data.unscannedStorageCount > 0 ? 'text-red-600' : ''">
                  {{ formatNumber(data.unscannedStorageCount) }}
                </span>
              </template>
            </template>
          </Column>
          <Column field="erpTotalCount" :header="t('summaryReport.erpTotalCount')" :show-filter-menu="false"
            header-class="summary-metric-header" body-class="summary-metric-body">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="2rem" height="1rem" class="mx-auto" />
              <template v-else-if="isTemporaryScanType(data.scanType)">—</template>
              <template v-else>{{ formatNumber(data.erpTotalCount) }}</template>
            </template>
          </Column>
          <!-- <Column field="validStorageRate" :header="t('summaryReport.validStorageRate')" :show-filter-menu="false"
            header-class="summary-metric-header" body-class="summary-metric-body">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="2rem" height="1rem" class="mx-auto" />
              <template v-else>
                <span :class="data.validStorageRate < 100 && data.validStorageRate >= 0 ? 'text-red-600' : ''">
                  {{ formatNumber(data.validStorageRate) + '%' }}
                </span>
              </template>
            </template>
          </Column>
          <Column field="invalidStorageRate" :header="t('summaryReport.invalidStorageRate')" :show-filter-menu="false"
            header-class="summary-metric-header" body-class="summary-metric-body">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="2rem" height="1rem" class="mx-auto" />
              <template v-else>
                <span :class="data.invalidStorageRate > 0 ? 'text-red-600' : ''">
                  {{ formatNumber(data.invalidStorageRate) + '%' }}
                </span>
              </template>
            </template>
          </Column>
          <Column field="notFoundStorageRate" :header="t('summaryReport.notFoundStorageRate')" :show-filter-menu="false"
            header-class="summary-metric-header" body-class="summary-metric-body">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="2rem" height="1rem" class="mx-auto" />
              <template v-else>
                <span :class="data.notFoundStorageRate > 0 ? 'text-red-600' : ''">
                  {{ formatNumber(data.notFoundStorageRate) + '%' }}
                </span>
              </template>
            </template>
          </Column>
          <Column field="unscannedStorageRate" :header="t('summaryReport.unscannedStorageRate')"
            :show-filter-menu="false" header-class="summary-metric-header" body-class="summary-metric-body">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="2rem" height="1rem" class="mx-auto" />
              <template v-else>
                <span :class="data.unscannedStorageRate > 0 ? 'text-red-600' : ''">
                  {{ formatNumber(data.unscannedStorageRate) + '%' }}
                </span>
              </template>
            </template>
          </Column>
          <Column field="damagedRate" :header="t('summaryReport.damagedRate')" :show-filter-menu="false"
            header-class="summary-metric-header" body-class="summary-metric-body">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="2rem" height="1rem" class="mx-auto" />
              <template v-else>
                <span :class="data.damagedRate > 0 ? 'text-red-600' : ''">
                  {{ formatNumber(data.damagedRate) + '%' }}
                </span>
              </template>
            </template>
          </Column> -->
          <template #empty>
            <div
              class="table-empty flex min-h-full flex-col items-center justify-center gap-2 px-4 py-10 text-center text-muted">
              <i class="pi pi-inbox text-[1.75rem]" />
              <p class="m-0 font-semibold text-ink">{{ t('summaryReport.emptyTitle') }}</p>
              <p class="m-0">{{ t('summaryReport.emptyHint') }}</p>
            </div>
          </template>
        </DataTable>
      </div>
    </div>
  </div>
</template>

<style scoped>
.summary-report-table :deep(.p-datatable-thead > tr > th) {
  white-space: normal;
  line-height: 1.35;
  vertical-align: middle;
  text-align: center;
  border-color: #000 !important;
}

.summary-report-table :deep(.p-datatable-thead > tr > th .p-datatable-column-header-content) {
  justify-content: center;
  text-align: center;
  width: 100%;
}

.summary-report-table :deep(.p-datatable-thead > tr > th.summary-metric-header) {
  text-align: center;
}

.summary-report-table :deep(.p-datatable-tbody > tr > td) {
  border-color: #000 !important;
}

.summary-report-table :deep(.p-datatable-tbody > tr > td.summary-metric-body) {
  text-align: center;
  vertical-align: middle;
}

.summary-report-table :deep(.p-datatable-table) {
  border-color: #000 !important;
}
</style>
