import {
  getAdminDashboard,
  getCustomerDashboard,
  getManagerDashboard,
} from '../services/dashboard.service.js';

export function showManagerDashboard(database) {
  return async function managerDashboard(req, res) {
    const dashboard = await getManagerDashboard(database, req.user.id);
    res.status(200).json({ dashboard });
  };
}

export function showAdminDashboard(database) {
  return async function adminDashboard(req, res) {
    const dashboard = await getAdminDashboard(database);
    res.status(200).json({ dashboard });
  };
}

export function showCustomerDashboard(database) {
  return async function customerDashboard(req, res) {
    const dashboard = await getCustomerDashboard(database, req.user.id);
    res.status(200).json({ dashboard });
  };
}
