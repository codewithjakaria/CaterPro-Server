import { Router } from 'express';
import { createReadinessController } from '../controllers/readiness.controller.js';

export function createReadinessRouter(database) {
  const readinessRouter = Router();
  readinessRouter.get('/', createReadinessController(database));
  return readinessRouter;
}
