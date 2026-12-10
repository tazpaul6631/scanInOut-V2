import { mobileFlavor } from '@/config/mobile-flavor'
import { http } from '@/services/http'
import type {
  ApiResponse,
  StorageQueryResult,
  StorageQueryResultRequest,
  TemporaryStorageQueryResult,
  TemporaryStorageQueryResultRequest,
  ViewCategoryBase,
  ViewTemporaryStorageWarehouse,
  ViewWarehouseBase,
  WarehouseQueryResult,
  WarehouseQueryResultRequest,
} from '@/types/api'

export async function queryWarehouseBaseList() {
  const { data } = await http.post<ApiResponse<ViewWarehouseBase[]>>('/category/whc/getbaselist', {})
  return data
}

export async function queryWarehouseFullBaseList() {
  const { data } = await http.post<ApiResponse<ViewWarehouseBase[]>>('/category/whc/getfullbaselist', {})
  return data
}

export async function queryTemporaryStorageList() {
  const { data } = await http.post<ApiResponse<ViewTemporaryStorageWarehouse[]>>(
    '/category/twhc/getlist',
    {},
  )
  return data
}

export async function queryWarehouseResult(params: WarehouseQueryResultRequest = {}) {
  const { data } = await http.post<ApiResponse<WarehouseQueryResult>>(
    '/category/whc/queryresult',
    params,
  )
  return data
}

export async function queryStorageResult(params: StorageQueryResultRequest = {}) {
  const { data } = await http.post<ApiResponse<StorageQueryResult>>(
    '/category/sc/queryresult',
    params,
  )
  return data
}

export async function queryTemporaryStorageResult(params: TemporaryStorageQueryResultRequest = {}) {
  const { data } = await http.post<ApiResponse<TemporaryStorageQueryResult>>(
    '/category/tsc/queryresult',
    params,
  )
  return data
}

export async function queryScanTypeBaseList() {
  const flavor = mobileFlavor()
  const { data } = await http.post<ApiResponse<ViewCategoryBase[]>>('/category/stc/getbaselist', {
    isActive: true,
    ...(flavor === 'inventory' ? { isTemporary: false } : {}),
    ...(flavor === 'temporary' ? { isTemporary: true } : {}),
  })
  return data
}

export async function queryBoxStateBaseList() {
  const { data } = await http.post<ApiResponse<ViewCategoryBase[]>>('/category/bsc/getbaselist', {
    isActive: true,
  })
  return data
}

/** Inventory and temporary name lists share `{ data: string[], success, message }`. */
export async function queryStorageNameList() {
  const url =
    mobileFlavor() === 'temporary' ? '/category/tsc/getnamelist' : '/category/sc/getnamelist'
  const { data } = await http.get<ApiResponse<string[]>>(url)
  return data
}
