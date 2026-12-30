import express from 'express';
import { authenticateAdmin } from '../middleware/admin-auth-middleware.js';
import { requirePermission } from '../middleware/admin-permission-middleware.js';
import { executeQuery } from '../services/mysql-services.js';
import { addAuditLog } from '../services/audit-service.js';

const router = express.Router();
router.use(authenticateAdmin);

// Users
router.get('/users', requirePermission('users.read'), async (_req, res, next) => {
  try {
    const rows = await executeQuery(
      `SELECT id, name, mobile, email, city, state, status, last_login_at, created_at
       FROM users WHERE deleted_at IS NULL ORDER BY id DESC LIMIT 100`,
    );
    res.status(200).json({ success: true, message: 'Users fetched.', data: rows });
  } catch (error) {
    next(error);
  }
});

router.patch('/users/:id/status', requirePermission('users.suspend'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body;
    if (!['active', 'suspended', 'blocked'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }
    await executeQuery('UPDATE users SET status = ? WHERE id = ?', [status, id]);
    await addAuditLog(req.admin.id, 'user.status', 'user', id, { status });
    res.status(200).json({ success: true, message: `User status updated to ${status}.` });
  } catch (error) {
    next(error);
  }
});

// Orders
router.get('/orders', requirePermission('orders.read'), async (_req, res, next) => {
  try {
    const rows = await executeQuery(
      `SELECT o.*, b.name AS buyer_name, s.name AS seller_name
       FROM orders o
       LEFT JOIN users b ON b.id = o.buyer_id
       LEFT JOIN users s ON s.id = o.seller_id
       ORDER BY o.id DESC LIMIT 100`,
    );
    res.status(200).json({ success: true, message: 'Orders fetched.', data: rows });
  } catch (error) {
    next(error);
  }
});

// Disputes
router.get('/disputes', requirePermission('disputes.resolve'), async (_req, res, next) => {
  try {
    const rows = await executeQuery(
      `SELECT d.*, u.name AS raised_by_name, u.mobile AS raised_by_mobile
       FROM disputes d
       JOIN users u ON u.id = d.raised_by
       ORDER BY d.id DESC`,
    );
    res.status(200).json({ success: true, message: 'Disputes fetched.', data: rows });
  } catch (error) {
    next(error);
  }
});

router.post('/disputes/:id/resolve', requirePermission('disputes.resolve'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const resolution = String(req.body.resolution || '').trim();
    if (!resolution) {
      return res.status(400).json({ success: false, message: 'Resolution text is required.' });
    }
    await executeQuery(
      `UPDATE disputes SET status = 'resolved', resolution = ?, resolved_by = ? WHERE id = ?`,
      [resolution, req.admin.id, id],
    );
    await addAuditLog(req.admin.id, 'dispute.resolve', 'dispute', id, { resolution });
    res.status(200).json({ success: true, message: 'Dispute resolved.' });
  } catch (error) {
    next(error);
  }
});

// Settings
router.get('/settings', requirePermission('settings.manage'), async (_req, res, next) => {
  try {
    const rows = await executeQuery('SELECT setting_key, setting_value FROM settings ORDER BY setting_key ASC');
    res.status(200).json({ success: true, message: 'Settings fetched.', data: rows });
  } catch (error) {
    next(error);
  }
});

router.put('/settings/:key', requirePermission('settings.manage'), async (req, res, next) => {
  try {
    const key = String(req.params.key);
    const value = String(req.body.value ?? '');
    await executeQuery(
      `INSERT INTO settings (setting_key, setting_value) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [key, value],
    );
    await addAuditLog(req.admin.id, 'setting.update', 'setting', null, { key, value });
    res.status(200).json({ success: true, message: 'Setting updated.' });
  } catch (error) {
    next(error);
  }
});

export default router;
