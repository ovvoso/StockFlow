const { getDb, save, queryAll, queryOne, run, lastId } = require('./db');

function getAllStores() {
  return queryAll(`
    SELECT s.*,
      (SELECT COUNT(*) FROM sales WHERE store_id = s.id) as sales_count,
      (SELECT COALESCE(SUM(total), 0) FROM sales WHERE store_id = s.id) as total_revenue,
      (SELECT COUNT(*) FROM purchases WHERE store_id = s.id) as purchases_count
    FROM stores s ORDER BY s.is_default DESC, s.name
  `);
}

function getDefaultStore() {
  return queryOne('SELECT * FROM stores WHERE is_default = 1') || queryOne('SELECT * FROM stores LIMIT 1');
}

function createStore({ name, address, phone }) {
  try {
    getDb().run('INSERT INTO stores (name, address, phone) VALUES (?,?,?)',
      [name, address || '', phone || '']);
    save();
    return { success: true, id: lastId() };
  } catch (e) { return { success: false, error: e.message }; }
}

function updateStore(id, data) {
  const allowed = ['name', 'address', 'phone', 'active'];
  const fields = [], values = [];
  for (const [k, v] of Object.entries(data)) {
    if (allowed.includes(k)) { fields.push(`${k} = ?`); values.push(v); }
  }
  if (!fields.length) return { success: false };
  values.push(id);
  run(`UPDATE stores SET ${fields.join(', ')} WHERE id = ?`, values);
  return { success: true };
}

function deleteStore(id) {
  const store = queryOne('SELECT is_default FROM stores WHERE id = ?', [id]);
  if (store && store.is_default)
    return { success: false, error: 'Impossible de supprimer la boutique par défaut' };
  const def = getDefaultStore();
  if (def) {
    run('UPDATE sales SET store_id = ? WHERE store_id = ?', [def.id, id]);
    run('UPDATE purchases SET store_id = ? WHERE store_id = ?', [def.id, id]);
    run('UPDATE returns SET store_id = ? WHERE store_id = ?', [def.id, id]);
  }
  run('DELETE FROM stores WHERE id = ?', [id]);
  return { success: true };
}

function setDefaultStore(id) {
  run('UPDATE stores SET is_default = 0');
  run('UPDATE stores SET is_default = 1 WHERE id = ?', [id]);
  return { success: true };
}

module.exports = { getAllStores, getDefaultStore, createStore, updateStore, deleteStore, setDefaultStore };
