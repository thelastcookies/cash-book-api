import type { Context } from 'koa';
import { categoryService } from '../service';

/** 解析并校验类别名称：非法时返回 undefined，合法时返回去除首尾空格后的名称 */
const parseName = (name: unknown): string | undefined => {
  if (typeof name !== 'string') return undefined;
  const trimmed = name.trim();
  if (trimmed === '' || trimmed.length > 50) return undefined;
  return trimmed;
};

/** 唯一键冲突（duplicate entry）判定 */
const isDuplicateError = (err: unknown): boolean => {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 'P2002';
};

/** 目标记录不存在判定（Prisma P2025） */
const isNotFoundError = (err: unknown): boolean => {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 'P2025';
};

export const save = async (ctx: Context) => {
  const req = ctx.request.body as { name?: unknown };

  const name = parseName(req.name);
  if (name === undefined) {
    ctx.status = 400;
    ctx.body = { msg: '类别名称不能为空且不能超过 50 个字符' };
    return;
  }

  try {
    ctx.status = 201;
    ctx.body = await categoryService.saveCategory({ name });
  } catch (err) {
    if (isDuplicateError(err)) {
      ctx.status = 400;
      ctx.body = { msg: '类别名称已存在' };
      return;
    }
    throw err;
  }
};

export const update = async (ctx: Context) => {
  const id = Number(ctx.params.id);
  if (isNaN(id)) {
    ctx.status = 400;
    ctx.body = { msg: '无效的 ID 参数' };
    return;
  }

  const req = ctx.request.body as { name?: unknown };
  const name = parseName(req.name);
  if (name === undefined) {
    ctx.status = 400;
    ctx.body = { msg: '类别名称不能为空且不能超过 50 个字符' };
    return;
  }

  try {
    ctx.body = await categoryService.updateCategory(id, { name });
  } catch (err) {
    if (isDuplicateError(err)) {
      ctx.status = 400;
      ctx.body = { msg: '类别名称已存在' };
      return;
    }
    if (isNotFoundError(err)) {
      ctx.status = 404;
      ctx.body = { msg: '类别不存在' };
      return;
    }
    throw err;
  }
};

export const list = async (ctx: Context) => {
  const [list, total] = await Promise.all([categoryService.getCategoryList(), categoryService.getCategoryCount()]);
  ctx.body = { list, total };
};

export const detail = async (ctx: Context) => {
  const id = Number(ctx.params.id);
  if (isNaN(id)) {
    ctx.status = 400;
    ctx.body = { msg: '无效的 ID 参数' };
    return;
  }

  const result = await categoryService.getCategoryById(id);
  if (!result) {
    ctx.status = 404;
    ctx.body = { msg: '类别不存在' };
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

  try {
    ctx.body = await categoryService.deleteCategory(id);
  } catch (err) {
    if (isNotFoundError(err)) {
      ctx.status = 404;
      ctx.body = { msg: '类别不存在' };
      return;
    }
    throw err;
  }
};
