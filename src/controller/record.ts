import type { Context } from 'koa';
import { dayjs } from '../utils/date/index.ts';
import type { RecordListQueryParams, RecordStatQueryParams } from '../service/types/index.d.ts';
import { aiService, recordService } from '../service';
import logger from '../utils/log.ts';

/** 触发 AI 分类并回写 categoryId：fire-and-forget，失败仅记日志，不影响主流程 */
const classifyAsync = (recordId: number, recordText: string | null | undefined) => {
  if (recordText === null || recordText === undefined || recordText.trim() === '') return;
  aiService
    .classifyRecord(recordText)
    .then((categoryId) => {
      // 无匹配类别时保持原状，不回写
      if (categoryId === null) return;
      return recordService.updateRecord(recordId, { categoryId });
    })
    .catch((err) => {
      logger.error(`记录 ${recordId} AI 分类失败`, err);
    });
};

export const save = async (ctx: Context) => {
  const req = ctx.request.body;

  // 更新判定：优先取路径参数 id（PUT /:id），其次取 body 中的 id（POST 携带 id 更新）
  const rawId = ctx.params.id ?? req.id;
  const id = Number(rawId);
  const isUpdate = rawId !== undefined && rawId !== null && !isNaN(id);

  let resBody;
  if (isUpdate) {
    // 传入 categoryId 视为手动指定分类，直接落库且不触发 AI；record 文本变更且未手动指定时异步触发 AI 重分类
    const isManualCategory = req.categoryId !== undefined && req.categoryId !== null;
    resBody = await recordService.updateRecord(id, req);
    if (!isManualCategory && req.record !== undefined) {
      classifyAsync(id, resBody.record);
    }
  } else {
    resBody = await recordService.saveRecord(req);
    // 新增记录：立即响应，AI 分类异步进行
    classifyAsync(resBody.id, resBody.record);
  }
  ctx.status = isUpdate ? 200 : 201;
  ctx.body = resBody;
};

/** 校验时间字符串是否有效 */
const isValidDate = (value?: string) => !value || dayjs(value).isValid();

/** 判断时间字符串是否仅包含年月日（不含时分） */
const isDateOnly = (value: string) => /^\d{4}-\d{1,2}-\d{1,2}$/.test(value.trim());

/**
 * 查询记录列表：支持关键词、金额、创建时间范围过滤。
 * 传入 page/pageSize 时按分页返回，否则返回全部命中结果（批量查询场景）
 */
export const list = async (ctx: Context) => {
  const { page, pageSize, keyword, amount, startTime, endTime } = ctx.query as RecordListQueryParams;

  // 时间范围校验：必须为可解析的日期，且开始时间不能晚于结束时间
  if (!isValidDate(startTime) || !isValidDate(endTime)) {
    ctx.status = 400;
    ctx.body = { msg: '时间格式无效，支持年月日（2026-12-01）或年月日时分（2026-12-01 09:30）' };
    return;
  }
  if (startTime && endTime && dayjs(startTime).isAfter(dayjs(endTime))) {
    ctx.status = 400;
    ctx.body = { msg: '开始时间不能晚于结束时间' };
    return;
  }

  const where: Record<string, any> = {};
  if (keyword) where.record = { contains: keyword };
  if (amount) where.amount = Number(amount);

  // 时间范围过滤：startTime <= createdAt <= endTime
  if (startTime || endTime) {
    const createdAtRange: Record<string, Date> = {};
    if (startTime) {
      createdAtRange.gte = dayjs(startTime).toDate();
    }
    if (endTime) {
      // 仅传年月日时取当天结束时刻；带时分则精确到该分钟结束
      createdAtRange.lte = isDateOnly(endTime)
        ? dayjs(endTime).endOf('day').toDate()
        : dayjs(endTime).endOf('minute').toDate();
    }
    where.createdAt = createdAtRange;
  }

  const orderBy: Record<string, string>[] = [{ createdAt: 'desc' }, { id: 'desc' }];

  // 是否启用分页：同时存在 page 与 pageSize 时生效
  const isPaginated = page !== undefined && pageSize !== undefined;
  const pageNum = Math.max(1, Number(page));
  const pageSizeNum = Math.max(1, Number(pageSize));

  const [list, total] = await Promise.all([
    recordService.getRecordList({
      skip: isPaginated ? (pageNum - 1) * pageSizeNum : undefined,
      take: isPaginated ? pageSizeNum : undefined,
      where,
      orderBy,
    }),
    recordService.getRecordCount(where),
  ]);

  ctx.body = isPaginated ? { list, total, page: pageNum, pageSize: pageSizeNum } : { list, total };
};

/** 校验年份字符串是否为四位数字 */
const isValidYear = (value?: string) => /^\d{4}$/.test(value ?? '');

/**
 * 年度统计：按月汇总 amount 总和。
 * 未出现记录的月份总和为 0，保证固定返回 12 个月
 */
export const statistics = async (ctx: Context) => {
  const { year } = ctx.query as RecordStatQueryParams;
  if (!isValidYear(year)) {
    ctx.status = 400;
    ctx.body = { msg: '年份格式无效，示例：2026' };
    return;
  }

  const yearNum = Number(year);
  // 本地时区的年度起止时间（左闭右开），与列表查询的时间过滤口径一致
  const start = dayjs(`${yearNum}-01-01`).startOf('year').toDate();
  const end = dayjs(start).add(1, 'year').toDate();

  const rows = await recordService.getMonthlyAmountSum(start, end);
  ctx.body = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    total: rows.find((row) => row.month === i + 1)?.total ?? 0,
  }));
};

export const detail = async (ctx: Context) => {
  const id = Number(ctx.params.id);
  if (isNaN(id)) {
    ctx.status = 400;
    ctx.body = { msg: '无效的 ID 参数' };
    return;
  }

  const result = await recordService.getRecordById(id);
  if (!result) {
    ctx.status = 404;
    ctx.body = { msg: '记录不存在' };
    return;
  }

  ctx.body = result;
};

export const remove = async (ctx: Context) => {
  const id = Number(ctx.params.id);
  if (isNaN(id)) {
    ctx.status = 400;
    ctx.body = { msg: '无效的 ID 参数' };
    return;
  }

  ctx.body = await recordService.deleteRecord(id);
};

/**
 * 手动触发 AI 分类：同步等待结果并返回分类后的记录。
 * AI 未匹配到合适类别时 categoryId 保持原状，原样返回记录
 */
export const classify = async (ctx: Context) => {
  const id = Number(ctx.params.id);
  if (isNaN(id)) {
    ctx.status = 400;
    ctx.body = { msg: '无效的 ID 参数' };
    return;
  }

  const record = await recordService.getRecordById(id);
  if (!record) {
    ctx.status = 404;
    ctx.body = { msg: '记录不存在' };
    return;
  }
  if (record.record === null || record.record.trim() === '') {
    ctx.status = 400;
    ctx.body = { msg: '记录内容为空，无法分类' };
    return;
  }

  try {
    const categoryId = await aiService.classifyRecord(record.record);
    // 无匹配类别时不回写，保持原分类（可能为空）
    ctx.body = categoryId === null ? record : await recordService.updateRecord(id, { categoryId });
  } catch (err) {
    logger.error(`记录 ${id} 手动 AI 分类失败`, err);
    ctx.status = 502;
    ctx.body = { msg: 'AI 分类服务暂不可用，请稍后重试' };
  }
};
