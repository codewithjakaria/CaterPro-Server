import { Router } from 'express';
import { COLLECTIONS } from '../config/collections.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireDocumentOwner } from '../middlewares/owner.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';

export function createCustomerRouter(database, auth, env) {
  const router = Router();
  router.use(requireAuth(auth, database, env), requireRole('customer'));

  router.get('/profile', (req, res) => {
    res.json({ user: req.user });
  });

  router.get(
    '/bookings/:id',
    requireDocumentOwner(database, COLLECTIONS.bookings, 'customerId'),
    (req, res) => res.json({ booking: req.resource }),
  );

  return router;
}

export function createManagerRouter(database, auth, env) {
  const router = Router();
  router.use(requireAuth(auth, database, env), requireRole('manager'));

  router.get('/profile', (req, res) => {
    res.json({ user: req.user });
  });

  router.get(
    '/bookings/:id',
    requireDocumentOwner(database, COLLECTIONS.bookings, 'managerId'),
    (req, res) => res.json({ booking: req.resource }),
  );

  return router;
}

export function createAdminRouter(database, auth, env) {
  const router = Router();
  router.use(requireAuth(auth, database, env), requireRole('admin'));
  router.get('/profile', (req, res) => res.json({ user: req.user }));
  return router;
}
