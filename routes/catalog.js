const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const { query } = require('../config/db');
const { requireLogin, validId } = require('../config/middleware');

async function displayCatalog(req, res, slug) {
  const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
  const categories = await query('SELECT name, slug FROM categories ORDER BY id');
  const category = categories.find(entry => entry.slug === slug);
  if (slug && !category) return res.status(404).render('error', { title: 'Category not found', message: 'Choose a category from the shop.' });
  const filters = ['p.active = TRUE'];
  const values = [];
  if (category) {
    filters.push('c.slug = ?');
    values.push(slug);
  }
  if (search) {
    filters.push('INSTR(LOWER(CONCAT(p.name, CHAR(32), p.description)), LOWER(?)) > 0');
    values.push(search);
  }
  const products = await query(
    'SELECT p.*, c.name AS category FROM products p JOIN categories c ON c.id = p.category_id WHERE '
      + filters.join(' AND ') + ' ORDER BY p.id', values
  );
  const home = !category && req.path === '/' && !search;
  const title = home ? 'Phone accessories' : (category?.name || 'Search results');
  res.render('catalog', { title, products, categories, category, search, home });
}
router.get('/', (req, res) => displayCatalog(req, res));
router.get('/search', (req, res) => displayCatalog(req, res));
router.get('/category/:slug', (req, res) => displayCatalog(req, res, req.params.slug));

router.get('/product/:id', async (req, res) => {
  const [product] = validId(req.params.id) ? await query(
    'SELECT p.*, c.name AS category, c.slug FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = ? AND p.active = TRUE',
    [req.params.id]
  ) : [];
  if (!product) return res.status(404).render('error', { title: 'Product not found', message: 'Browse the shop for other products.' });
  const [related, reviews] = await Promise.all([
    query('SELECT * FROM products WHERE category_id = ? AND id <> ? AND active = TRUE ORDER BY id LIMIT 4', [product.category_id, product.id]),
    query('SELECT r.rating, r.comment, u.name FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.product_id = ? ORDER BY r.id DESC', [product.id])
  ]);
  res.render('product', { title: product.name, product, related, reviews });
});

router.post('/product/:id/review', requireLogin,
  body('rating').isInt({ min: 1, max: 5 }).toInt(),
  body('comment').isString().bail().trim().isLength({ min: 3, max: 500 }),
  async (req, res) => {
    const id = req.params.id;
    if (!validId(id) || !validationResult(req).isEmpty()) {
      req.session.notice = 'Enter a rating and a review between 3 and 500 characters.';
      return res.redirect(validId(id) ? '/product/' + id : '/');
    }
    const [product] = await query('SELECT id FROM products WHERE id = ? AND active = TRUE', [id]);
    if (!product) return res.redirect('/');
    await query(
      'INSERT INTO reviews (user_id,product_id,rating,comment) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE rating = ?, comment = ?',
      [req.session.user.id, id, req.body.rating, req.body.comment, req.body.rating, req.body.comment]
    );
    req.session.notice = 'Your review was saved.';
    res.redirect('/product/' + id + '#reviews');
  }
);

module.exports = router;
