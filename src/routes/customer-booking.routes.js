import { Router } from 'express';
import {
  cancelCustomerBooking,
  createCustomerBooking,
  getCustomerBooking,
  listCustomerBookings,
} from '../controllers/customer-booking.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';

export function createCustomerBookingRouter(database, auth, env) {
  const router = Router();

  router.use(requireAuth(auth, database, env));
  router.use(requireRole('customer'));

  router.get('/', listCustomerBookings(database));
  router.post('/', createCustomerBooking(database));
  router.get('/:id', getCustomerBooking(database));
  router.patch('/:id/cancel', cancelCustomerBooking(database));

  return router;
}
