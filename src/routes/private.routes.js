import { Router } from 'express';
import { ObjectId } from 'mongodb';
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

function buildUserFilter(user) {
  const rawId = user?.id ?? user?._id;
  if (rawId && ObjectId.isValid(String(rawId)) && String(rawId).length === 24) {
    return { $or: [{ _id: rawId }, { _id: new ObjectId(String(rawId)) }] };
  }
  if (rawId) {
    return { _id: rawId };
  }
  return { email: user.email };
}

function createProfilePatchHandler(database) {
  return async (req, res, next) => {
    try {
      const { name, phone, address, defaultAddress } = req.body ?? {};
      const updates = {};

      if (typeof name === 'string' && name.trim()) {
        updates.name = name.trim();
      }
      if (typeof phone === 'string') {
        updates.phone = phone.trim();
      }
      const nextAddress = address ?? defaultAddress;
      if (typeof nextAddress === 'string') {
        const trimmed = nextAddress.trim();
        updates.address = trimmed;
        updates.defaultAddress = trimmed;
      }

      if (Object.keys(updates).length === 0) {
        return res
          .status(400)
          .json({ message: 'No valid profile fields provided.' });
      }

      updates.updatedAt = new Date();

      const usersCollection = database.collection('user');
      const filter = buildUserFilter(req.user);

      await usersCollection.updateOne(filter, { $set: updates });
      const updatedUser = await usersCollection.findOne(filter);

      return res.json({
        message: 'Profile updated successfully.',
        user: {
          ...req.user,
          ...updatedUser,
        },
      });
    } catch (error) {
      return next(error);
    }
  };
}

export function createCustomerRouter(database, auth, env) {
  const router = Router();
  router.use(requireAuth(auth, database, env), requireRole('customer'));

  router.get('/profile', (req, res) => {
    res.json({ user: req.user });
  });
  router.patch('/profile', createProfilePatchHandler(database));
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
  router.patch('/profile', createProfilePatchHandler(database));

  router.get('/dashboard', showManagerDashboard(database));

  return router;
}

export function createAdminRouter(database, auth, env) {
  const router = Router();
  router.use(requireAuth(auth, database, env), requireRole('admin'));
  router.get('/profile', (req, res) => res.json({ user: req.user }));
  router.patch('/profile', createProfilePatchHandler(database));
  router.get('/dashboard', showAdminDashboard(database));
  router.get('/people', listAdminPeople(database));
  router.get('/packages', listAdminPackages(database));
  router.patch('/packages/:id/visibility', setPackageVisibility(database));
  router.get('/bookings', listAdminBookings(database));
  return router;
}
