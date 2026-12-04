import { http } from '@/services/http'
import type { ApiResponse, SummaryReportRequest, ViewSummaryReport } from '@/types/api'

export async function querySummaryReport(params: SummaryReportRequest = {}) {
  const { data } = await http.post<ApiResponse<ViewSummaryReport[]>>('/report/rc/srreport', params)
  return data
}
