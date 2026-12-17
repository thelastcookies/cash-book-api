import Router from '@koa/router';
import { categoryController } from '../controller';

const router = new Router({
  prefix: '/category',
});

router.get('/', categoryController.list);
router.get('/:id', categoryController.detail);
router.post('/', categoryController.save);
router.put('/:id', categoryController.update);
router.delete('/:id', categoryController.remove);

export default router;
