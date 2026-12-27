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
  const successCallback = handleSslCommerzSuccess(database, env);
  const failureCallback = handleSslCommerzFailure(database, env);

  router.post('/sslcommerz/success', successCallback);
  router.post('/sslcommerz/ipn', successCallback);
  router.post('/sslcommerz/fail', failureCallback);
  router.post('/sslcommerz/cancel', failureCallback);

  return router;
}
