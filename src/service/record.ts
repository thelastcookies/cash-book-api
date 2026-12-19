import { prisma } from '../prisma.ts';
import type { BaseRecordUncheckedCreateInput, BaseRecordUncheckedUpdateInput } from '../generated/prisma/models/BaseRecord.ts';

export const getRecordById = (id: number) => {
  return prisma.baseRecord.findUnique({
    where: { id },
    include: { category: { select: { id: true, name: true } } },
  });
};

export const getRecordList = (params: {
  skip?: number;
  take?: number;
  where?: Record<string, any>;
  orderBy?: Record<string, string> | Record<string, string>[];
}) => {
  return prisma.baseRecord.findMany({
    skip: params.skip,
    take: params.take,
    where: params.where,
    orderBy: params.orderBy,
    // 列表项携带分类信息，供前端做分类聚合展示
    include: { category: { select: { id: true, name: true } } },
  });
};

export const getRecordCount = (where?: Record<string, any>) => {
  return prisma.baseRecord.count({ where });
};

export const saveRecord = (data: BaseRecordUncheckedCreateInput) => {
  return prisma.baseRecord.create({ data });
};

export const updateRecord = (id: number, data: BaseRecordUncheckedUpdateInput) => {
  return prisma.baseRecord.update({ where: { id }, data });
};

export const deleteRecord = (id: number) => {
  return prisma.baseRecord.delete({ where: { id } });
};

/** 月度金额统计行：month 为月份（1-12），total 为该月 amount 总和 */
export interface MonthlyAmountStat {
  month: number;
  total: number;
}

/** 业务时区偏移小时数：created_at 以 UTC 存储，统计口径按东八区（Asia/Shanghai）划分月份 */
const TZ_OFFSET_HOURS = 8;

/** 统计指定时间范围内各月份的 amount 总和（左闭右开区间），已报销记录不参与统计 */
export const getMonthlyAmountSum = async (start: Date, end: Date): Promise<MonthlyAmountStat[]> => {
  // created_at 存储为 UTC，需先换算到东八区再取月份，避免跨日记录被归入相邻月份
  const rows = await prisma.$queryRaw<{ month: number; total: number }[]>`
    SELECT MONTH(DATE_ADD(created_at, INTERVAL ${TZ_OFFSET_HOURS} HOUR)) AS month, IFNULL(SUM(amount), 0) AS total
    FROM base_record
    WHERE created_at >= ${start} AND created_at < ${end} AND is_reimbursed = 0
    GROUP BY month
    ORDER BY month
  `;
  // mysql2 可能将聚合结果返回为字符串，统一转换为 number 并保留两位小数，消除 Float 累加的浮点尾差
  return rows.map((row) => ({
    month: Number(row.month),
    total: Math.round(Number(row.total) * 100) / 100,
  }));
};
