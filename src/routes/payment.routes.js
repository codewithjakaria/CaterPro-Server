import { Router } from 'express';
import {
  createCustomerPaymentSession,
  handleSslCommerzFailure,
  handleSslCommerzSuccess,
  listAdminPayments,
  listCustomerPayments,
  listManagerPayments,
} from '../controllers/payment.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';

export function createCustomerPaymentRouter(database, auth, env) {
  const router = Router();
  router.use(requireAuth(auth, database, env));
  router.use(requireRole('customer'));

  router.post('/bookings/:bookingId/session', createCustomerPaymentSession(database, env));
  router.get('/', listCustomerPayments(database));

  return router;
}

export function createManagerPaymentRouter(database, auth, env) {
  const router = Router();
  router.use(requireAuth(auth, database, env));
  router.use(requireRole('manager'));
  router.get('/', listManagerPayments(database));
  return router;
}

export function createAdminPaymentRouter(database, auth, env) {
  const router = Router();
  router.use(requireAuth(auth, database, env));
  router.use(requireRole('admin'));
  router.get('/', listAdminPayments(database));
  return router;
}

export function createSslCommerzCallbackRouter(database, env) {
  const router = Router();
  router.post('/sslcommerz/success', handleSslCommerzSuccess(database, env, true));
  router.post('/sslcommerz/ipn', handleSslCommerzSuccess(database, env));
  router.post('/sslcommerz/fail', handleSslCommerzFailure(database, env, true));
  router.post('/sslcommerz/cancel', handleSslCommerzFailure(database, env, true));

  return router;
}
