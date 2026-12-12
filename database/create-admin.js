require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');
const { pool, query } = require('../config/db');

async function createAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254
      || Buffer.byteLength(password) < 8 || Buffer.byteLength(password) > 72) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (8 to 72 bytes) before running npm run admin.');
  }
  await query('INSERT INTO users (name,email,password_hash,phone,address,role) VALUES (?,?,?,?,?,?)',
    ['Store Admin', email, await bcrypt.hash(password, 10), '0500000000', 'Store office', 'admin']);
  console.log('Administrator created.');
}
createAdmin().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => pool.end());
