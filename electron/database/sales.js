const { getDb, save, queryAll, queryOne, run, lastId } = require('./db');

function getSales({ period, date, month, store_id } = {}) {
  const where = [], params = [];
  if (period === 'day' && date) { where.push("date(s.date) = ?"); params.push(date); }
  else if (period === 'month' && month) { where.push("strftime('%Y-%m', s.date) = ?"); params.push(month); }
  if (store_id) { where.push("s.store_id = ?"); params.push(store_id); }
  const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  return queryAll(`
    SELECT s.*, c.name as client_name, u.username as created_by_name, st.name as store_name
    FROM sales s
    LEFT JOIN clients c ON s.client_id = c.id
    LEFT JOIN users u ON s.created_by = u.id
    LEFT JOIN stores st ON s.store_id = st.id
    ${whereClause}
    ORDER BY s.date DESC
  `, params);
}

function getSaleById(id) {
  return queryOne(`
    SELECT s.*, c.name as client_name, u.username as created_by_name, st.name as store_name
    FROM sales s
    LEFT JOIN clients c ON s.client_id = c.id
    LEFT JOIN users u ON s.created_by = u.id
    LEFT JOIN stores st ON s.store_id = st.id
    WHERE s.id = ?
  `, [id]);
}

function getSaleItems(saleId) {
  return queryAll(`
    SELECT si.*, p.name as product_name, p.tax_mode
    FROM sale_items si JOIN products p ON si.product_id = p.id
    WHERE si.sale_id = ?
  `, [saleId]);
}

/**
 * `offline` : vente faite hors ligne par une Caisse reliée, envoyée à son retour
 * ({ uid, ticketSeq, date }). Elle a déjà eu lieu : jamais refusée pour le stock,
 * gardée avec son numéro de ticket et son heure, et jamais enregistrée deux fois.
 */
function createSale({ client_id, items, created_by, discount_type, discount_value, store_id, payment_method, payment_ref, require_session }, { registerCode: fromRegister, offline, applyPromotions = false } = {}) {
  const db = getDb();
  if (offline?.uid) {
    const known = queryOne('SELECT id, register_code, ticket_seq, total FROM sales WHERE client_uid = ?', [offline.uid]);
    if (known) return { success: true, duplicate: true, id: known.id, total: known.total, register_code: known.register_code, ticket_seq: known.ticket_seq };
  }
  const { getSetting } = require('./settings');
  const tvaEnabled = getSetting('tva_enabled') === '1';
  const tvaRate = tvaEnabled ? Number(getSetting('tva_rate') || 0) : 0;

  // Vente au-delà du stock affiché (réglage, activé par défaut) : le client est en
  // caisse avec l'article en main, c'est le stock du logiciel qui est faux. La vente
  // passe et une alerte « stock incohérent » est créée (voir notifications.js).
  const sellBeyondStock = !!offline || getSetting('sell_beyond_stock') !== '0';
  const beyondStock = []; // produits vendus au-delà du stock affiché (Journal : à surveiller)
  for (const item of items) {
    const p = queryOne('SELECT * FROM products WHERE id = ?', [item.product_id]);
    if (!p) return { success: false, error: `Produit ID ${item.product_id} introuvable` };
    if (p.quantity < item.quantity && !sellBeyondStock)
      return { success: false, error: `Stock insuffisant pour "${p.name}" (dispo: ${p.quantity})` };
    if (p.quantity < item.quantity) beyondStock.push(p.name);
  }

  // Promotion du jour (licence qui l'inclut), puis passage HT → TTC : le prix
  // enregistré est celui affiché par la caisse.
  const { pickPromotion, discountedPrice } = require('../../shared/promotions');
  const promotions = applyPromotions ? require('./promotions').getActivePromotions() : [];
  let subtotal = 0;
  const enriched = items.map(item => {
    const p = queryOne('SELECT * FROM products WHERE id = ?', [item.product_id]);
    const base = discountedPrice(p.price, pickPromotion(p, promotions));
    const computed = (tvaEnabled && tvaRate > 0 && p.tax_mode === 'ht')
      ? Math.round(base * (1 + tvaRate / 100))
      : base;
    // Vente hors ligne : le prix est celui déjà encaissé par la caisse.
    const charged = Number(item.unit_price);
    const unit_price = offline && Number.isFinite(charged) && charged >= 0 ? charged : computed;
    subtotal += unit_price * item.quantity;
    return { ...item, unit_price };
  });

  let discountAmount = 0;
  const dType = discount_type || null;
  const dValue = Number(discount_value) || 0;
  if (dType === 'percent' && dValue > 0 && dValue <= 100) {
    discountAmount = Math.round(subtotal * dValue / 100);
  } else if (dType === 'fixed' && dValue > 0) {
    discountAmount = Math.min(dValue, subtotal);
  }
  const total = subtotal - discountAmount;

  // Numéro de ticket propre à la caisse (dans la transaction de la vente : pas de doublon).
  const { getRegister, nextTicketSeq } = require('./register');
  // Vente d'une Caisse reliée : son code (fourni par le Poste principal, jamais par l'interface).
  const registerCode = fromRegister || getRegister().code;

  // Mode Caisse : la vente appartient à la session de caisse ouverte du caissier.
  const { getOpenSession, PAYMENT_METHODS } = require('./cashSessions');
  const method = PAYMENT_METHODS.includes(payment_method) ? payment_method : 'cash';
  const session = created_by ? getOpenSession(registerCode, created_by) : null;
  if (require_session && !session && !offline) {
    return { success: false, code: 'SESSION_REQUIRED', error: 'Ouvrez la caisse (fond de caisse) avant de vendre.' };
  }
  // Hors ligne : le numéro imprimé sur le ticket est gardé s'il est libre.
  const wanted = Number(offline?.ticketSeq);
  const free = Number.isInteger(wanted) && wanted > 0
    && !queryOne('SELECT 1 AS x FROM sales WHERE register_code = ? AND ticket_seq = ?', [registerCode, wanted]);
  const ticketSeq = free ? wanted : nextTicketSeq(registerCode);
  const date = offline?.date && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(offline.date) ? offline.date : null;

  db.run(
    "INSERT INTO sales (client_id, subtotal, discount_type, discount_value, discount_amount, total, created_by, store_id, register_code, ticket_seq, payment_method, payment_ref, cash_session_id, client_uid, date) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,COALESCE(?, datetime('now')))",
    [client_id || null, subtotal, dType, dValue, discountAmount, total, created_by || null, store_id || null, registerCode, ticketSeq,
      method, method === 'mobile' ? String(payment_ref || '').trim().slice(0, 40) || null : null, session?.id || null,
      offline?.uid || null, date]
  );
  const saleId = lastId();

  for (const item of enriched) {
    db.run('INSERT INTO sale_items (sale_id, product_id, quantity, unit_price) VALUES (?,?,?,?)',
      [saleId, item.product_id, item.quantity, item.unit_price]);
    db.run("UPDATE products SET quantity = quantity - ?, updated_at = datetime('now') WHERE id = ?",
      [item.quantity, item.product_id]);
  }
  save();
  return { success: true, id: saleId, total, subtotal, discountAmount, register_code: registerCode, ticket_seq: ticketSeq, beyondStock };
}

function deleteSale(id) {
  const items = queryAll('SELECT * FROM sale_items WHERE sale_id = ?', [id]);
  const db = getDb();
  for (const item of items) {
    db.run('UPDATE products SET quantity = quantity + ? WHERE id = ?', [item.quantity, item.product_id]);
  }
  run('DELETE FROM sale_items WHERE sale_id = ?', [id]);
  run('DELETE FROM sales WHERE id = ?', [id]);
  return { success: true };
}

function getSalesPaginated({ period, date, month, store_id, limit = 20, offset = 0 } = {}) {
  const where = [], params = [];
  if (period === 'day' && date) { where.push("date(s.date) = ?"); params.push(date); }
  else if (period === 'month' && month) { where.push("strftime('%Y-%m', s.date) = ?"); params.push(month); }
  if (store_id) { where.push("s.store_id = ?"); params.push(store_id); }
  const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const countRow = queryOne(
    `SELECT COUNT(*) as total, COALESCE(SUM(s.total),0) as totalAmount, COALESCE(SUM(s.discount_amount),0) as totalDiscounts FROM sales s ${whereClause}`,
    params
  );
  const rows = queryAll(`
    SELECT s.*, c.name as client_name, u.username as created_by_name, st.name as store_name
    FROM sales s
    LEFT JOIN clients c ON s.client_id = c.id
    LEFT JOIN users u ON s.created_by = u.id
    LEFT JOIN stores st ON s.store_id = st.id
    ${whereClause} ORDER BY s.date DESC LIMIT ? OFFSET ?
  `, [...params, limit, offset]);
  return { rows, total: countRow?.total || 0, totalAmount: countRow?.totalAmount || 0, totalDiscounts: countRow?.totalDiscounts || 0 };
}

function getSalesForExport({ period, date, month, store_id } = {}) {
  return getSales({ period, date, month, store_id }).map(s => ({ ...s, items: getSaleItems(s.id) }));
}

module.exports = { getSales, getSaleById, getSalesPaginated, getSaleItems, createSale, deleteSale, getSalesForExport };
