const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const { query } = require('../config/db');
const { requireLogin, requireAdmin, validId } = require('../config/middleware');

const artwork = ['sage', 'clear', 'midnight', 'nano', 'cable', 'earbuds'];
const statuses = ['Placed', 'Processing', 'Completed'];
router.use(requireLogin, requireAdmin);

router.get('/', async (req, res) => {
  const [products, users, orders, coupons] = await Promise.all([
    query('SELECT p.*, c.name AS category FROM products p JOIN categories c ON p.category_id=c.id ORDER BY p.id'),
    query('SELECT id,name,email,role FROM users ORDER BY id'),
    query('SELECT o.id,o.total,o.status,u.name FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.id DESC'),
    query('SELECT * FROM coupons ORDER BY code')
  ]);
  res.render('admin', { title: 'Store admin', products, users, orders, coupons, statuses });
});

async function renderProduct(res, product, error = '') {
  const categories = await query('SELECT id,name FROM categories ORDER BY id');
  res.render('admin-product', { title: product.id ? 'Edit product' : 'New product', product, error, categories, artwork });
}

router.get('/products/new', (req, res) => renderProduct(res, {}));
router.get('/products/:id', async (req, res) => {
  const [product] = validId(req.params.id) ? await query('SELECT * FROM products WHERE id=?', [req.params.id]) : [];
  if (!product) return res.status(404).render('error', { title: 'Product not found', message: 'Return to the admin dashboard.' });
  await renderProduct(res, product);
});

router.post('/products/:id',
  body('name').isString().bail().trim().isLength({ min: 2, max: 120 }),
  body('description').isString().bail().trim().isLength({ min: 8, max: 1500 }),
  body('category_id').isInt({ min: 1, max: 4294967295 }).toInt(),
  body('price').isDecimal({ decimal_digits: '1,2', force_decimal: false }).bail().custom(value => Number(value) > 0 && Number(value) <= 99999),
  body('stock').isInt({ min: 0, max: 65535 }).toInt(),
  body('artwork').isIn(artwork),
  async (req, res) => {
    const { name, description, category_id, price, stock } = req.body;
    const image = req.body.artwork;
    const id = req.params.id === 'new' ? null : req.params.id;
    if (id && !validId(id)) return res.redirect('/admin');
    const [category] = validationResult(req).isEmpty() ? await query('SELECT id FROM categories WHERE id=?', [category_id]) : [];
    if (!category) return renderProduct(res.status(400), { ...req.body, id, image: image + '.webp' }, 'Check every product field.');
    const values = [category_id, name, description, price, stock, image + '.webp', image + '-alt.webp'];
    if (id) {
      await query('UPDATE products SET category_id=?,name=?,description=?,price=?,stock=?,image=?,alternate_image=?,active=TRUE WHERE id=?', [...values, id]);
    } else {
      await query('INSERT INTO products (category_id,name,description,price,stock,image,alternate_image) VALUES (?,?,?,?,?,?,?)', values);
    }
    req.session.notice = 'Product saved.';
    res.redirect('/admin');
  }
);
router.post('/products/:id/remove', async (req, res) => {
  if (validId(req.params.id)) await query('UPDATE products SET active=FALSE WHERE id=?', [req.params.id]);
  req.session.notice = 'Product removed from the catalog.';
  res.redirect('/admin');
});
router.post('/orders/:id', async (req, res) => {
  if (validId(req.params.id) && statuses.includes(req.body.status)) {
    await query('UPDATE orders SET status=? WHERE id=?', [req.body.status, req.params.id]);
    req.session.notice = 'Order status updated.';
  }
  res.redirect('/admin');
});
router.post('/coupons', async (req, res) => {
  const code = typeof req.body.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  const percent = req.body.percent;
  if (/^[A-Z0-9]{3,20}$/.test(code) && typeof percent === 'string' && /^\d{1,3}$/.test(percent) && +percent >= 1 && +percent <= 100) {
    const active = req.body.active === 'on';
    await query('INSERT INTO coupons (code,percent_off,active) VALUES (?,?,?) ON DUPLICATE KEY UPDATE percent_off=?,active=?',
      [code, +percent, active, +percent, active]);
    req.session.notice = 'Discount code saved.';
  } else {
    req.session.notice = 'Use a 3 to 20 character code and a percentage from 1 to 100.';
  }
  res.redirect('/admin#discounts');
});

module.exports = router;
