import { Router } from 'express';
import {
  getManagerBooking,
  listManagerBookings,
  updateManagerBookingStatus,
} from '../controllers/manager-booking.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';

export function createManagerBookingRouter(database, auth, env) {
  const router = Router();

  router.use(requireAuth(auth, database, env));
  router.use(requireRole('manager'));

  router.get('/', listManagerBookings(database));
  router.get('/:id', getManagerBooking(database));
  router.patch('/:id', updateManagerBookingStatus(database));
  router.patch('/:id/status', updateManagerBookingStatus(database));

  return router;
}
