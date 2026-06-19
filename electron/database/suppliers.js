const { getDb, save, queryAll, queryOne, run, lastId } = require('./db');

function getAllSuppliers() {
  return queryAll(`
    SELECT s.*,
      (SELECT COUNT(*) FROM purchases p WHERE p.supplier_id = s.id) as purchase_count,
      (SELECT COALESCE(SUM(p.total), 0) FROM purchases p WHERE p.supplier_id = s.id) as total_spent
    FROM suppliers s ORDER BY s.name
  `);
}

function getSupplierById(id) {
  return queryOne('SELECT * FROM suppliers WHERE id = ?', [id]);
}

function createSupplier({ name, phone, email, address, notes }) {
  try {
    getDb().run('INSERT INTO suppliers (name, phone, email, address, notes) VALUES (?,?,?,?,?)',
      [name, phone || '', email || '', address || '', notes || '']);
    save();
    return { success: true, id: lastId() };
  } catch (e) { return { success: false, error: e.message }; }
}

function updateSupplier(id, data) {
  const allowed = ['name', 'phone', 'email', 'address', 'notes'];
  const fields = [], values = [];
  for (const [k, v] of Object.entries(data)) {
    if (allowed.includes(k)) { fields.push(`${k} = ?`); values.push(v || ''); }
  }
  if (!fields.length) return { success: false };
  values.push(id);
  run(`UPDATE suppliers SET ${fields.join(', ')} WHERE id = ?`, values);
  return { success: true };
}

function deleteSupplier(id) {
  run('DELETE FROM suppliers WHERE id = ?', [id]);
  return { success: true };
}

module.exports = { getAllSuppliers, getSupplierById, createSupplier, updateSupplier, deleteSupplier };
