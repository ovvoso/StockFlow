const { getDb, save, queryAll, queryOne, run, lastId } = require('./db');
const { normalizeBarcode } = require('../../shared/barcode');

function getAllProducts() {
  return queryAll(`
    SELECT p.*, c.name as category_name, c.color as category_color
    FROM products p
    LEFT JOIN categories c ON p.category_id = c.id
    ORDER BY p.updated_at DESC
  `);
}

function getProductById(id) {
  return queryOne(`
    SELECT p.*, c.name as category_name, c.color as category_color
    FROM products p LEFT JOIN categories c ON p.category_id = c.id
    WHERE p.id = ?
  `, [id]);
}

function getProductByBarcode(barcode) {
  barcode = normalizeBarcode(barcode);
  if (!barcode) return null;
  return queryOne(`
    SELECT p.*, c.name as category_name, c.color as category_color
    FROM products p LEFT JOIN categories c ON p.category_id = c.id
    WHERE p.barcode = ?
  `, [barcode]);
}

function createProduct({ name, price, cost_price, quantity, alert_threshold, category_id, barcode, tax_mode }) {
  try {
    getDb().run(
      'INSERT INTO products (name, price, cost_price, quantity, alert_threshold, category_id, barcode, tax_mode) VALUES (?,?,?,?,?,?,?,?)',
      [name, price || 0, cost_price || 0, quantity || 0, alert_threshold ?? 5, category_id || null, normalizeBarcode(barcode), tax_mode || 'ttc']
    );
    save();
    return { success: true, id: lastId() };
  } catch (e) { return { success: false, error: e.message }; }
}

function updateProduct(id, data) {
  const allowed = ['name', 'price', 'cost_price', 'quantity', 'alert_threshold', 'category_id', 'barcode', 'tax_mode'];
  const fields = [], values = [];
  for (const [k, v] of Object.entries(data)) {
    if (allowed.includes(k)) { fields.push(`${k} = ?`); values.push(k === 'barcode' ? normalizeBarcode(v) : v); }
  }
  if (!fields.length) return { success: false };
  fields.push("updated_at = datetime('now')");
  values.push(id);
  run(`UPDATE products SET ${fields.join(', ')} WHERE id = ?`, values);
  return { success: true };
}

function deleteProduct(id) {
  run('DELETE FROM products WHERE id = ?', [id]);
  return { success: true };
}

function getProductsFiltered({ search, category_id } = {}) {
  const where = [], params = [];
  if (search) {
    where.push("(p.name LIKE ? OR p.barcode LIKE ?)");
    params.push(`%${search}%`, `%${search}%`);
  }
  if (category_id === 'none') {
    where.push("p.category_id IS NULL");
  } else if (category_id && category_id !== 'all') {
    where.push("p.category_id = ?");
    params.push(Number(category_id));
  }
  const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  return queryAll(`
    SELECT p.*, c.name as category_name, c.color as category_color
    FROM products p LEFT JOIN categories c ON p.category_id = c.id
    ${whereClause} ORDER BY p.updated_at DESC
  `, params);
}

function getProductsForExport() {
  return queryAll(`
    SELECT p.*, c.name as category_name
    FROM products p LEFT JOIN categories c ON p.category_id = c.id
    ORDER BY c.name, p.name
  `);
}

/**
 * Produits créés ou modifiés (stock compris) depuis `since`, et la liste des
 * produits existants pour retirer ceux qui ont été supprimés. since = -1 : tout.
 */
function getProductChanges(since = -1) {
  const seq = queryOne('SELECT n FROM change_counter WHERE id = 1')?.n ?? 0;
  const rows = queryAll(`
    SELECT p.*, c.name as category_name, c.color as category_color
    FROM products p LEFT JOIN categories c ON p.category_id = c.id
    WHERE p.change_seq > ?
    ORDER BY p.updated_at DESC
  `, [Number(since)]);
  const ids = queryAll('SELECT id FROM products').map((r) => r.id);
  return { seq, rows, ids };
}

/** Codes-barres saisis avec un scanner en AZERTY (« (àààà… ») : remis en chiffres. */
function normalizeStoredBarcodes() {
  for (const p of queryAll("SELECT id, barcode FROM products WHERE barcode IS NOT NULL AND barcode <> ''")) {
    const fixed = normalizeBarcode(p.barcode);
    if (fixed !== p.barcode) getDb().run('UPDATE products SET barcode = ? WHERE id = ?', [fixed, p.id]);
  }
}

module.exports = {
  getAllProducts, getProductsFiltered, getProductById, getProductByBarcode,
  createProduct, updateProduct, deleteProduct, getProductsForExport, normalizeStoredBarcodes, getProductChanges,
};
