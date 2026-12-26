import { Router } from 'express';
import {
  getPublicPackage,
  listPublicPackages,
} from '../controllers/public-package.controller.js';

export function createPublicPackageRouter(database) {
  const router = Router();

  router.get('/', listPublicPackages(database));
  router.get('/:id', getPublicPackage(database));

  return router;
}
