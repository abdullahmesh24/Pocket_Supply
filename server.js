require('dotenv').config({ quiet: true });
const path = require('node:path');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const { pool, query } = require('./config/db');
const { csrf } = require('./config/middleware');

if ((process.env.SESSION_SECRET || '').length < 32) {
  throw new Error('Set SESSION_SECRET to at least 32 characters in .env.');
}

const app = express();
app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: false, limit: '16kb' }));
app.use(session({
  name: 'pocket.sid',
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    maxAge: 1000 * 60 * 60 * 2
  }
}));

app.use((req, res, next) => {
  const cart = req.session.cart || {};
  res.locals.user = req.session.user || null;
  res.locals.cartCount = Object.values(cart).reduce((sum, count) => sum + count, 0);
  res.locals.notice = req.session.notice;
  if (req.session.notice) delete req.session.notice;
  res.locals.money = amount => 'SAR ' + Number(amount).toFixed(2);
  next();
});
app.use(csrf);
app.use(require('./routes/catalog'));
app.use(require('./routes/account'));
app.use(require('./routes/orders'));
app.use('/admin', require('./routes/admin'));

app.use((req, res) => {
  res.status(404).render('error', { title: 'Page not found', message: 'The page you requested could not be found.' });
});
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.status === 413) {
    return res.status(413).render('error', { title: 'Form too large', message: 'Shorten the form and try again.' });
  }
  console.error(error);
  res.status(500).render('error', { title: 'Something went wrong', message: 'Please try again in a moment.' });
});

async function start() {
  await query('SELECT 1');
  const port = Number(process.env.PORT || 3000);
  const server = app.listen(port, () => console.log('Pocket Supply is running on http://localhost:' + port));
  process.once('SIGTERM', () => server.close(() => pool.end()));
}

start().catch(error => {
  console.error('Unable to start Pocket Supply:', error.message);
  process.exitCode = 1;
  pool.end();
});
