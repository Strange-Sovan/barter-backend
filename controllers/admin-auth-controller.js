import {
  generateAndSaveOtp,
  verifyOtp,
} from '../services/otp-service.js';
import {
  generateAdminAccessToken,
  generateRefreshToken,
  hashRefreshToken,
} from '../services/jwt.js';
import { executeQuery, executeTransaction } from '../services/mysql-services.js';
import { loginAdminByOtp } from '../services/admin-auth-service.js';
import { env } from '../config/env.js';

export const sendAdminOtp = async (req, res, next) => {
  try {
    const mobile = String(req.body.mobile || '');
    if (!/^[0-9]{10,15}$/.test(mobile)) {
      return res.status(400).json({ success: false, message: 'Valid mobile number is required.' });
    }
    await loginAdminByOtp(mobile);
    const result = await generateAndSaveOtp(mobile, 'login');
    res.status(200).json({
      success: true,
      message: 'OTP sent successfully.',
      data: { expiresIn: result.expiresIn, ...(env.nodeEnv === 'development' ? { developmentOtp: result.developmentOtp } : {}) },
    });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    next(error);
  }
};

export const loginAdmin = async (req, res, next) => {
  try {
    const mobile = String(req.body.mobile || '');
    const otp = String(req.body.otp || '');
    if (!/^[0-9]{10,15}$/.test(mobile) || !/^[0-9]{6}$/.test(otp)) {
      return res.status(400).json({ success: false, message: 'Valid mobile number and 6-digit OTP are required.' });
    }
    await verifyOtp(mobile, otp, 'login');
    const admin = await loginAdminByOtp(mobile);
    const refreshToken = generateRefreshToken();
    const refreshTokenHash = hashRefreshToken(refreshToken);

    await executeTransaction(async (connection) => {
      await connection.execute(
        `INSERT INTO admin_sessions (admin_id, token_hash, expires_at)
         VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 30 DAY))`,
        [admin.id, refreshTokenHash],
      );
      await connection.execute(
        `UPDATE admins SET mobile_verified_at = COALESCE(mobile_verified_at, NOW()) WHERE id = ?`,
        [admin.id],
      );
    });

    res.cookie('adminRefreshToken', refreshToken, {
      httpOnly: true,
      secure: env.nodeEnv === 'production',
      sameSite: 'lax',
      path: '/api/admin/auth',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });

    res.status(200).json({
      success: true,
      message: 'Admin login successful.',
      data: { accessToken: generateAdminAccessToken(admin), admin: { id: admin.id, name: admin.name, email: admin.email, mobile: admin.mobile } },
    });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    next(error);
  }
};

export const refreshAdmin = async (req, res, next) => {
  try {
    const oldToken = req.cookies?.adminRefreshToken;
    if (!oldToken) return res.status(401).json({ success: false, message: 'Refresh token is missing.' });
    const oldHash = hashRefreshToken(oldToken);
    const newToken = generateRefreshToken();
    const newHash = hashRefreshToken(newToken);

    const admin = await executeTransaction(async (connection) => {
      const [rows] = await connection.execute(
        `SELECT s.id AS session_id, a.id, a.name, a.email, a.mobile, a.status
         FROM admin_sessions s
         JOIN admins a ON a.id = s.admin_id
         WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > NOW()
         LIMIT 1 FOR UPDATE`,
        [oldHash],
      );
      if (!rows.length) {
        const error = new Error('Invalid or expired admin refresh token.');
        error.statusCode = 401;
        throw error;
      }
      if (rows[0].status !== 'active') {
        const error = new Error('Admin account is blocked.');
        error.statusCode = 403;
        throw error;
      }
      await connection.execute('UPDATE admin_sessions SET revoked_at = NOW() WHERE id = ?', [rows[0].session_id]);
      await connection.execute(
        `INSERT INTO admin_sessions (admin_id, token_hash, expires_at)
         VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 30 DAY))`,
        [rows[0].id, newHash],
      );
      return rows[0];
    });

    res.cookie('adminRefreshToken', newToken, { httpOnly: true, secure: env.nodeEnv === 'production', sameSite: 'lax', path: '/api/admin/auth', maxAge: 30 * 24 * 60 * 60 * 1000 });
    res.status(200).json({ success: true, message: 'Admin access token refreshed successfully.', data: { accessToken: generateAdminAccessToken(admin) } });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    next(error);
  }
};

export const logoutAdmin = async (req, res, next) => {
  try {
    const token = req.cookies?.adminRefreshToken;
    if (token) {
      await executeQuery(
        `UPDATE admin_sessions SET revoked_at = NOW()
         WHERE admin_id = ? AND token_hash = ? AND revoked_at IS NULL`,
        [req.admin.id, hashRefreshToken(token)],
      );
    }
    res.clearCookie('adminRefreshToken', { httpOnly: true, secure: env.nodeEnv === 'production', sameSite: 'lax', path: '/api/admin/auth' });
    res.status(200).json({ success: true, message: 'Admin logged out successfully.' });
  } catch (error) {
    next(error);
  }
};
