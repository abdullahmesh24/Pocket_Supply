const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { body, validationResult, matchedData } = require('express-validator');
const { rateLimit } = require('express-rate-limit');
const { query } = require('../config/db');
const { requireLogin, sessionAction } = require('../config/middleware');

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-8', legacyHeaders: false,
  handler: (req, res) => showAuth(res.status(429), 'login', 'Too many sign-in attempts. Please try again in 15 minutes.') });
const email = body('email').isString().bail().trim().isLength({ max: 254 }).isEmail().toLowerCase();
const password = body('password').isString().bail().custom(value => Buffer.byteLength(value) >= 8 && Buffer.byteLength(value) <= 72);
const profileFields = [
  body('name').isString().bail().trim().isLength({ min: 2, max: 100 }),
  body('phone').isString().bail().trim().matches(/^[+\d][\d()\s-]{6,24}$/),
  body('address').isString().bail().trim().isLength({ min: 5, max: 255 })
];
const confirmedPassword = body('confirmPassword').isString().bail().custom((value, { req }) => value === req.body.password);

function showAuth(res, mode, error = '', values = {}) {
  res.render('auth', { title: mode === 'login' ? 'Sign in' : 'Create account', mode, error, values });
}
router.get('/login', (req, res) => showAuth(res, 'login'));
router.get('/register', (req, res) => showAuth(res, 'register'));

router.post('/register', email, password, confirmedPassword, ...profileFields, async (req, res) => {
  const data = matchedData(req);
  if (!validationResult(req).isEmpty()) {
    return showAuth(res.status(400), 'register', 'Check your details and make sure your passwords match.', data);
  }
  try {
    const hash = await bcrypt.hash(data.password, 10);
    await query('INSERT INTO users (name,email,password_hash,phone,address) VALUES (?,?,?,?,?)',
      [data.name, data.email, hash, data.phone, data.address]);
  } catch (error) {
    if (error.code !== 'ER_DUP_ENTRY') throw error;
    return showAuth(res.status(409), 'register', 'An account already uses that email.', data);
  }
  req.session.notice = 'Account created. Sign in to start shopping.';
  res.redirect('/login');
});

router.post('/login', loginLimiter, email, password, async (req, res) => {
  if (!validationResult(req).isEmpty()) return showAuth(res.status(400), 'login', 'Enter a valid email and password.');
  const [user] = await query('SELECT id,name,role,password_hash FROM users WHERE email = ?', [req.body.email]);
  if (!user || !await bcrypt.compare(req.body.password, user.password_hash)) {
    return showAuth(res.status(401), 'login', 'The email or password is incorrect.', { email: req.body.email });
  }
  await sessionAction(req, 'regenerate');
  req.session.user = { id: user.id, name: user.name, role: user.role };
  await sessionAction(req, 'save');
  res.redirect(user.role === 'admin' ? '/admin' : '/');
});

router.post('/logout', async (req, res) => {
  await sessionAction(req, 'destroy');
  res.clearCookie('pocket.sid');
  res.redirect('/');
});

router.get('/account', requireLogin, async (req, res) => {
  const [profile] = await query('SELECT name,email,phone,address FROM users WHERE id = ?', [req.session.user.id]);
  res.render('account', { title: 'My account', profile });
});
router.post('/account', requireLogin, ...profileFields, async (req, res) => {
  if (!validationResult(req).isEmpty()) {
    req.session.notice = 'Check your name, phone number and address.';
    return res.redirect('/account');
  }
  await query('UPDATE users SET name=?,phone=?,address=? WHERE id=?',
    [req.body.name, req.body.phone, req.body.address, req.session.user.id]);
  req.session.user.name = req.body.name;
  req.session.notice = 'Profile updated.';
  res.redirect('/account');
});
router.post('/account/password', requireLogin, password, confirmedPassword, async (req, res) => {
  const [account] = await query('SELECT password_hash FROM users WHERE id=?', [req.session.user.id]);
  if (!validationResult(req).isEmpty() || typeof req.body.currentPassword !== 'string'
      || Buffer.byteLength(req.body.currentPassword) > 72 || !await bcrypt.compare(req.body.currentPassword, account.password_hash)) {
    req.session.notice = 'Check your current password and make sure the new passwords match.';
  } else {
    await query('UPDATE users SET password_hash=? WHERE id=?', [await bcrypt.hash(req.body.password, 10), req.session.user.id]);
    req.session.notice = 'Password updated.';
  }
  res.redirect('/account');
});

module.exports = router;
