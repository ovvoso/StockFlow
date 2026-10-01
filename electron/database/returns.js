const { getDb, save, queryAll, queryOne, run, lastId } = require('./db');

function getReturns({ period, date, month, store_id } = {}) {
  const where = [], params = [];
  if (period === 'day' && date) { where.push("date(r.created_at) = ?"); params.push(date); }
  else if (period === 'month' && month) { where.push("strftime('%Y-%m', r.created_at) = ?"); params.push(month); }
  if (store_id) { where.push("r.store_id = ?"); params.push(store_id); }
  const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  return queryAll(`
    SELECT r.*, c.name as client_name, u.username as created_by_name, st.name as store_name,
      sa.register_code as sale_register_code, sa.ticket_seq as sale_ticket_seq
    FROM returns r
    LEFT JOIN sales sa ON r.sale_id = sa.id
    LEFT JOIN clients c ON r.client_id = c.id
    LEFT JOIN users u ON r.created_by = u.id
    LEFT JOIN stores st ON r.store_id = st.id
    ${whereClause} ORDER BY r.created_at DESC
  `, params);
}

function getReturnItems(returnId) {
  return queryAll(`
    SELECT ri.*, p.name as product_name
    FROM return_items ri JOIN products p ON ri.product_id = p.id
    WHERE ri.return_id = ?
  `, [returnId]);
}

function getReturnsBySale(saleId) {
  return queryAll('SELECT * FROM returns WHERE sale_id = ?', [saleId]);
}

function createReturn({ sale_id, items, reason, created_by, store_id }) {
  const db = getDb();
  const sale = queryOne('SELECT * FROM sales WHERE id = ?', [sale_id]);
  if (!sale) return { success: false, error: 'Vente introuvable' };

  const saleItems = queryAll('SELECT * FROM sale_items WHERE sale_id = ?', [sale_id]);
  const existingReturns = queryAll(`
    SELECT ri.product_id, SUM(ri.quantity) as returned_qty
    FROM return_items ri
    JOIN returns r ON ri.return_id = r.id
    WHERE r.sale_id = ?
    GROUP BY ri.product_id
  `, [sale_id]);

  for (const item of items) {
    const saleItem = saleItems.find(si => si.product_id === item.product_id);
    if (!saleItem) {
      const p = queryOne('SELECT name FROM products WHERE id = ?', [item.product_id]);
      return { success: false, error: `"${p?.name || item.product_id}" ne fait pas partie de cette vente` };
    }
    const alreadyReturned = existingReturns.find(er => er.product_id === item.product_id)?.returned_qty || 0;
    const maxReturnable = saleItem.quantity - alreadyReturned;
    if (item.quantity > maxReturnable) {
      const p = queryOne('SELECT name FROM products WHERE id = ?', [item.product_id]);
      return { success: false, error: `"${p?.name}": max retournable = ${maxReturnable} (${alreadyReturned} déjà retourné(s))` };
    }
    if (item.quantity <= 0) return { success: false, error: 'Quantité invalide' };
  }

  const total = items.reduce((s, it) => s + it.unit_price * it.quantity, 0);
  db.run('INSERT INTO returns (sale_id, client_id, reason, total, created_by, store_id) VALUES (?,?,?,?,?,?)',
    [sale_id, sale.client_id || null, reason || '', total, created_by || null, store_id || sale.store_id || null]);
  const returnId = lastId();

  for (const item of items) {
    db.run('INSERT INTO return_items (return_id, product_id, quantity, unit_price) VALUES (?,?,?,?)',
      [returnId, item.product_id, item.quantity, item.unit_price]);
    db.run("UPDATE products SET quantity = quantity + ?, updated_at = datetime('now') WHERE id = ?",
      [item.quantity, item.product_id]);
  }
  save();
  return { success: true, id: returnId, total };
}

function deleteReturn(id) {
  const items = queryAll('SELECT * FROM return_items WHERE return_id = ?', [id]);
  const db = getDb();
  for (const item of items) {
    db.run('UPDATE products SET quantity = MAX(0, quantity - ?) WHERE id = ?', [item.quantity, item.product_id]);
  }
  run('DELETE FROM return_items WHERE return_id = ?', [id]);
  run('DELETE FROM returns WHERE id = ?', [id]);
  return { success: true };
}

function getReturnsPaginated({ period, date, month, store_id, limit = 20, offset = 0 } = {}) {
  const where = [], params = [];
  if (period === 'day' && date) { where.push("date(r.created_at) = ?"); params.push(date); }
  else if (period === 'month' && month) { where.push("strftime('%Y-%m', r.created_at) = ?"); params.push(month); }
  if (store_id) { where.push("r.store_id = ?"); params.push(store_id); }
  const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const countRow = queryOne(
    `SELECT COUNT(*) as total, COALESCE(SUM(r.total),0) as totalAmount FROM returns r ${whereClause}`,
    params
  );
  const rows = queryAll(`
    SELECT r.*, c.name as client_name, u.username as created_by_name, st.name as store_name,
      sa.register_code as sale_register_code, sa.ticket_seq as sale_ticket_seq
    FROM returns r
    LEFT JOIN sales sa ON r.sale_id = sa.id
    LEFT JOIN clients c ON r.client_id = c.id
    LEFT JOIN users u ON r.created_by = u.id
    LEFT JOIN stores st ON r.store_id = st.id
    ${whereClause} ORDER BY r.created_at DESC LIMIT ? OFFSET ?
  `, [...params, limit, offset]);
  return { rows, total: countRow?.total || 0, totalAmount: countRow?.totalAmount || 0 };
}

function getClientCredit(clientId) {
  const t = queryOne('SELECT COALESCE(SUM(total), 0) as t FROM returns WHERE client_id = ?', [clientId])?.t || 0;
  return { clientId, credit: t };
}

module.exports = {
  getReturns, getReturnsPaginated, getReturnItems, getReturnsBySale, createReturn, deleteReturn, getClientCredit,
};
