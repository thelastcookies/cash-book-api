import Router from '@koa/router';
import record from './record.ts';
import auth from './auth.ts';
import category from './category.ts';

const router = new Router({
  prefix: '/api',
});

router.get('/', async (ctx) => {
  ctx.type = 'html';
  ctx.body = '<h1>hello world!</h1>';
});

router.use(auth.routes(), auth.allowedMethods());
router.use(record.routes(), record.allowedMethods());
router.use(category.routes(), category.allowedMethods());

export default router;
