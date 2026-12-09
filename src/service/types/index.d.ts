/** record 列表查询请求参数（GET /record） */
export interface RecordListQueryParams {
  /** 页码，与 pageSize 同时存在时启用分页 */
  page?: string;
  /** 每页条数，与 page 同时存在时启用分页 */
  pageSize?: string;
  /** 关键词，对 record 字段做模糊匹配 */
  keyword?: string;
  /** 金额精确匹配 */
  amount?: string;
  /** 开始时间（含），按 createdAt 过滤；支持年月日（2026-12-01）或年月日时分（2026-12-01 09:30） */
  startTime?: string;
  /** 结束时间（含），按 createdAt 过滤；支持年月日（2026-12-01）或年月日时分（2026-12-01 09:30） */
  endTime?: string;
}

/** record 年度统计请求参数（GET /record/statistics） */
export interface RecordStatQueryParams {
  /** 统计年份，四位数字，如 2026 */
  year?: string;
}
