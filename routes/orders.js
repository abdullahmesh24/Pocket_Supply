const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const { pool, query } = require('../config/db');
const { newToken, requireLogin, validId } = require('../config/middleware');

const cents = value => Math.round(Number(value) * 100);
const dollars = value => (value / 100).toFixed(2);

async function cartSummary(cart, code, connection) {
  const ids = Object.keys(cart).sort((a, b) => Number(a) - Number(b));
  const [coupon] = code ? await query('SELECT code, percent_off FROM coupons WHERE code = ? AND active = TRUE', [code], connection) : [];
  const products = ids.length ? await query(
    'SELECT id,name,price,stock,image,active FROM products WHERE id IN (' + ids.map(() => '?').join(',') + ') ORDER BY id'
    + (connection ? ' FOR UPDATE' : ''), ids, connection
  ) : [];
  const items = ids.map(id => {
    const product = products.find(entry => String(entry.id) === id);
    const quantity = cart[id];
    const available = Boolean(product?.active && product.stock >= quantity);
    return { ...(product || { name: 'Unavailable product', price: 0 }), id, quantity, available,
      lineTotal: dollars(cents(product?.price || 0) * quantity) };
  });
  const subtotal = items.reduce((total, item) => total + cents(item.lineTotal), 0);
  const discount = coupon ? Math.round(subtotal * coupon.percent_off / 100) : 0;
  return { items, coupon, subtotal: dollars(subtotal), discount: dollars(discount), total: dollars(subtotal - discount),
    ready: items.length > 0 && items.every(item => item.available) };
}

router.get('/cart', requireLogin, async (req, res) => {
  res.render('cart', { title: 'Shopping bag', summary: await cartSummary(req.session.cart || {}, req.session.coupon) });
});
router.post('/cart/add', requireLogin, async (req, res) => {
  const id = req.body.productId;
  if (typeof id !== 'string' || !validId(id)) return res.redirect('/');
  const [product] = await query('SELECT stock FROM products WHERE id=? AND active=TRUE', [id]);
  const cart = req.session.cart ||= {};
  const quantity = (cart[id] || 0) + 1;
  if (!product || quantity > product.stock || quantity > 99 || (!cart[id] && Object.keys(cart).length >= 30)) {
    req.session.notice = 'This item could not be added. Check the available stock and your bag.';
  } else {
    cart[id] = quantity;
    req.session.notice = 'Added to your bag.';
  }
  res.redirect('/product/' + id);
});
router.post('/cart/update', requireLogin, async (req, res) => {
  const { id, quantity, action } = req.body;
  const cart = req.session.cart || {};
  if (typeof id !== 'string' || !validId(id) || !cart[id]) return res.redirect('/cart');
  if (action === 'remove') {
    delete cart[id];
  } else {
    const [product] = await query('SELECT stock FROM products WHERE id=? AND active=TRUE', [id]);
    if (product && typeof quantity === 'string' && /^\d{1,2}$/.test(quantity)
        && Number(quantity) >= 1 && Number(quantity) <= product.stock) {
      cart[id] = Number(quantity);
    } else {
      req.session.notice = 'Choose a quantity within the available stock.';
    }
  }
  res.redirect(req.body.returnTo === 'checkout' ? '/checkout' : '/cart');
});
router.get('/checkout', requireLogin, async (req, res) => {
  const summary = await cartSummary(req.session.cart || {}, req.session.coupon);
  if (!summary.items.length) return res.redirect('/cart');
  const [profile] = await query('SELECT address FROM users WHERE id=?', [req.session.user.id]);
  const token = req.session.checkoutToken ||= newToken();
  res.render('checkout', { title: 'Checkout', summary, profile, token });
});
router.post('/checkout/coupon', requireLogin, async (req, res) => {
  const code = typeof req.body.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  if (!code) {
    delete req.session.coupon;
    req.session.notice = 'Discount code cleared.';
  } else {
    const [coupon] = code.length <= 20 ? await query('SELECT code FROM coupons WHERE code=? AND active=TRUE', [code]) : [];
    if (coupon) req.session.coupon = coupon.code;
    req.session.notice = coupon ? 'Discount applied.' : 'That discount code is unavailable.';
  }
  res.redirect('/checkout');
});
router.post('/checkout', requireLogin,
  body('address').isString().bail().trim().isLength({ min: 5, max: 255 }),
  body('payment').equals('cod'),
  async (req, res) => {
    const userId = req.session.user.id;
    const token = req.body.checkoutToken;
    if (typeof token !== 'string' || !/^[a-f0-9]{48}$/.test(token)) return res.redirect('/checkout');
    const [existing] = await query('SELECT id FROM orders WHERE checkout_token=? AND user_id=?', [token, userId]);
    if (existing) return res.redirect('/order-success/' + existing.id);
    if (req.session.checkoutToken !== token || !validationResult(req).isEmpty()) {
      req.session.notice = 'Check the shipping address and payment method.';
      return res.redirect('/checkout');
    }
    const connection = await pool.getConnection();
    let orderId;
    try {
      await connection.beginTransaction();
      await query('SELECT id FROM users WHERE id=? FOR UPDATE', [userId], connection);
      const [placed] = await query('SELECT id FROM orders WHERE checkout_token=? AND user_id=?', [token, userId], connection);
      if (placed) {
        orderId = placed.id;
      } else {
        const summary = await cartSummary(req.session.cart || {}, req.session.coupon, connection);
        if (!summary.ready || (req.session.coupon && !summary.coupon)) {
          await connection.rollback();
          if (req.session.coupon && !summary.coupon) delete req.session.coupon;
          req.session.notice = 'Availability or your discount changed. Review your bag before ordering.';
          return res.redirect('/cart');
        }
        const order = await query(
          'INSERT INTO orders (user_id,coupon_code,subtotal,discount,total,address,payment_method,checkout_token) VALUES (?,?,?,?,?,?,?,?)',
          [userId, summary.coupon?.code || null, summary.subtotal, summary.discount, summary.total, req.body.address, 'cod', token], connection
        );
        orderId = order.insertId;
        for (const item of summary.items) {
          await query('INSERT INTO order_items (order_id,product_id,product_name,unit_price,quantity) VALUES (?,?,?,?,?)',
            [orderId, item.id, item.name, item.price, item.quantity], connection);
          await query('UPDATE products SET stock=stock-? WHERE id=?', [item.quantity, item.id], connection);
        }
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    delete req.session.cart;
    delete req.session.coupon;
    delete req.session.checkoutToken;
    res.redirect('/order-success/' + orderId);
  }
);
router.get('/orders', requireLogin, async (req, res) => {
  const orders = await query('SELECT id,total,status,created_at FROM orders WHERE user_id=? ORDER BY id DESC', [req.session.user.id]);
  res.render('orders', { title: 'My orders', orders });
});
async function showOrder(req, res, success) {
  const [order] = validId(req.params.id) ? await query(
    'SELECT * FROM orders WHERE id=? AND user_id=?', [req.params.id, req.session.user.id]
  ) : [];
  if (!order) return res.status(404).render('error', { title: 'Order not found', message: 'Check your order history.' });
  const items = await query('SELECT * FROM order_items WHERE order_id=? ORDER BY product_id', [order.id]);
  res.render('order', { title: success ? 'Order placed' : 'Order #' + order.id, order, items, success });
}
router.get('/orders/:id', requireLogin, (req, res) => showOrder(req, res, false));
router.get('/order-success/:id', requireLogin, (req, res) => showOrder(req, res, true));

module.exports = router;
