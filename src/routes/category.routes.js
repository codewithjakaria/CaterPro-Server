import { Router } from 'express';
import {
  createCategory,
  activateCategory,
  deactivateCategory,
  listAdminCategories,
  listPublicCategories,
  updateCategory,
} from '../controllers/category.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';

export function createPublicCategoryRouter(database) {
  const router = Router();
  router.get('/', listPublicCategories(database));
  return router;
}

export function createAdminCategoryRouter(database, auth, env) {
  const router = Router();

  router.use(requireAuth(auth, database, env));
  router.use(requireRole('admin'));

  router.get('/', listAdminCategories(database));
  router.post('/', createCategory(database));
  router.put('/:id', updateCategory(database));
  router.delete('/:id', deactivateCategory(database));
  router.patch('/:id/activate', activateCategory(database));

  return router;
}
