const { randomBytes, timingSafeEqual } = require('node:crypto');

function newToken() {
  return randomBytes(24).toString('hex');
}

function csrf(req, res, next) {
  const token = req.session.csrfToken ||= newToken();
  res.locals.csrfToken = token;
  if (req.method !== 'POST') return next();
  const submitted = req.body?._csrf;
  if (typeof submitted !== 'string' || !/^[a-f0-9]{48}$/.test(submitted)
      || !timingSafeEqual(Buffer.from(token), Buffer.from(submitted))) {
    return res.status(403).render('error', { title: 'Form expired', message: 'Reload the page and try again.' });
  }
  next();
}

function requireLogin(req, res, next) {
  if (req.session.user) return next();
  req.session.notice = 'Please sign in to continue.';
  res.redirect('/login');
}

function requireAdmin(req, res, next) {
  if (req.session.user?.role === 'admin') return next();
  res.status(403).render('error', { title: 'Access denied', message: 'This page is for administrators.' });
}

function sessionAction(req, action) {
  return new Promise((resolve, reject) => {
    req.session[action](error => error ? reject(error) : resolve());
  });
}

function validId(value) {
  return /^\d{1,10}$/.test(value) && Number(value) > 0 && Number(value) <= 4294967295;
}

module.exports = { csrf, newToken, requireLogin, requireAdmin, sessionAction, validId };
