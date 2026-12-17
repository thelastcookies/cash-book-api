import { prisma } from '../prisma.ts';
import type { CategoryUncheckedCreateInput, CategoryUncheckedUpdateInput } from '../generated/prisma/models/Category.ts';

export const getCategoryById = (id: number) => {
  return prisma.category.findUnique({ where: { id } });
};

/** 类别全量列表：类别数量有限，不做分页，按 id 升序保证新增类别排在末尾 */
export const getCategoryList = () => {
  return prisma.category.findMany({ orderBy: { id: 'asc' } });
};

export const getCategoryCount = () => {
  return prisma.category.count();
};

export const saveCategory = (data: CategoryUncheckedCreateInput) => {
  return prisma.category.create({ data });
};

export const updateCategory = (id: number, data: CategoryUncheckedUpdateInput) => {
  return prisma.category.update({ where: { id }, data });
};

export const deleteCategory = (id: number) => {
  return prisma.category.delete({ where: { id } });
};
