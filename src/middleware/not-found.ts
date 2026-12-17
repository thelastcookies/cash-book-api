import type { Context, Next } from 'koa';

const notFoundMiddleware = async (ctx: Context, next: Next) => {
  await next();
  // 仅当路由未命中（无响应体）时兜底，避免覆盖业务接口返回的 404 文案
  if (ctx.status === 404 && !ctx.body) {
    ctx.status = 404;
    ctx.body = {
      msg: 'Not Found',
      detail: `The api path ${ctx.path} does not exist`,
    };
  }
};

export default notFoundMiddleware;
