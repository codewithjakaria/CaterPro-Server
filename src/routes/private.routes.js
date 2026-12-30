import { Router } from 'express';
import {
  createChat,
  createRecommendations,
} from '../controllers/assistant.controller.js';
import {
  listAdminBookings,
  listAdminPackages,
  listAdminPeople,
  setPackageVisibility,
} from '../controllers/admin-catalog.controller.js';
import {
  showAdminDashboard,
  showCustomerDashboard,
  showManagerDashboard,
} from '../controllers/dashboard.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireRole } from '../middlewares/role.middleware.js';

export function createCustomerRouter(database, auth, env) {
  const router = Router();
  router.use(requireAuth(auth, database, env), requireRole('customer'));

  router.get('/profile', (req, res) => {
    res.json({ user: req.user });
  });
  router.get('/dashboard', showCustomerDashboard(database));
  router.post(
    '/assistant/recommendations',
    createRecommendations(database, env),
  );
  router.post('/assistant/chat', createChat(database, env));

  return router;
}

export function createManagerRouter(database, auth, env) {
  const router = Router();
  router.use(requireAuth(auth, database, env), requireRole('manager'));

  router.get('/profile', (req, res) => {
    res.json({ user: req.user });
  });

  router.get('/dashboard', showManagerDashboard(database));

  return router;
}

export function createAdminRouter(database, auth, env) {
  const router = Router();
  router.use(requireAuth(auth, database, env), requireRole('admin'));
  router.get('/profile', (req, res) => res.json({ user: req.user }));
  router.get('/dashboard', showAdminDashboard(database));
  router.get('/people', listAdminPeople(database));
  router.get('/packages', listAdminPackages(database));
  router.patch('/packages/:id/visibility', setPackageVisibility(database));
  router.get('/bookings', listAdminBookings(database));
  return router;
}
