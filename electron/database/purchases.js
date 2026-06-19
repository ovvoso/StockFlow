const { getDb, save, queryAll, queryOne, run, lastId } = require('./db');

function getPurchases({ period, date, month, store_id } = {}) {
  const where = [], params = [];
  if (period === 'day' && date) { where.push("date(p.date) = ?"); params.push(date); }
  else if (period === 'month' && month) { where.push("strftime('%Y-%m', p.date) = ?"); params.push(month); }
  if (store_id) { where.push("p.store_id = ?"); params.push(store_id); }
  const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  return queryAll(`
    SELECT p.*, s.name as supplier_name, u.username as created_by_name, st.name as store_name
    FROM purchases p
    LEFT JOIN suppliers s ON p.supplier_id = s.id
    LEFT JOIN users u ON p.created_by = u.id
    LEFT JOIN stores st ON p.store_id = st.id
    ${whereClause} ORDER BY p.date DESC
  `, params);
}

function getPurchaseItems(purchaseId) {
  return queryAll(`
    SELECT pi.*, pr.name as product_name
    FROM purchase_items pi JOIN products pr ON pi.product_id = pr.id
    WHERE pi.purchase_id = ?
  `, [purchaseId]);
}

function createPurchase({ supplier_id, items, notes, created_by, store_id }) {
  const db = getDb();
  for (const item of items) {
    const p = queryOne('SELECT id, name FROM products WHERE id = ?', [item.product_id]);
    if (!p) return { success: false, error: 'Produit introuvable' };
    if (!item.quantity || item.quantity <= 0)
      return { success: false, error: 'Quantité invalide pour ' + p.name };
  }
  const total = items.reduce((s, it) => s + (it.unit_cost || 0) * it.quantity, 0);
  db.run('INSERT INTO purchases (supplier_id, total, notes, created_by, store_id) VALUES (?,?,?,?,?)',
    [supplier_id || null, total, notes || '', created_by || null, store_id || null]);
  const purchaseId = lastId();
  for (const item of items) {
    db.run('INSERT INTO purchase_items (purchase_id, product_id, quantity, unit_cost) VALUES (?,?,?,?)',
      [purchaseId, item.product_id, item.quantity, item.unit_cost || 0]);
    db.run("UPDATE products SET quantity = quantity + ?, updated_at = datetime('now') WHERE id = ?",
      [item.quantity, item.product_id]);
    if (item.unit_cost > 0) {
      db.run('UPDATE products SET cost_price = ? WHERE id = ?', [item.unit_cost, item.product_id]);
    }
  }
  save();
  return { success: true, id: purchaseId, total };
}

function deletePurchase(id) {
  const items = queryAll('SELECT * FROM purchase_items WHERE purchase_id = ?', [id]);
  const db = getDb();
  for (const item of items) {
    db.run('UPDATE products SET quantity = MAX(0, quantity - ?) WHERE id = ?', [item.quantity, item.product_id]);
  }
  run('DELETE FROM purchase_items WHERE purchase_id = ?', [id]);
  run('DELETE FROM purchases WHERE id = ?', [id]);
  return { success: true };
}

function getPurchasesPaginated({ period, date, month, store_id, limit = 20, offset = 0 } = {}) {
  const where = [], params = [];
  if (period === 'day' && date) { where.push("date(p.date) = ?"); params.push(date); }
  else if (period === 'month' && month) { where.push("strftime('%Y-%m', p.date) = ?"); params.push(month); }
  if (store_id) { where.push("p.store_id = ?"); params.push(store_id); }
  const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const countRow = queryOne(
    `SELECT COUNT(*) as total, COALESCE(SUM(p.total),0) as totalAmount FROM purchases p ${whereClause}`,
    params
  );
  const rows = queryAll(`
    SELECT p.*, s.name as supplier_name, u.username as created_by_name, st.name as store_name
    FROM purchases p
    LEFT JOIN suppliers s ON p.supplier_id = s.id
    LEFT JOIN users u ON p.created_by = u.id
    LEFT JOIN stores st ON p.store_id = st.id
    ${whereClause} ORDER BY p.date DESC LIMIT ? OFFSET ?
  `, [...params, limit, offset]);
  return { rows, total: countRow?.total || 0, totalAmount: countRow?.totalAmount || 0 };
}

function getPurchasesForExport({ period, date, month, store_id } = {}) {
  return getPurchases({ period, date, month, store_id }).map(p => ({ ...p, items: getPurchaseItems(p.id) }));
}

module.exports = { getPurchases, getPurchasesPaginated, getPurchaseItems, createPurchase, deletePurchase, getPurchasesForExport };
