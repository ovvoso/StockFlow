// Sessions de caisse, mouvements d'espèces et clôtures (voir CONTEXT.md, « Argent en caisse »).
// Une session = un caissier sur une caisse, de l'ouverture (fond de caisse) à la clôture.
const { queryAll, queryOne, run, lastId } = require('./db');
const { getSetting } = require('./settings');

const PAYMENT_METHODS = ['cash', 'mobile', 'card'];
const DEFAULT_DIFF_THRESHOLD = 1000;

function getOpenSession(registerCode, userId) {
  return queryOne(
    'SELECT * FROM cash_sessions WHERE register_code = ? AND user_id = ? AND closed_at IS NULL ORDER BY id DESC LIMIT 1',
    [registerCode, userId],
  );
}

/** Dernier fond de caisse de cette caisse, proposé par défaut à l'ouverture. */
function lastOpeningFloat(registerCode) {
  return queryOne('SELECT opening_float FROM cash_sessions WHERE register_code = ? ORDER BY id DESC LIMIT 1', [registerCode])?.opening_float ?? 0;
}

// `offline` ({ uid, at }) : opération faite hors ligne par une Caisse reliée, envoyée
// à son retour avec son heure d'origine ; l'identifiant unique évite tout doublon.
function openSession({ registerCode, userId, openingFloat }, offline = null) {
  const amount = Number(openingFloat);
  if (!Number.isFinite(amount) || amount < 0) return { success: false, error: 'Fond de caisse invalide.' };
  if (!userId) return { success: false, error: 'Caissier inconnu.' };
  if (offline?.uid) {
    const known = queryOne('SELECT * FROM cash_sessions WHERE open_uid = ?', [offline.uid]);
    if (known) return { success: true, duplicate: true, session: known };
  }
  const existing = getOpenSession(registerCode, userId);
  if (existing) return { success: true, session: existing };
  run("INSERT INTO cash_sessions (register_code, user_id, opening_float, opened_at, open_uid) VALUES (?, ?, ?, COALESCE(?, datetime('now')), ?)",
    [registerCode, userId, amount, offline?.at || null, offline?.uid || null]);
  return { success: true, session: queryOne('SELECT * FROM cash_sessions WHERE id = ?', [lastId()]) };
}

function isAdminUser(userId) {
  const u = queryOne('SELECT role, active FROM users WHERE id = ?', [userId]);
  return Boolean(u?.active) && (u.role === 'admin' || u.role === 'superadmin');
}

/** Entrée ou sortie d'espèces hors vente : réservée aux Admins, motif obligatoire. */
function addCashMovement({ registerCode, userId, cashierId, type, amount, reason }, offline = null) {
  if (offline?.uid && queryOne('SELECT 1 AS x FROM cash_movements WHERE client_uid = ?', [offline.uid])) {
    return { success: true, duplicate: true };
  }
  if (!isAdminUser(userId)) return { success: false, error: 'Réservé aux Admins.' };
  if (!['in', 'out'].includes(type)) return { success: false, error: 'Type de mouvement invalide.' };
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) return { success: false, error: 'Montant invalide.' };
  const why = String(reason || '').trim();
  if (!why) return { success: false, error: 'Le motif est obligatoire.' };
  // Session du caissier indiqué, sinon la dernière ouverte sur cette caisse (ex. le
  // gérant se connecte sur la caisse d'Awa pour un dépôt à la banque).
  const session = getOpenSession(registerCode, cashierId || userId)
    || queryOne('SELECT * FROM cash_sessions WHERE register_code = ? AND closed_at IS NULL ORDER BY id DESC LIMIT 1', [registerCode]);
  if (!session) return { success: false, error: 'Aucune caisse ouverte sur ce poste.' };
  run("INSERT INTO cash_movements (session_id, type, amount, reason, user_id, created_at, client_uid) VALUES (?, ?, ?, ?, ?, COALESCE(?, datetime('now')), ?)",
    [session.id, type, value, why.slice(0, 120), userId, offline?.at || null, offline?.uid || null]);
  return { success: true, sessionId: session.id };
}

/** Chiffres d'une session : ventes par moyen de paiement, mouvements, espèces attendues. */
function sessionFigures(sessionId) {
  const s = queryOne('SELECT * FROM cash_sessions WHERE id = ?', [sessionId]);
  const byMethod = Object.fromEntries(PAYMENT_METHODS.map((m) => [m, { count: 0, total: 0 }]));
  for (const row of queryAll(
    "SELECT COALESCE(payment_method, 'cash') AS m, COUNT(*) AS n, COALESCE(SUM(total), 0) AS t FROM sales WHERE cash_session_id = ? GROUP BY m",
    [sessionId],
  )) byMethod[row.m] = { count: row.n, total: row.t };
  const mv = queryOne(
    "SELECT COALESCE(SUM(CASE WHEN type = 'in' THEN amount END), 0) AS cash_in, COALESCE(SUM(CASE WHEN type = 'out' THEN amount END), 0) AS cash_out FROM cash_movements WHERE session_id = ?",
    [sessionId],
  );
  const expected = s.opening_float + byMethod.cash.total + mv.cash_in - mv.cash_out;
  return { session: s, byMethod, cashIn: mv.cash_in, cashOut: mv.cash_out, expected };
}

/**
 * Clôture à l'aveugle : le caissier saisit les espèces comptées. L'attendu et l'écart
 * sont enregistrés mais ne lui sont pas renvoyés (ticket Z sans attendu ni écart).
 */
function closeSession({ registerCode, userId, countedCash }, offline = null) {
  const counted = Number(countedCash);
  if (!Number.isFinite(counted) || counted < 0) return { success: false, error: 'Montant compté invalide.' };
  if (offline?.uid && queryOne('SELECT 1 AS x FROM cash_sessions WHERE close_uid = ?', [offline.uid])) {
    return { success: true, duplicate: true };
  }
  const s = getOpenSession(registerCode, userId);
  if (!s) {
    // Hors ligne : rien à clôturer ici (session jamais ouverte sur ce poste) ; la
    // clôture n'est pas rejouée indéfiniment.
    return offline ? { success: true, duplicate: true } : { success: false, error: 'Aucune session ouverte.' };
  }
  const f = sessionFigures(s.id);
  const difference = Math.round((counted - f.expected) * 100) / 100;
  run("UPDATE cash_sessions SET closed_at = COALESCE(?, datetime('now')), counted_cash = ?, expected_cash = ?, difference = ?, close_uid = ? WHERE id = ?",
    [offline?.at || null, counted, f.expected, difference, offline?.uid || null, s.id]);

  const threshold = Number(getSetting('cash_diff_threshold')) || DEFAULT_DIFF_THRESHOLD;
  if (Math.abs(difference) >= threshold) {
    const user = queryOne('SELECT username FROM users WHERE id = ?', [userId])?.username || '?';
    const { addNotificationOnce } = require('./notifications');
    const { formatMoney } = require('../../shared/currency');
    const amount = formatMoney(Math.abs(difference), getSetting('currency'));
    addNotificationOnce('cash_difference', 'Écart de caisse',
      `${registerCode} · ${user} : ${difference > 0 ? 'excédent' : 'manque'} de ${amount} à la clôture n°${s.id}.`);
  }

  const user = queryOne('SELECT username FROM users WHERE id = ?', [userId])?.username;
  const closed = queryOne('SELECT * FROM cash_sessions WHERE id = ?', [s.id]);
  // Ticket Z remis au caissier : sans attendu ni écart (comptage à l'aveugle).
  return {
    success: true,
    z: {
      id: s.id, registerCode, user, openedAt: s.opened_at, closedAt: closed.closed_at,
      openingFloat: s.opening_float, byMethod: f.byMethod, cashIn: f.cashIn, cashOut: f.cashOut, counted,
    },
  };
}

/** Rapports › Clôtures : sessions clôturées avec attendu et écart (gérant). */
function listCashSessions({ from, to, registerCode, userId } = {}) {
  const where = ['s.closed_at IS NOT NULL'];
  const params = [];
  if (from) { where.push('date(s.opened_at) >= ?'); params.push(from); }
  if (to) { where.push('date(s.opened_at) <= ?'); params.push(to); }
  if (registerCode) { where.push('s.register_code = ?'); params.push(registerCode); }
  if (userId) { where.push('s.user_id = ?'); params.push(userId); }
  return queryAll(`
    SELECT s.*, u.username,
      (SELECT COALESCE(SUM(total), 0) FROM sales WHERE cash_session_id = s.id AND COALESCE(payment_method, 'cash') = 'cash') AS sales_cash,
      (SELECT COALESCE(SUM(total), 0) FROM sales WHERE cash_session_id = s.id AND payment_method = 'mobile') AS sales_mobile,
      (SELECT COALESCE(SUM(total), 0) FROM sales WHERE cash_session_id = s.id AND payment_method = 'card') AS sales_card,
      (SELECT COUNT(*) FROM sales WHERE cash_session_id = s.id) AS sales_count
    FROM cash_sessions s LEFT JOIN users u ON u.id = s.user_id
    WHERE ${where.join(' AND ')}
    ORDER BY s.closed_at DESC LIMIT 500`, params);
}

/** Une session (attendu, compté, écart) : Journal, détail d'une clôture. */
function getCashSession(id) {
  return queryOne('SELECT * FROM cash_sessions WHERE id = ?', [id]);
}

module.exports = {
  PAYMENT_METHODS, getOpenSession, lastOpeningFloat, openSession, addCashMovement,
  sessionFigures, closeSession, listCashSessions, getCashSession,
};
