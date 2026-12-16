<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from 'primevue/usetoast'
import type { DataTablePageEvent } from 'primevue/datatable'
import dayjs from 'dayjs'
import DatePicker from 'primevue/datepicker'
import Checkbox from 'primevue/checkbox'
import Skeleton from 'primevue/skeleton'
import FloatLabel from 'primevue/floatlabel'
import Drawer from 'primevue/drawer'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import Button from '@/components/ui/AppButton.vue'
import InputText from '@/components/ui/AppInputText.vue'
import Select from '@/components/ui/AppSelect.vue'
import DataTable from '@/components/ui/AppDataTable.vue'
import Column from '@/components/ui/AppColumn.vue'
import { exportScanServiceExcel, queryScanServiceResult } from '@/services/api/scan'
import { http } from '@/services/http'
import { resolveApiUrl } from '@/services/repositories/settings'
import {
  queryScanTypeBaseList,
  queryWarehouseFullBaseList,
} from '@/services/api/category'
import { readApiFailure } from '@/services/api/error'
import { exportWebScanServiceWorkbook } from '@/services/scan-web-export'
import { formatDate, toLocalFileStamp } from '@/utils/format'
import { formatScanType } from '@/utils/summary-report'
import { detectDeviceShell, type DeviceShell } from '@/adapters/platform'
import { useAuthStore } from '@/stores/auth'
import { useSettingsStore } from '@/stores/settings'
import type {
  ScanQueryResultRequest,
  ViewCategoryBase,
  ViewScanServiceResult,
  ViewWarehouseBase,
} from '@/types/api'

const COMPLETE_STORAGE_PREFIX = 'scanInOut.scanResult.isComplete:'
const HAS_STORAGE_PREFIX = 'scanInOut.scanResult.hasStorage:'

const { t } = useI18n()
const toast = useToast()
const auth = useAuthStore()
const settings = useSettingsStore()
const rows = ref<ViewScanServiceResult[]>([])
const loading = ref(false)
const exporting = ref(false)
const exportingAll = ref(false)
const isComplete = ref(true)
const hasStorage = ref(true)
const isStockOut = ref(true)
const visibleRight = ref(false)
const page = ref(1)
const pageSize = ref(20)
const totalRecords = ref(0)
const first = computed(() => (page.value - 1) * pageSize.value)
const shell = ref<DeviceShell>(detectDeviceShell())
const compact = computed(() => shell.value === 'mobile')
const freezeColumns = computed(() => shell.value === 'web')
const paginatorTemplate = computed(() => {
  if (shell.value === 'mobile' || shell.value === 'tablet') return 'PrevPageLink PageLinks NextPageLink RowsPerPageDropdown CurrentPageReport'
  return 'FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown CurrentPageReport'
})
const pageLinkSize = computed(() => (shell.value === 'mobile' || shell.value === 'tablet' ? 2 : 5))
const pageReport = 'Showing {first} to {last} of {totalRecords} entries'
const skeletonRows = Array.from({ length: 8 }, (_, index) => ({ id: `sk-${index}` }))
const tableRows = computed(() => (loading.value ? skeletonRows : rows.value))

function emptyFilterForm(): ScanQueryResultRequest {
  return {
    locationCode: null,
    boxCode: null,
    method: null,
    scanType: null,
    warehouse: null,
    scanBy: null,
    outBoxBarCode: null,
    warehouseName: null,
    storageName: null,
    cutNo: null,
    smStyleCode: null,
    styleName: null,
    sizeName: null,
    boxNo: null,
    perCount: null,
    boxState: null,
  }
}

const filterForm = ref<ScanQueryResultRequest>(emptyFilterForm())
const filterScanAt = ref<Date[] | null>(null)
const filterLastLeaveDate = ref<Date[] | null>(null)
const filterStockOutDate = ref<Date[] | null>(null)

const methodOptions = [
  { label: 'KeyInput', value: 'Input' as const },
  { label: 'Scan', value: 'Laser' as const },
]

function formatMethod(method: string | null | undefined) {
  if (method === 'Input') return 'KeyInput'
  if (method === 'Laser') return 'Scan'
  return method?.trim() || '—'
}

const warehouseOptions = ref<{ label: string; value: string }[]>([])
const scanTypeOptions = ref<{ label: string; value: string }[]>([])
const warehouseLoading = ref(false)
const scanTypeLoading = ref(false)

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

const hasActiveFilter = computed(
  () =>
    isCompleteScanAtRange(filterScanAt.value) ||
    isCompleteScanAtRange(filterLastLeaveDate.value) ||
    isCompleteScanAtRange(filterStockOutDate.value) ||
    !isStockOut.value ||
    Object.values(filterForm.value).some((value) => Boolean(String(value ?? '').trim())),
)

function toSelectOptions(rows: ViewCategoryBase[] | null | undefined) {
  return (rows ?? [])
    .map((row) => {
      const name = row.name?.trim() || row.code?.trim()
      if (!name) return null
      return { label: name, value: name }
    })
    .filter((row): row is { label: string; value: string } => Boolean(row))
}

function toWarehouseSelectOptions(rows: ViewWarehouseBase[] | null | undefined) {
  return (rows ?? [])
    .map((row) => {
      const name = row.warehouseName?.trim() || row.warehouseCode?.trim()
      if (!name) return null
      return { label: name, value: name }
    })
    .filter((row): row is { label: string; value: string } => Boolean(row))
}

async function loadWarehouseOptions() {
  if (warehouseLoading.value) return
  warehouseLoading.value = true
  try {
    const res = await queryWarehouseFullBaseList()
    warehouseOptions.value = toWarehouseSelectOptions(res.data)
  } catch {
    warehouseOptions.value = []
  } finally {
    warehouseLoading.value = false
  }
}

async function loadScanTypeOptions() {
  if (scanTypeLoading.value) return
  scanTypeLoading.value = true
  try {
    const res = await queryScanTypeBaseList()
    scanTypeOptions.value = toSelectOptions(res.data).map((option) => ({
      ...option,
      label: formatScanType(option.value),
    }))
  } catch {
    scanTypeOptions.value = []
  } finally {
    scanTypeLoading.value = false
  }
}

function onBoxStateFilterChange(checked: boolean) {
  filterForm.value.boxState = checked ? 'Hỏng' : null
}

function refreshShell() {
  shell.value = detectDeviceShell()
}

function completeStorageKey() {
  const userId = auth.session?.userId?.trim()
  return userId ? `${COMPLETE_STORAGE_PREFIX}${userId}` : null
}

function loadCompletePreference() {
  const key = completeStorageKey()
  if (!key) {
    isComplete.value = true
    return
  }
  const stored = localStorage.getItem(key)
  isComplete.value = stored === null ? true : stored === '1'
}

function saveCompletePreference() {
  const key = completeStorageKey()
  if (!key) return
  localStorage.setItem(key, isComplete.value ? '1' : '0')
}

function onCompleteChange() {
  saveCompletePreference()
}

function hasStorageKey() {
  const userId = auth.session?.userId?.trim()
  return userId ? `${HAS_STORAGE_PREFIX}${userId}` : null
}

function loadHasStoragePreference() {
  const key = hasStorageKey()
  if (!key) {
    hasStorage.value = true
    return
  }
  const stored = localStorage.getItem(key)
  hasStorage.value = stored === null ? true : stored === '1'
}

function saveHasStoragePreference() {
  const key = hasStorageKey()
  if (!key) return
  localStorage.setItem(key, hasStorage.value ? '1' : '0')
}

function onHasStorageFilterChange() {
  saveHasStoragePreference()
}

function warningRowClass(data: ViewScanServiceResult) {
  return data.isWarning ? 'scan-result-warn-row' : undefined
}

function hasCellText(value: unknown) {
  return Boolean(String(value ?? '').trim())
}

function buildQueryParams(): ScanQueryResultRequest {
  const params: ScanQueryResultRequest = {}
  const form = filterForm.value
  const locationCode = form.locationCode?.trim()
  const boxCode = form.boxCode?.trim()
  const method = form.method
  const scanType = form.scanType?.trim()
  const warehouse = form.warehouse?.trim()
  const scanBy = form.scanBy?.trim()
  const outBoxBarCode = form.outBoxBarCode?.trim()
  const warehouseName = form.warehouseName?.trim()
  const storageName = form.storageName?.trim()
  const cutNo = form.cutNo?.trim()
  const smStyleCode = form.smStyleCode?.trim()
  const styleName = form.styleName?.trim()
  const sizeName = form.sizeName?.trim()
  const boxNo = form.boxNo?.trim()
  const perCount = form.perCount?.trim()
  const boxState = form.boxState?.trim()
  if (locationCode) params.locationCode = locationCode
  if (boxCode) params.boxCode = boxCode
  if (method === 'Input' || method === 'Laser') params.method = method
  if (scanType) params.scanType = scanType
  if (warehouse) params.warehouse = warehouse
  if (scanBy) params.scanBy = scanBy
  if (outBoxBarCode) params.outBoxBarCode = outBoxBarCode
  if (warehouseName) params.warehouseName = warehouseName
  if (storageName) params.storageName = storageName
  if (cutNo) params.cutNo = cutNo
  if (smStyleCode) params.smStyleCode = smStyleCode
  if (styleName) params.styleName = styleName
  if (sizeName) params.sizeName = sizeName
  if (boxNo) params.boxNo = boxNo
  if (perCount) params.perCount = perCount
  if (boxState) params.boxState = boxState
  if (isCompleteScanAtRange(filterScanAt.value)) {
    const [from, to] = filterScanAt.value
    params.scanAtFrom = `${dayjs(from).format('YYYY-MM-DD')}T00:00:00`
    params.scanAtTo = `${dayjs(to).format('YYYY-MM-DD')}T23:59:59`
  }
  if (isCompleteScanAtRange(filterLastLeaveDate.value)) {
    const [from, to] = filterLastLeaveDate.value
    params.lastLeaveDateFrom = `${dayjs(from).format('YYYY-MM-DD')}T00:00:00`
    params.lastLeaveDateTo = `${dayjs(to).format('YYYY-MM-DD')}T23:59:59`
  }
  if (isCompleteScanAtRange(filterStockOutDate.value)) {
    const [from, to] = filterStockOutDate.value
    params.stockOutDateFrom = `${dayjs(from).format('YYYY-MM-DD')}T00:00:00`
    params.stockOutDateTo = `${dayjs(to).format('YYYY-MM-DD')}T23:59:59`
  }
  if (isComplete.value) params.isComplete = true
  if (hasStorage.value) params.HasStorage = true
  if (isStockOut.value) params.IsStockOut = false
  params.page = page.value
  params.pageSize = pageSize.value
  return params
}

function onPage(event: DataTablePageEvent) {
  page.value = event.page + 1
  pageSize.value = event.rows
  void load()
}

function resetAndLoad() {
  page.value = 1
  void load()
}

function onScanAtRangeUpdate(value: Date | Date[] | (Date | null)[] | null | undefined) {
  filterScanAt.value = normalizeScanAtRange(value)
  if (!filterScanAt.value || isCompleteScanAtRange(filterScanAt.value)) resetAndLoad()
}

function onLastLeaveDateRangeUpdate(value: Date | Date[] | (Date | null)[] | null | undefined) {
  filterLastLeaveDate.value = normalizeScanAtRange(value)
  if (!filterLastLeaveDate.value || isCompleteScanAtRange(filterLastLeaveDate.value)) resetAndLoad()
}

function onStockOutDateRangeUpdate(value: Date | Date[] | (Date | null)[] | null | undefined) {
  filterStockOutDate.value = normalizeScanAtRange(value)
  if (!filterStockOutDate.value || isCompleteScanAtRange(filterStockOutDate.value)) resetAndLoad()
}

async function load() {
  loading.value = true
  try {
    const res = await queryScanServiceResult(buildQueryParams())
    if (!res.success) {
      rows.value = []
      totalRecords.value = 0
      toast.add({
        severity: 'error',
        summary: res.message || t('scanResult.loadError'),
        life: 3500,
      })
      return
    }
    rows.value = res.data?.items ?? []
    totalRecords.value = res.data?.totalCount ?? 0
  } catch (err) {
    rows.value = []
    totalRecords.value = 0
    toast.add({
      severity: 'error',
      summary: readApiFailure(err) || t('scanResult.loadError'),
      life: 3500,
    })
  } finally {
    loading.value = false
  }
}

function onScanTypeFilterChange() {
  if (filterForm.value.scanType?.trim() && !isComplete.value) {
    isComplete.value = true
    saveCompletePreference()
  }
}

function searchAll() {
  resetAndLoad()
  visibleRight.value = false
}

function clearFilters() {
  filterForm.value = emptyFilterForm()
  filterScanAt.value = null
  filterLastLeaveDate.value = null
  filterStockOutDate.value = null
  isStockOut.value = true
  resetAndLoad()
}

async function exportExcel() {
  exporting.value = true
  try {
    const exportRows = rows.value
    if (!exportRows.length) {
      toast.add({ severity: 'warn', summary: t('scan.emptyTitle'), life: 2500 })
      return
    }
    const filename = `scan-results-${toLocalFileStamp()}.xlsx`
    const n = await exportWebScanServiceWorkbook(filename, exportRows)
    toast.add({
      severity: 'success',
      summary: t('sync.exported', { file: filename }),
      detail: t('scan.totalCount', { n }),
      life: 3500,
    })
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: err instanceof Error ? err.message : String(err),
      life: 3500,
    })
  } finally {
    exporting.value = false
  }
}

function resolveExportFileUrl(filePath: string): string {
  if (/^https?:\/\//i.test(filePath)) return filePath
  const base = resolveApiUrl(settings.current.apiUrl).replace(/\/$/, '')
  const path = filePath.startsWith('/') ? filePath : `/${filePath}`
  return `${base}${path}`
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

async function exportExcelAll() {
  exportingAll.value = true
  try {
    const filters = { ...buildQueryParams() }
    delete filters.page
    delete filters.pageSize
    const res = await exportScanServiceExcel(filters)
    const filePath = res.data?.filePath?.trim()
    if (!res.success || !filePath) {
      throw new Error(res.message || t('scanResult.loadError'))
    }
    const file = await http.get(resolveExportFileUrl(filePath), { responseType: 'blob' })
    const filename = res.data?.fileName?.trim() || filePath.split(/[\\/]/).pop() || 'export.xlsx'
    saveBlob(file.data, filename)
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
  loadCompletePreference()
  loadHasStoragePreference()
  window.addEventListener('resize', refreshShell)
  void load()
})

onUnmounted(() => {
  window.removeEventListener('resize', refreshShell)
})
</script>

<template>
  <div class="page-fill scan-result-page" :data-shell="shell">
    <div class="page-fill-panel col-span-full rounded-2xl border border-line bg-white p-2.5 shadow-panel">
      <div class="mb-3 flex shrink-0 flex-wrap items-center justify-end gap-2">
        <FloatLabel variant="on" class="min-w-0 w-full max-w-64">
          <DatePicker v-model="filterScanAt" selection-mode="range" :manual-input="false"
            class="w-full min-w-0 max-w-full" size="small" date-format="dd/mm/yy" show-icon show-clear
            @update:model-value="onScanAtRangeUpdate" />
          <label for="scan-result-scan-at">{{ t('scanResult.scanAt') }}</label>
        </FloatLabel>
        <FloatLabel variant="on" class="min-w-0 w-full max-w-64">
          <DatePicker v-model="filterLastLeaveDate" selection-mode="range" :manual-input="false"
            class="w-full min-w-0 max-w-full" size="small" date-format="dd/mm/yy" show-icon show-clear
            @update:model-value="onLastLeaveDateRangeUpdate" />
          <label for="scan-result-last-leave-date">{{ t('scanResult.lastLeaveDate') }}</label>
        </FloatLabel>
        <FloatLabel variant="on" class="min-w-0 w-full max-w-64">
          <DatePicker v-model="filterStockOutDate" selection-mode="range" :manual-input="false"
            class="w-full min-w-0 max-w-full" size="small" date-format="dd/mm/yy" show-icon show-clear
            @update:model-value="onStockOutDateRangeUpdate" />
          <label class="font-medium text-muted" for="scan-result-filter-stock-out-date">{{
            t('scanResult.stockOutDate')
          }}</label>
        </FloatLabel>
        <div class="flex shrink-0 flex-nowrap items-center gap-2">
          <Button icon="pi pi-filter" size="small" :label="compact ? undefined : t('scan.filterTitle')" outlined
            :aria-label="t('scan.filterTitle')" @click="visibleRight = true" />
          <Button :label="compact ? undefined : t('common.clearFilter')" :ripple="false" icon="pi pi-refresh" outlined
            severity="secondary" size="small" :disabled="!hasActiveFilter" :aria-label="t('common.clearFilter')"
            @click="clearFilters" />
          <!-- <Button v-if="!hasActiveFilter" :label="compact ? undefined : t('common.exportExcel')" :ripple="false"
            icon="pi pi-file-excel" :loading="exporting" :disabled="!rows.length || exporting || exportingAll"
            :aria-label="t('common.exportExcel')" @click="exportExcel" /> -->
          <Button :label="compact ? undefined : t('scanResult.excelAll')" :ripple="false" icon="pi pi-file-export"
            size="small" :loading="exportingAll" :disabled="exportingAll" :aria-label="t('scanResult.excelAll')"
            @click="exportExcelAll" />
        </div>
      </div>
      <div class="table-wrap-fill w-full max-w-full overflow-x-auto">
        <DataTable :value="tableRows" data-key="id" lazy paginator :rows="pageSize" :first="first"
          :total-records="totalRecords" :rows-per-page-options="[20, 50, 100, 200]" scrollable showGridlines
          :stripedRows="false" scroll-height="flex" :paginator-template="paginatorTemplate"
          :page-link-size="pageLinkSize" :current-page-report-template="pageReport" :row-class="warningRowClass"
          @page="onPage">
          <!-- <Column header="#" body-style=" text-align: center" frozen>
            <template #body="{ index }">
              <Skeleton v-if="loading" width="1.25rem" height="1rem" class="mx-auto" />
              <template v-else>{{ (page - 1) * pageSize + index + 1 }}</template>
</template>
</Column> -->
          <Column field="scanAt" :header="t('scanResult.scanAt')" :show-filter-menu="false"
            header-style="width: 120px; min-width: 120px; max-width: 120px"
            body-style="width: 120px; min-width: 120px; max-width: 120px" :frozen="freezeColumns">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="70%" height="1rem" />
              <template v-else>{{ formatDate(data.scanAt) }}</template>
            </template>
          </Column>
          <Column field="scanBy" :header="t('scanResult.scanBy')" :show-filter-menu="false"
            header-style="width: 100px; min-width: 100px; max-width: 100px"
            body-style="width: 100px; min-width: 100px; max-width: 100px" :frozen="freezeColumns">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="60%" height="1rem" />
              <template v-else>{{ data.scanBy ?? '—' }}</template>
            </template>
          </Column>
          <Column field="scanType" :header="t('scanResult.scanType')" :show-filter-menu="false"
            header-style="width: 170px; min-width: 170px; max-width: 170px"
            body-style="width: 170px; min-width: 170px; max-width: 170px" :frozen="freezeColumns">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="65%" height="1rem" />
              <template v-else>{{ formatScanType(data.scanType) || '—' }}</template>
            </template>
          </Column>
          <Column field="method" :header="t('scanResult.method')" :show-filter-menu="false"
            header-style="width: 100px; min-width: 100px; max-width: 100px"
            body-style="width: 100px; min-width: 100px; max-width: 100px" :frozen="freezeColumns">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="50%" height="1rem" />
              <template v-else>{{ formatMethod(data.method) ?? '—' }}</template>
            </template>
          </Column>
          <Column field="warehouse" :header="t('scanResult.warehouse')" :show-filter-menu="false"
            header-style="width: 140px; min-width: 140px; max-width: 140px"
            body-style="width: 140px; min-width: 140px; max-width: 140px; padding: 0; height: 1px" alignFrozen="Left"
            :frozen="freezeColumns">
            <template #body="{ data }">
              <div class="box-border flex h-full min-h-[3rem] w-full items-center px-3"
                :class="hasCellText(data.warehouse) ? 'scan-result-warn-fill' : undefined">
                <Skeleton v-if="loading" width="70%" height="1rem" />
                <template v-else>{{ data.warehouse ?? '—' }}</template>
              </div>
            </template>
          </Column>
          <Column field="locationCode" :header="t('scanResult.locationCode')" :show-filter-menu="false"
            header-style="width: 150px; min-width: 150px; max-width: 150px"
            body-style="width: 150px; min-width: 150px; max-width: 150px; padding: 0; height: 1px">
            <template #body="{ data }">
              <div class="box-border flex h-full min-h-[3rem] w-full items-center px-3"
                :class="hasCellText(data.locationCode) ? 'scan-result-warn-fill' : undefined">
                <Skeleton v-if="loading" width="55%" height="1rem" />
                <template v-else>{{ data.locationCode ?? '—' }}</template>
              </div>
            </template>
          </Column>
          <Column field="boxCode" :header="t('scanResult.boxCode')" :show-filter-menu="false"
            header-style="width: 150px; min-width: 150px; max-width: 150px"
            body-style="width: 150px; min-width: 150px; max-width: 150px; padding: 0"
            body-class="scan-result-warn-cell">
            <template #body="{ data }">
              <div class="box-border flex min-h-[2.75rem] w-full items-center px-3">
                <Skeleton v-if="loading" width="75%" height="1rem" />
                <template v-else>{{ data.boxCode }}</template>
              </div>
            </template>
          </Column>
          <Column field="boxState" :header="t('scanResult.boxState')" :show-filter-menu="false"
            header-style="width: 90px; min-width: 90px; max-width: 90px"
            body-style="width: 90px; min-width: 90px; max-width: 90px; padding: 0;" body-class="scan-result-warn-cell">
            <template #body="{ data }">
              <div class="box-border flex min-h-[2.75rem] w-full items-center px-3">
                <Skeleton v-if="loading" width="70%" height="1rem" />
                <template v-else>{{ data.boxState ?? '—' }}</template>
              </div>
            </template>
          </Column>
          <Column field="warehouseName" :header="t('scanResult.warehouseName')" :show-filter-menu="false"
            header-style="width: 140px; min-width: 140px; max-width: 140px"
            body-style="width: 140px; min-width: 140px; max-width: 140px; padding: 0"
            body-class="scan-result-warn-cell">
            <template #body="{ data }">
              <div class="box-border flex min-h-[2.75rem] w-full items-center px-3">
                <Skeleton v-if="loading" width="70%" height="1rem" />
                <template v-else>{{ data.warehouseName ?? '—' }}</template>
              </div>
            </template>
          </Column>
          <Column field="storageName" :header="t('scanResult.storageName')" :show-filter-menu="false"
            header-style="width: 100px; min-width: 100px; max-width: 100px"
            body-style="width: 100px; min-width: 100px; max-width: 100px; padding: 0"
            body-class="scan-result-warn-cell">
            <template #body="{ data }">
              <div class="box-border flex min-h-[2.75rem] w-full items-center px-3">
                <Skeleton v-if="loading" width="60%" height="1rem" />
                <template v-else>{{ data.storageName ?? '—' }}</template>
              </div>
            </template>
          </Column>
          <Column field="cutNo" :header="t('scanResult.cutNo')" :show-filter-menu="false"
            header-style="width: 180px; min-width: 180px; max-width: 180px"
            body-style="width: 180px; min-width: 180px; max-width: 180px; padding: 0"
            body-class="scan-result-warn-cell">
            <template #body="{ data }">
              <div class="box-border flex min-h-[2.75rem] w-full items-center px-3">
                <Skeleton v-if="loading" width="80%" height="1rem" />
                <template v-else>{{ data.cutNo ?? '—' }}</template>
              </div>
            </template>
          </Column>
          <Column field="smStyleCode" :header="t('scanResult.smStyleCode')" :show-filter-menu="false"
            header-style="width: 250px; min-width: 250px; max-width: 250px"
            body-style="width: 250px; min-width: 250px; max-width: 250px; padding: 0"
            body-class="scan-result-warn-cell">
            <template #body="{ data }">
              <div class="box-border flex min-h-[2.75rem] w-full items-center px-3">
                <Skeleton v-if="loading" width="80%" height="1rem" />
                <template v-else>{{ data.smStyleCode ?? '—' }}</template>
              </div>
            </template>
          </Column>
          <Column field="styleName" :header="t('scanResult.styleName')" :show-filter-menu="false"
            header-style="width: 160px; min-width: 160px; max-width: 160px"
            body-style="width: 160px; min-width: 160px; max-width: 160px; padding: 0"
            body-class="scan-result-warn-cell">
            <template #body="{ data }">
              <div class="box-border flex min-h-[2.75rem] w-full items-center px-3">
                <Skeleton v-if="loading" width="70%" height="1rem" />
                <template v-else>{{ data.styleName ?? '—' }}</template>
              </div>
            </template>
          </Column>
          <Column field="sizeName" :header="t('scanResult.sizeName')" :show-filter-menu="false"
            header-style="width: 160px; min-width: 160px; max-width: 160px"
            body-style="width: 160px; min-width: 160px; max-width: 160px; padding: 0"
            body-class="scan-result-warn-cell">
            <template #body="{ data }">
              <div class="box-border flex min-h-[2.75rem] w-full min-w-0 items-center px-3">
                <Skeleton v-if="loading" width="75%" height="1rem" />
                <span v-else class="block w-full whitespace-normal break-words">{{ data.sizeName || '—' }}</span>
              </div>
            </template>
          </Column>
          <Column field="boxNo" :header="t('scanResult.boxNo')" :show-filter-menu="false"
            header-style="width: 70px; min-width: 70px; max-width: 70px"
            body-style="width: 70px; min-width: 70px; max-width: 70px; padding: 0" body-class="scan-result-warn-cell">
            <template #body="{ data }">
              <div class="box-border flex min-h-[2.75rem] w-full items-center px-3">
                <Skeleton v-if="loading" width="40%" height="1rem" />
                <template v-else>{{ data.boxNo ?? '—' }}</template>
              </div>
            </template>
          </Column>
          <Column field="perCount" :header="t('scanResult.perCount')" :show-filter-menu="false"
            header-style="width: 80px; min-width: 80px; max-width: 80px"
            body-style="width: 80px; min-width: 80px; max-width: 80px; padding: 0" body-class="scan-result-warn-cell">
            <template #body="{ data }">
              <div class="box-border flex min-h-[2.75rem] w-full items-center px-3">
                <Skeleton v-if="loading" width="40%" height="1rem" />
                <template v-else>{{ data.perCount ?? '—' }}</template>
              </div>
            </template>
          </Column>
          <Column field="lastLeaveDate" :header="t('scanResult.lastLeaveDate')" :show-filter-menu="false"
            header-style="width: 120px; min-width: 120px; max-width: 120px"
            body-style="width: 120px; min-width: 120px; max-width: 120px; padding: 0"
            body-class="scan-result-warn-cell">
            <template #body="{ data }">
              <div class="box-border flex min-h-[2.75rem] w-full items-center px-3">
                <Skeleton v-if="loading" width="70%" height="1rem" />
                <template v-else>{{ formatDate(data.lastLeaveDate) }}</template>
              </div>
            </template>
          </Column>
          <Column field="stockOutDate" :header="t('scanResult.stockOutDate')" :show-filter-menu="false"
            header-style="width: 120px; min-width: 120px; max-width: 120px"
            body-style="width: 120px; min-width: 120px; max-width: 120px; padding: 0" body-class="scan-result-warn-cell"
            alignFrozen="right" :frozen="freezeColumns">
            <template #body="{ data }">
              <div class="box-border flex min-h-[2.75rem] w-full items-center px-3">
                <Skeleton v-if="loading" width="70%" height="1rem" />
                <template v-else>{{ formatDate(data.stockOutDate) }}</template>
              </div>
            </template>
          </Column>
          <template #empty>
            <div
              class="table-empty flex min-h-full flex-col items-center justify-center gap-2 px-4 py-10 text-center text-muted">
              <i class="pi pi-inbox text-[1.75rem]" />
              <p class="m-0 font-semibold text-ink">{{ t('scan.emptyTitle') }}</p>
              <p class="m-0">{{ t('scan.emptyHint') }}</p>
            </div>
          </template>
        </DataTable>
      </div>
    </div>

    <Drawer v-model:visible="visibleRight" :header="t('scan.filterTitle')" position="right"
      :style="{ width: 'min(35rem, 96vw)' }">
      <div class="flex flex-col gap-4 h-full">
        <div class="flex min-w-0 flex-wrap gap-x-6 gap-y-2 border-b border-line pb-3">
          <div class="flex min-w-0 flex-1 flex-col gap-2">
            <div class="flex min-w-0 items-center gap-2">
              <Checkbox v-model="isComplete" binary inputId="scan-result-complete" class="shrink-0" size="large"
                @update:model-value="onCompleteChange" />
              <label for="scan-result-complete"
                class="m-0 min-w-0 cursor-pointer whitespace-normal break-words text-ink">
                {{ t('scanResult.isComplete') }}
              </label>
            </div>
            <div class="flex min-w-0 items-center gap-2">
              <Checkbox v-model="hasStorage" binary class="shrink-0" size="large"
                inputId="scan-result-has-storage-filter" @update:model-value="onHasStorageFilterChange" />
              <label for="scan-result-has-storage-filter"
                class="m-0 min-w-0 cursor-pointer whitespace-normal break-words text-ink">
                {{ t('scanResult.hasStorage') }}
              </label>
            </div>
            <div class="flex min-w-0 items-center gap-2">
              <Checkbox :model-value="filterForm.boxState === 'Hỏng'" binary class="shrink-0" size="large"
                inputId="scan-result-box-broken-filter" @update:model-value="onBoxStateFilterChange" />
              <label for="scan-result-box-broken-filter"
                class="m-0 min-w-0 cursor-pointer whitespace-normal break-words text-ink">
                {{ t('scanResult.boxState') }}
              </label>
            </div>
            <div class="flex min-w-0 items-center gap-2">
              <Checkbox v-model="isStockOut" binary class="shrink-0" size="large"
                inputId="scan-result-stock-out-filter" />
              <label for="scan-result-stock-out-filter"
                class="m-0 min-w-0 cursor-pointer whitespace-normal break-words text-ink">
                {{ t('scanResult.isStockOut') }}
              </label>
            </div>
          </div>
          <div class="justify-end self-end ml-auto">
            <Button icon="pi pi-search" :label="t('scanResult.searchAll')" :aria-label="t('scanResult.searchAll')"
              @click="searchAll" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-2">
          <div class="flex flex-col gap-1">
            <FloatLabel variant="on">
              <IconField>
                <InputText id="scan-result-filter-scan-by" v-model="filterForm.scanBy" class="w-full" type="text" />
                <InputIcon v-if="filterForm.scanBy" class="cursor-pointer" @click="filterForm.scanBy = ''">
                  <i class="pi pi-times" />
                </InputIcon>
              </IconField>
              <label class="font-medium text-muted" for="scan-result-filter-scan-by">{{ t('scanResult.scanBy')
                }}</label>
            </FloatLabel>
          </div>
          <div class="flex flex-col gap-1">
            <FloatLabel variant="on">
              <Select id="scan-result-filter-scan-type" v-model="filterForm.scanType" class="w-full"
                :options="scanTypeOptions" option-label="label" option-value="value" :loading="scanTypeLoading"
                show-clear @show="loadScanTypeOptions" @update:model-value="onScanTypeFilterChange" />
              <label class="font-medium text-muted" for="scan-result-filter-scan-type">{{
                t('scanResult.scanType')
                }}</label>
            </FloatLabel>
          </div>
          <div class="flex flex-col gap-1">
            <FloatLabel variant="on">
              <Select id="scan-result-filter-method" v-model="filterForm.method" class="w-full" :options="methodOptions"
                option-label="label" option-value="value" show-clear />
              <label class="font-medium text-muted" for="scan-result-filter-method">{{ t('scanResult.method')
                }}</label>
            </FloatLabel>
          </div>
          <div class="flex flex-col gap-1">
            <FloatLabel variant="on"> <Select id="scan-result-filter-warehouse" v-model="filterForm.warehouse"
                class="w-full" :options="warehouseOptions" option-label="label" option-value="value"
                :loading="warehouseLoading" show-clear @show="loadWarehouseOptions" />
              <label class="font-medium text-muted" for="scan-result-filter-warehouse">{{
                t('scanResult.warehouse')
              }}</label>
            </FloatLabel>
          </div>
          <div class="flex flex-col gap-1">
            <FloatLabel variant="on">
              <IconField>
                <InputText id="scan-result-filter-location" v-model="filterForm.locationCode" class="w-full"
                  type="text" />
                <InputIcon v-if="filterForm.locationCode" class="cursor-pointer" @click="filterForm.locationCode = ''">
                  <i class="pi pi-times" />
                </InputIcon>
              </IconField>
              <label class="font-medium text-muted" for="scan-result-filter-location">{{
                t('scanResult.locationCode')
              }}</label>
            </FloatLabel>
          </div>
          <div class="flex flex-col gap-1">
            <FloatLabel variant="on">
              <IconField>
                <InputText id="scan-result-filter-barcode" v-model="filterForm.boxCode" class="w-full" type="text" />
                <InputIcon v-if="filterForm.boxCode" class="cursor-pointer" @click="filterForm.boxCode = ''">
                  <i class="pi pi-times" />
                </InputIcon>
              </IconField>
              <label class="font-medium text-muted" for="scan-result-filter-barcode">{{
                t('scanResult.boxCode')
              }}</label>
            </FloatLabel>
          </div>
          <div class="flex flex-col gap-1">
            <FloatLabel variant="on">
              <Select id="scan-result-filter-warehouse-name" v-model="filterForm.warehouseName" class="w-full"
                :options="warehouseOptions" option-label="label" option-value="value" :loading="warehouseLoading"
                show-clear @show="loadWarehouseOptions" />
              <label class="font-medium text-muted" for="scan-result-filter-warehouse-name">{{
                t('scanResult.warehouseName')
              }}</label>
            </FloatLabel>
          </div>
          <div class="flex flex-col gap-1">
            <FloatLabel variant="on">
              <IconField>
                <InputText id="scan-result-filter-storage" v-model="filterForm.storageName" class="w-full"
                  type="text" />
                <InputIcon v-if="filterForm.storageName" class="cursor-pointer" @click="filterForm.storageName = ''">
                  <i class="pi pi-times" />
                </InputIcon>
              </IconField>
              <label class="font-medium text-muted" for="scan-result-filter-storage">{{
                t('scanResult.storageName')
              }}</label>
            </FloatLabel>
          </div>
          <div class="flex flex-col gap-1">
            <FloatLabel variant="on">
              <IconField>
                <InputText id="scan-result-filter-cut-no" v-model="filterForm.cutNo" class="w-full" type="text" />
                <InputIcon v-if="filterForm.cutNo" class="cursor-pointer" @click="filterForm.cutNo = ''">
                  <i class="pi pi-times" />
                </InputIcon>
              </IconField>
              <label class="font-medium text-muted" for="scan-result-filter-cut-no">{{ t('scanResult.cutNo')
              }}</label>
            </FloatLabel>
          </div>
          <div class="flex flex-col gap-1">
            <FloatLabel variant="on">
              <IconField>
                <InputText id="scan-result-filter-style-code" v-model="filterForm.smStyleCode" class="w-full"
                  type="text" />
                <InputIcon v-if="filterForm.smStyleCode" class="cursor-pointer" @click="filterForm.smStyleCode = ''">
                  <i class="pi pi-times" />
                </InputIcon>
              </IconField>
              <label class="font-medium text-muted" for="scan-result-filter-style-code">{{
                t('scanResult.smStyleCode')
              }}</label>
            </FloatLabel>
          </div>
          <div class="flex flex-col gap-1">
            <FloatLabel variant="on">
              <IconField>
                <InputText id="scan-result-filter-style-name" v-model="filterForm.styleName" class="w-full"
                  type="text" />
                <InputIcon v-if="filterForm.styleName" class="cursor-pointer" @click="filterForm.styleName = ''">
                  <i class="pi pi-times" />
                </InputIcon>
              </IconField>
              <label class="font-medium text-muted" for="scan-result-filter-style-name">{{
                t('scanResult.styleName')
              }}</label>
            </FloatLabel>
          </div>
          <div class="flex flex-col gap-1">
            <FloatLabel variant="on">
              <DatePicker id="scan-result-filter-stock-out-date" v-model="filterStockOutDate" selection-mode="range"
                :manual-input="false" class="w-full min-w-0 max-w-full" date-format="dd/mm/yy" show-icon show-clear
                @update:model-value="onStockOutDateRangeUpdate" />
              <label class="font-medium text-muted" for="scan-result-filter-stock-out-date">{{
                t('scanResult.stockOutDate')
              }}</label>
            </FloatLabel>
          </div>
        </div>
      </div>
    </Drawer>
  </div>
</template>

<style scoped>
:deep(.p-drawer-content) {
  display: flex;
  flex-direction: column;
  height: 100%;
}

:deep(tr.scan-result-warn-row > td.scan-result-warn-cell) {
  background-color: #fef3c7;
  /* amber-100 */
}

:deep(tr.scan-result-warn-row .scan-result-warn-fill) {
  background-color: #fef3c7;
}
</style>
