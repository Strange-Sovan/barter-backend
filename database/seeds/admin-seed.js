import bcrypt from 'bcryptjs';
import pool from '../../config/dbConfig.js';

const name = process.env.SEED_ADMIN_NAME || 'Platform Admin';
const email = process.env.SEED_ADMIN_EMAIL;
const mobile = process.env.SEED_ADMIN_MOBILE;
const password = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';

if (!email || !mobile) {
  console.error('SEED_ADMIN_EMAIL and SEED_ADMIN_MOBILE are required.');
  process.exit(1);
}

const passwordHash = await bcrypt.hash(password, 12);
const connection = await pool.getConnection();

try {
  await connection.beginTransaction();
  await connection.execute(
    `INSERT INTO admins (name, email, mobile, password_hash, status)
     VALUES (?, ?, ?, ?, 'active')
     ON DUPLICATE KEY UPDATE name = VALUES(name), mobile = VALUES(mobile),
                               password_hash = VALUES(password_hash), status = 'active'`,
    [name, email, mobile, passwordHash],
  );

  const [adminRows] = await connection.execute(
    'SELECT id FROM admins WHERE email = ? LIMIT 1',
    [email],
  );
  const adminId = adminRows[0].id;

  await connection.execute(
    `INSERT IGNORE INTO roles (name) VALUES ('Super Admin'), ('Category Admin'), ('Listing Admin')`,
  );
  await connection.execute(
    `INSERT IGNORE INTO permissions (name, perm_key) VALUES
      ('Manage categories', 'category.manage'),
      ('Approve listings', 'listing.approve'),
      ('Manage admins', 'admin.manage'),
      ('Resolve disputes', 'dispute.resolve')`,
  );

  await connection.execute(
    `INSERT IGNORE INTO admin_roles (admin_id, role_id)
     SELECT ?, r.id FROM roles r WHERE r.name = 'Super Admin'`,
    [adminId],
  );
  await connection.execute(
    `INSERT IGNORE INTO role_permissions (role_id, permission_id)
     SELECT r.id, p.id FROM roles r JOIN permissions p
     WHERE r.name = 'Super Admin'`,
  );

  await connection.commit();
  console.log(`Seeded admin ${email}`);
} catch (error) {
  await connection.rollback();
  console.error(error.message);
  process.exitCode = 1;
} finally {
  connection.release();
  await pool.end();
}
