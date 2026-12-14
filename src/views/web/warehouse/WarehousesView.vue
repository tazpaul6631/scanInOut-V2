<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from 'primevue/usetoast'
import type { DataTablePageEvent } from 'primevue/datatable'
import Skeleton from 'primevue/skeleton'
import Button from '@/components/ui/AppButton.vue'
import InputText from '@/components/ui/AppInputText.vue'
import Select from '@/components/ui/AppSelect.vue'
import DataTable from '@/components/ui/AppDataTable.vue'
import Column from '@/components/ui/AppColumn.vue'
import { queryWarehouseBaseList, queryWarehouseResult } from '@/services/api/category'
import { readApiFailure } from '@/services/api/error'
import { detectDeviceShell, type DeviceShell } from '@/adapters/platform'
import type { ViewWarehouseBase, ViewWarehouseResult, WarehouseQueryResultRequest } from '@/types/api'

const { t } = useI18n()
const toast = useToast()
const rows = ref<ViewWarehouseResult[]>([])
const loading = ref(false)
const page = ref(1)
const pageSize = ref(50)
const totalRecords = ref(0)
const first = computed(() => (page.value - 1) * pageSize.value)
const shell = ref<DeviceShell>(detectDeviceShell())
const compact = computed(() => shell.value === 'mobile')

const paginatorTemplate = computed(() => {
  if (shell.value === 'mobile') return 'PrevPageLink CurrentPageReport NextPageLink'
  if (shell.value === 'tablet') return 'PrevPageLink PageLinks NextPageLink RowsPerPageDropdown'
  return 'FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown CurrentPageReport'
})
const pageReport = computed(() =>
  shell.value === 'mobile'
    ? '{first}-{last} / {totalRecords}'
    : 'Showing {first} to {last} of {totalRecords} entries',
)
const skeletonRows = Array.from({ length: 8 }, (_, index) => ({ id: `sk-${index}` }))
const tableRows = computed(() => (loading.value ? skeletonRows : rows.value))

let filterInputTimer: ReturnType<typeof setTimeout> | null = null

function emptyFilterForm(): WarehouseQueryResultRequest {
  return {
    factoryCode: null,
    factoryName: null,
    warehouseCode: null,
    warehouseName: null,
  }
}

const filterForm = ref<WarehouseQueryResultRequest>(emptyFilterForm())
const warehouseOptions = ref<{ label: string; value: string }[]>([])
const warehouseLoading = ref(false)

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
    const res = await queryWarehouseBaseList()
    warehouseOptions.value = toWarehouseSelectOptions(res.data)
  } catch {
    warehouseOptions.value = []
  } finally {
    warehouseLoading.value = false
  }
}

const hasActiveFilter = computed(() =>
  Object.values(filterForm.value).some((value) => Boolean(String(value ?? '').trim())),
)

function refreshShell() {
  shell.value = detectDeviceShell()
}

function buildQueryParams(): WarehouseQueryResultRequest {
  const params: WarehouseQueryResultRequest = {}
  const form = filterForm.value
  const factoryCode = form.factoryCode?.trim()
  const factoryName = form.factoryName?.trim()
  const warehouseCode = form.warehouseCode?.trim()
  const warehouseName = form.warehouseName?.trim()
  if (factoryCode) params.factoryCode = factoryCode
  if (factoryName) params.factoryName = factoryName
  if (warehouseCode) params.warehouseCode = warehouseCode
  if (warehouseName) params.warehouseName = warehouseName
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

function onFilterTextInput() {
  if (filterInputTimer) clearTimeout(filterInputTimer)
  filterInputTimer = setTimeout(() => resetAndLoad(), 300)
}

function clearFilterInputTimer() {
  if (!filterInputTimer) return
  clearTimeout(filterInputTimer)
  filterInputTimer = null
}

async function load() {
  loading.value = true
  try {
    const res = await queryWarehouseResult(buildQueryParams())
    if (!res.success) {
      rows.value = []
      totalRecords.value = 0
      toast.add({
        severity: 'error',
        summary: res.message || t('warehouses.loadError'),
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
      summary: readApiFailure(err) || t('warehouses.loadError'),
      life: 3500,
    })
  } finally {
    loading.value = false
  }
}

function clearFilters() {
  clearFilterInputTimer()
  filterForm.value = emptyFilterForm()
  resetAndLoad()
}

onMounted(() => {
  refreshShell()
  window.addEventListener('resize', refreshShell)
  void load()
})

onUnmounted(() => {
  clearFilterInputTimer()
  window.removeEventListener('resize', refreshShell)
})
</script>

<template>
  <div class="page-fill warehouses-page" :data-shell="shell">
    <div class="page-fill-panel col-span-full rounded-2xl border border-line bg-white p-2.5 shadow-panel">
      <div class="mb-3 flex shrink-0 flex-wrap items-center justify-end gap-2">
        <!-- <h3 class="m-0 ml-3">{{ t('warehouses.title') }}</h3> -->
        <Button :label="compact ? undefined : t('common.clearFilter')" size="small" :ripple="false"
          icon="pi pi-filter-slash" :disabled="!hasActiveFilter" :aria-label="t('common.clearFilter')"
          @click="clearFilters" />
      </div>
      <div class="table-wrap-fill w-full max-w-full overflow-x-auto">
        <DataTable :value="tableRows" data-key="id" lazy paginator :rows="pageSize" :first="first"
          :total-records="totalRecords" :rows-per-page-options="[50, 100, 200]" scrollable filter-display="row"
          scroll-height="flex" :paginator-template="paginatorTemplate" :current-page-report-template="pageReport"
          @page="onPage">
          <Column header="#">
            <template #body="{ index }">
              <Skeleton v-if="loading" width="1.25rem" height="1rem" />
              <template v-else>{{ (page - 1) * pageSize + index + 1 }}</template>
            </template>
          </Column>
          <Column field="factoryCode" :header="t('warehouses.factoryCode')" :show-filter-menu="false">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="55%" height="1rem" />
              <template v-else>{{ data.factoryCode }}</template>
            </template>
            <template #filter>
              <InputText v-model="filterForm.factoryCode" class="w-full filter-code" size="small" type="text"
                :placeholder="t('warehouses.filterPlaceholderFactoryCode')" @update:model-value="onFilterTextInput" />
            </template>
          </Column>
          <Column field="factoryName" :header="t('warehouses.factoryName')" :show-filter-menu="false">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="70%" height="1rem" />
              <template v-else>{{ data.factoryName }}</template>
            </template>
            <template #filter>
              <InputText v-model="filterForm.factoryName" class="w-full" size="small" type="text"
                :placeholder="t('warehouses.filterPlaceholderFactoryName')" @update:model-value="onFilterTextInput" />
            </template>
          </Column>
          <Column field="warehouseCode" :header="t('warehouses.warehouseCode')" :show-filter-menu="false">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="55%" height="1rem" />
              <template v-else>{{ data.warehouseCode }}</template>
            </template>
            <template #filter>
              <InputText v-model="filterForm.warehouseCode" class="w-full filter-code" size="small" type="text"
                :placeholder="t('warehouses.filterPlaceholderWarehouseCode')" @update:model-value="onFilterTextInput" />
            </template>
          </Column>
          <Column field="warehouseName" :header="t('warehouses.warehouseName')" :show-filter-menu="false">
            <template #body="{ data }">
              <Skeleton v-if="loading" width="70%" height="1rem" />
              <template v-else>{{ data.warehouseName }}</template>
            </template>
            <template #filter>
              <Select v-model="filterForm.warehouseName" class="w-full max-w-full min-w-0" size="small"
                :options="warehouseOptions" option-label="label" option-value="value"
                :placeholder="t('warehouses.filterPlaceholderWarehouseName')" :loading="warehouseLoading" show-clear
                @show="loadWarehouseOptions" @update:model-value="resetAndLoad" />
            </template>
          </Column>
          <template #empty>
            <div
              class="table-empty flex min-h-full flex-col items-center justify-center gap-2 px-4 py-10 text-center text-muted">
              <i class="pi pi-inbox text-[1.75rem]" />
              <p class="m-0 font-semibold text-ink">{{ t('warehouses.emptyTitle') }}</p>
              <p class="m-0">{{ t('warehouses.emptyHint') }}</p>
            </div>
          </template>
        </DataTable>
      </div>
    </div>
  </div>
</template>
