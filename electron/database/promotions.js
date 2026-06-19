const { getDb, save, queryAll, queryOne, run, lastId } = require('./db');

function getAllPromotions() {
  return queryAll(`
    SELECT pr.*, p.name as product_name, c.name as category_name, c.color as category_color
    FROM promotions pr
    LEFT JOIN products p ON pr.product_id = p.id
    LEFT JOIN categories c ON pr.category_id = c.id
    ORDER BY pr.active DESC, pr.created_at DESC
  `);
}

function getActivePromotions() {
  const now = new Date().toISOString().slice(0, 10);
  return queryAll(`
    SELECT pr.*, p.name as product_name, c.name as category_name
    FROM promotions pr
    LEFT JOIN products p ON pr.product_id = p.id
    LEFT JOIN categories c ON pr.category_id = c.id
    WHERE pr.active = 1
      AND (pr.start_date IS NULL OR pr.start_date <= ?)
      AND (pr.end_date IS NULL OR pr.end_date >= ?)
    ORDER BY pr.value DESC
  `, [now, now]);
}

function getPromotionForProduct(productId) {
  const product = queryOne('SELECT * FROM products WHERE id = ?', [productId]);
  if (!product) return null;

  const now = new Date().toISOString().slice(0, 10);
  const promos = queryAll(`
    SELECT * FROM promotions
    WHERE active = 1
      AND (start_date IS NULL OR start_date <= ?)
      AND (end_date IS NULL OR end_date >= ?)
      AND (
        (scope = 'product' AND product_id = ?) OR
        (scope = 'category' AND category_id = ?) OR
        scope = 'all'
      )
    ORDER BY
      CASE scope WHEN 'product' THEN 1 WHEN 'category' THEN 2 ELSE 3 END,
      value DESC
    LIMIT 1
  `, [now, now, productId, product.category_id || -1]);

  if (promos.length === 0) return null;

  const promo = promos[0];
  let discountedPrice = product.price;
  if (promo.type === 'percent') {
    discountedPrice = Math.round(product.price * (1 - promo.value / 100));
  } else if (promo.type === 'fixed') {
    discountedPrice = Math.max(0, product.price - promo.value);
  }

  return {
    ...promo,
    original_price: product.price,
    discounted_price: discountedPrice,
    savings: product.price - discountedPrice,
  };
}

function createPromotion({ name, type, value, scope, product_id, category_id, start_date, end_date }) {
  try {
    getDb().run(
      `INSERT INTO promotions (name, type, value, scope, product_id, category_id, start_date, end_date) VALUES (?,?,?,?,?,?,?,?)`,
      [name, type || 'percent', value || 0, scope || 'all',
       product_id || null, category_id || null, start_date || null, end_date || null]
    );
    save();
    return { success: true, id: lastId() };
  } catch (e) { return { success: false, error: e.message }; }
}

function updatePromotion(id, data) {
  const allowed = ['name', 'type', 'value', 'scope', 'product_id', 'category_id', 'start_date', 'end_date', 'active'];
  const fields = [], values = [];
  for (const [k, v] of Object.entries(data)) {
    if (allowed.includes(k)) { fields.push(`${k} = ?`); values.push(v); }
  }
  if (!fields.length) return { success: false };
  values.push(id);
  run(`UPDATE promotions SET ${fields.join(', ')} WHERE id = ?`, values);
  return { success: true };
}

function deletePromotion(id) {
  run('DELETE FROM promotions WHERE id = ?', [id]);
  return { success: true };
}

function togglePromotion(id) {
  const p = queryOne('SELECT active FROM promotions WHERE id = ?', [id]);
  if (!p) return { success: false };
  const newActive = p.active ? 0 : 1;
  run('UPDATE promotions SET active = ? WHERE id = ?', [newActive, id]);
  return { success: true, active: newActive };
}

module.exports = {
  getAllPromotions, getActivePromotions, getPromotionForProduct,
  createPromotion, updatePromotion, deletePromotion, togglePromotion,
};
