import { Router } from 'express';
import {
  archiveManagerPackage,
  createManagerPackage,
  getManagerPackage,
  listManagerPackages,
  updateManagerPackage,
} from '../controllers/package.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';

export function createManagerPackageRouter(database, auth, env) {
  const router = Router();

  router.use(requireAuth(auth, database, env));
  router.use(requireRole('manager'));

  router.get('/', listManagerPackages(database));
  router.post('/', createManagerPackage(database));
  router.get('/:id', getManagerPackage(database));
  router.put('/:id', updateManagerPackage(database));
  router.delete('/:id', archiveManagerPackage(database));

  return router;
}
