import Router from '@koa/router';
import { recordController } from '../controller';
import authMiddleware from '../middleware/auth.ts';

const router = new Router({
  prefix: '/record',
});

// router.use(authMiddleware);
router.get('/', recordController.list);
router.get('/statistics', recordController.statistics);
router.get('/:id', recordController.detail);
router.post('/', recordController.save);
router.put('/:id', recordController.save);
router.delete('/:id', recordController.remove);

export default router;
