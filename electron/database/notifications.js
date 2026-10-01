const { getDb, save, queryAll, queryOne, run } = require('./db');

function checkLowStock() {
  const lowProducts = queryAll(`
    SELECT id, name, quantity, alert_threshold
    FROM products
    WHERE quantity <= alert_threshold AND quantity >= 0
    ORDER BY quantity ASC
  `);

  const newNotifs = [];
  for (const p of lowProducts) {
    const existing = queryOne(
      "SELECT id FROM notifications WHERE product_id = ? AND type = 'low_stock' AND read = 0",
      [p.id]
    );
    if (!existing) {
      const isOut = p.quantity === 0;
      const type = isOut ? 'out_of_stock' : 'low_stock';
      const title = isOut ? 'Rupture de stock' : 'Stock faible';
      const message = isOut
        ? `"${p.name}" est en rupture de stock`
        : `"${p.name}" — ${p.quantity} restant(s) (seuil: ${p.alert_threshold})`;
      getDb().run('INSERT INTO notifications (type, title, message, product_id) VALUES (?,?,?,?)',
        [type, title, message, p.id]);
      newNotifs.push({ type, title, message, product_name: p.name, quantity: p.quantity });
    }
  }
  // Stock incohérent : vendu au-delà du stock affiché (vol, erreur de saisie,
  // réception non enregistrée). Le gérant doit corriger l'inventaire.
  const negative = queryAll('SELECT id, name, quantity FROM products WHERE quantity < 0');
  for (const p of negative) {
    const existing = queryOne("SELECT id FROM notifications WHERE product_id = ? AND type = 'stock_mismatch' AND read = 0", [p.id]);
    if (existing) continue;
    const message = `"${p.name}" vendu au-delà du stock affiché (stock : ${p.quantity}). Vérifiez l'inventaire.`;
    getDb().run('INSERT INTO notifications (type, title, message, product_id) VALUES (?,?,?,?)',
      ['stock_mismatch', 'Stock incohérent', message, p.id]);
    newNotifs.push({ type: 'stock_mismatch', title: 'Stock incohérent', message, product_name: p.name, quantity: p.quantity });
  }
  if (newNotifs.length > 0) save();
  return newNotifs;
}

/** Notification sans produit, non dupliquée tant qu'elle n'est pas lue. */
function addNotificationOnce(type, title, message) {
  if (queryOne('SELECT id FROM notifications WHERE type = ? AND message = ? AND read = 0', [type, message])) return false;
  getDb().run('INSERT INTO notifications (type, title, message) VALUES (?,?,?)', [type, title, message]);
  save();
  return true;
}

function getNotifications({ unreadOnly, limit } = {}) {
  const where = unreadOnly ? 'WHERE n.read = 0' : '';
  const lim = limit || 50;
  const notifs = queryAll(`
    SELECT n.*, p.name as product_name, p.quantity as current_qty, p.alert_threshold
    FROM notifications n
    LEFT JOIN products p ON n.product_id = p.id
    ${where}
    ORDER BY n.created_at DESC
    LIMIT ?
  `, [lim]);
  const unreadCount = queryOne('SELECT COUNT(*) as c FROM notifications WHERE read = 0')?.c || 0;
  return { notifications: notifs, unreadCount };
}

function markNotificationRead(id) {
  run('UPDATE notifications SET read = 1 WHERE id = ?', [id]);
  return { success: true };
}

function markAllNotificationsRead() {
  run('UPDATE notifications SET read = 1 WHERE read = 0');
  return { success: true };
}

function dismissNotification(id) {
  run('DELETE FROM notifications WHERE id = ?', [id]);
  return { success: true };
}

function clearReadNotifications() {
  run('DELETE FROM notifications WHERE read = 1');
  return { success: true };
}

module.exports = {
  checkLowStock, addNotificationOnce, getNotifications, markNotificationRead, markAllNotificationsRead,
  dismissNotification, clearReadNotifications,
};
