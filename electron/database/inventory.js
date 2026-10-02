// Inventaire physique (CONTEXT.md) : on compte les produits en rayon, par scan ou
// saisie, puis la validation aligne le stock sur le compté et garde les écarts.
// Inventaire partiel : seuls les produits comptés sont modifiés.
const { getDb, save, queryAll, queryOne, run, lastId } = require('./db');

function getOpenInventory() {
  const inv = queryOne("SELECT * FROM inventories WHERE status = 'open' ORDER BY id DESC LIMIT 1");
  return inv ? getInventory(inv.id) : null;
}

function getInventory(id) {
  const inv = queryOne(`
    SELECT i.*, u.username AS created_by_name FROM inventories i
    LEFT JOIN users u ON u.id = i.created_by WHERE i.id = ?`, [id]);
  if (!inv) return null;
  // Ouvert : écart calculé sur le stock actuel ; validé : sur le stock relevé à la validation.
  const lines = queryAll(`
    SELECT l.product_id, l.counted, p.name, p.barcode,
           CASE WHEN ? = 'open' THEN p.quantity ELSE l.expected END AS expected
    FROM inventory_lines l JOIN products p ON p.id = l.product_id
    WHERE l.inventory_id = ? ORDER BY l.updated_at DESC`, [inv.status, id]);
  return { ...inv, lines: lines.map((l) => ({ ...l, difference: l.counted - l.expected })) };
}

function listInventories() {
  return queryAll(`
    SELECT i.id, i.status, i.started_at, i.finished_at, u.username AS created_by_name,
           COUNT(l.product_id) AS products,
           COALESCE(SUM(CASE WHEN l.counted <> l.expected THEN 1 ELSE 0 END), 0) AS gaps
    FROM inventories i
    LEFT JOIN users u ON u.id = i.created_by
    LEFT JOIN inventory_lines l ON l.inventory_id = i.id
    WHERE i.status = 'validated'
    GROUP BY i.id ORDER BY i.id DESC LIMIT 50`);
}

function startInventory(userId) {
  const open = getOpenInventory();
  if (open) return { success: true, inventory: open };
  getDb().run("INSERT INTO inventories (status, created_by) VALUES ('open', ?)", [userId || null]);
  save();
  return { success: true, inventory: getInventory(lastId()) };
}

function openOr(id) {
  const inv = queryOne('SELECT status FROM inventories WHERE id = ?', [id]);
  if (!inv) return 'Inventaire introuvable';
  if (inv.status !== 'open') return 'Cet inventaire est clos';
  return null;
}

/** Scan : +1 sur le produit (ajouté à l'inventaire s'il n'y est pas). */
function countProduct(inventoryId, productId, { add = 1, set } = {}) {
  const err = openOr(inventoryId);
  if (err) return { success: false, error: err };
  const qty = set !== undefined ? Math.max(0, Math.floor(Number(set) || 0)) : null;
  run(`INSERT INTO inventory_lines (inventory_id, product_id, counted, expected, updated_at)
       VALUES (?, ?, ?, 0, datetime('now'))
       ON CONFLICT(inventory_id, product_id) DO UPDATE SET
         counted = ${qty !== null ? 'excluded.counted' : 'counted + excluded.counted'}, updated_at = datetime('now')`,
  [inventoryId, productId, qty !== null ? qty : Math.floor(Number(add) || 1)]);
  return { success: true };
}

function removeInventoryLine(inventoryId, productId) {
  const err = openOr(inventoryId);
  if (err) return { success: false, error: err };
  run('DELETE FROM inventory_lines WHERE inventory_id = ? AND product_id = ?', [inventoryId, productId]);
  return { success: true };
}

/** Stock aligné sur le compté ; le stock théorique est conservé pour l'historique des écarts. */
function validateInventory(inventoryId) {
  const err = openOr(inventoryId);
  if (err) return { success: false, error: err };
  const lines = queryAll(`
    SELECT l.product_id, l.counted, p.quantity, p.name FROM inventory_lines l
    JOIN products p ON p.id = l.product_id WHERE l.inventory_id = ?`, [inventoryId]);
  if (!lines.length) return { success: false, error: 'Aucun produit compté' };
  const db = getDb();
  for (const l of lines) {
    db.run('UPDATE inventory_lines SET expected = ? WHERE inventory_id = ? AND product_id = ?', [l.quantity, inventoryId, l.product_id]);
    if (l.counted !== l.quantity) db.run("UPDATE products SET quantity = ?, updated_at = datetime('now') WHERE id = ?", [l.counted, l.product_id]);
  }
  db.run("UPDATE inventories SET status = 'validated', finished_at = datetime('now') WHERE id = ?", [inventoryId]);
  save();
  const gaps = lines.filter((l) => l.counted !== l.quantity);
  return { success: true, products: lines.length, gaps: gaps.length };
}

function cancelInventory(inventoryId) {
  const err = openOr(inventoryId);
  if (err) return { success: false, error: err };
  run('DELETE FROM inventory_lines WHERE inventory_id = ?', [inventoryId]);
  run("UPDATE inventories SET status = 'cancelled', finished_at = datetime('now') WHERE id = ?", [inventoryId]);
  return { success: true };
}

module.exports = {
  getOpenInventory, getInventory, listInventories, startInventory,
  countProduct, removeInventoryLine, validateInventory, cancelInventory,
};
