// Journal d'activité (CONTEXT.md) : qui a fait quoi, quand, depuis quel poste.
// Le poste, l'utilisateur et l'origine (en ligne / hors ligne) viennent du contexte
// de l'action (electron/activity/context.js) ; jamais effacé à la main, seulement
// archivé en CSV au-delà d'un an.
const { getDb, save, queryAll, queryOne, run } = require('./db');

/** Groupes de catégories proposés comme filtres dans l'écran Journal. */
const GROUPS = {
  sale: ['sale', 'return'],
  cash: ['cash'],
  stock: ['stock', 'purchase'],
  product: ['product', 'category', 'promotion'],
  auth: ['auth'],
  user: ['user'],
  station: ['station'],
  contact: ['client', 'supplier'],
  settings: ['settings', 'store', 'system'],
};

/**
 * @param extra { entityType, entityId, meta, alert } : objet concerné (vente, clôture…),
 *   détails structurés (avant / après…) et « à surveiller ».
 */
function logActivity(action, category, details, userId, username, extra = {}) {
  try {
    const { currentContext } = require('../activity/context');
    const ctx = currentContext();
    const { getRegister } = require('./register');
    const station = ctx.register || { ...getRegister(), principal: true };
    const name = username || ctx.user
      || (userId ? queryOne('SELECT username FROM users WHERE id = ?', [userId])?.username : '') || '';
    getDb().run(
      `INSERT INTO activity_log (action, category, details, user_id, username, station_code, station_name, origin, entity_type, entity_id, meta, alert)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [action, category, details || '', userId || null, name, station.code || null,
        station.principal ? 'Poste principal' : (station.name || station.code || null), ctx.origin || 'online',
        extra.entityType || null, extra.entityId != null ? String(extra.entityId) : null,
        extra.meta ? JSON.stringify(extra.meta) : null, extra.alert ? 1 : 0]
    );
    save();
  } catch (e) {
    console.error('[ActivityLog] Erreur:', e.message);
  }
}

function buildWhere({ from, to, station, username, group, alertOnly, search } = {}) {
  const where = [];
  const params = [];
  if (from) { where.push("date(created_at, 'localtime') >= ?"); params.push(from); }
  if (to) { where.push("date(created_at, 'localtime') <= ?"); params.push(to); }
  if (station) { where.push('station_code = ?'); params.push(station); }
  if (username) { where.push('username = ?'); params.push(username); }
  if (group && GROUPS[group]) {
    where.push(`category IN (${GROUPS[group].map(() => '?').join(',')})`);
    params.push(...GROUPS[group]);
  }
  if (alertOnly) where.push('alert = 1');
  if (search) {
    where.push('(details LIKE ? OR username LIKE ? OR station_name LIKE ?)');
    const s = `%${search}%`;
    params.push(s, s, s);
  }
  return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

function getActivityLog(filters = {}) {
  const { clause, params } = buildWhere(filters);
  const lim = Math.min(Number(filters.limit) || 50, 500);
  const off = Number(filters.offset) || 0;
  const total = queryOne(`SELECT COUNT(*) AS c FROM activity_log ${clause}`, params)?.c || 0;
  const logs = queryAll(
    `SELECT id, action, category, details, user_id, username, station_code, station_name, origin, entity_type, entity_id, alert,
            created_at, datetime(created_at, 'localtime') AS local_at
     FROM activity_log ${clause} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
    [...params, lim, off],
  );
  return { logs, total, limit: lim, offset: off };
}

/** Chiffres de la période et listes pour les filtres (postes, utilisateurs). */
function getActivityStats(filters = {}) {
  const { clause, params } = buildWhere({ from: filters.from, to: filters.to });
  const and = clause ? `${clause} AND` : 'WHERE';
  return {
    total: queryOne(`SELECT COUNT(*) AS c FROM activity_log ${clause}`, params)?.c || 0,
    alerts: queryOne(`SELECT COUNT(*) AS c FROM activity_log ${and} alert = 1`, params)?.c || 0,
    stations: queryAll(`SELECT station_code AS code, MAX(station_name) AS name, COUNT(*) AS count FROM activity_log ${and} station_code IS NOT NULL GROUP BY station_code ORDER BY station_code`, params),
    users: queryAll(`SELECT username, COUNT(*) AS count FROM activity_log ${and} username <> '' GROUP BY username ORDER BY count DESC`, params),
  };
}

/** Une entrée et l'objet concerné, pour le panneau de détail. */
function getActivityDetail(id) {
  const entry = queryOne("SELECT *, datetime(created_at, 'localtime') AS local_at FROM activity_log WHERE id = ?", [id]);
  if (!entry) return null;
  const meta = entry.meta ? JSON.parse(entry.meta) : null;
  const ref = entry.entity_id;
  let entity = null;
  if (entry.entity_type === 'sale' && ref) {
    const sales = require('./sales');
    const sale = sales.getSaleById(Number(ref));
    entity = sale ? { sale, items: sales.getSaleItems(sale.id) } : null;
  } else if (entry.entity_type === 'cash_session' && ref) {
    const { sessionFigures } = require('./cashSessions');
    const s = queryOne('SELECT id FROM cash_sessions WHERE id = ?', [Number(ref)]);
    entity = s ? sessionFigures(s.id) : null;
  } else if (entry.entity_type === 'inventory' && ref) {
    entity = require('./inventory').getInventory(Number(ref));
  } else if (entry.entity_type === 'product' && ref) {
    entity = queryOne('SELECT id, name, price, quantity, barcode FROM products WHERE id = ?', [Number(ref)]);
  } else if (entry.entity_type === 'purchase' && ref) {
    const purchases = require('./purchases');
    entity = purchases.getPurchaseItems ? { items: purchases.getPurchaseItems(Number(ref)) } : null;
  } else if (entry.entity_type === 'return' && ref) {
    const returns = require('./returns');
    entity = returns.getReturnItems ? { items: returns.getReturnItems(Number(ref)) } : null;
  }
  return { entry: { ...entry, meta }, entity };
}

/** Échecs de connexion d'affilée pour ce nom (depuis la dernière connexion réussie, sur 15 min). */
function recentLoginFailures(username) {
  const lastOk = queryOne("SELECT MAX(created_at) AS t FROM activity_log WHERE action = 'login' AND username = ?", [username])?.t;
  return queryOne(
    `SELECT COUNT(*) AS c FROM activity_log WHERE action = 'login_fail' AND username = ?
       AND created_at >= datetime('now', '-15 minutes') ${lastOk ? 'AND created_at > ?' : ''}`,
    lastOk ? [username, lastOk] : [username],
  )?.c || 0;
}

const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const CSV_HEAD = '﻿Date;Poste;Utilisateur;Catégorie;Action;Détails;Origine;À surveiller\n';
const csvLine = (r) => [r.local_at || r.created_at, r.station_name || r.station_code, r.username, r.category, r.action,
  r.details, r.origin === 'offline' ? 'hors ligne' : 'en ligne', r.alert ? 'oui' : ''].map(cell).join(';');

/** Export CSV (Excel) des entrées filtrées. */
function exportActivityCsv(filters = {}) {
  const { clause, params } = buildWhere(filters);
  const rows = queryAll(`SELECT *, datetime(created_at, 'localtime') AS local_at FROM activity_log ${clause} ORDER BY created_at DESC`, params);
  return CSV_HEAD + rows.map(csvLine).join('\n') + '\n';
}

/**
 * Journal de plus de `months` mois : copié dans un fichier CSV (un par année,
 * dans `dir`) puis retiré de la base, pour qu'elle ne grossisse pas sans fin.
 * Rien n'est perdu : le fichier s'ouvre dans Excel.
 */
function archiveOldActivity(dir, months = 12) {
  const fs = require('fs');
  const path = require('path');
  const cutoff = `-${months} months`;
  const rows = queryAll("SELECT *, datetime(created_at, 'localtime') AS local_at FROM activity_log WHERE created_at < datetime('now', ?) ORDER BY created_at", [cutoff]);
  if (!rows.length) return 0;
  fs.mkdirSync(dir, { recursive: true });
  const byYear = {};
  for (const r of rows) (byYear[String(r.created_at).slice(0, 4)] ||= []).push(r);
  for (const [year, list] of Object.entries(byYear)) {
    const file = path.join(dir, `journal-${year}.csv`);
    const head = fs.existsSync(file) ? '' : CSV_HEAD;
    fs.appendFileSync(file, head + list.map(csvLine).join('\n') + '\n', 'utf8');
  }
  run("DELETE FROM activity_log WHERE created_at < datetime('now', ?)", [cutoff]);
  return rows.length;
}

module.exports = {
  logActivity, getActivityLog, getActivityStats, getActivityDetail, exportActivityCsv,
  recentLoginFailures, archiveOldActivity, ACTIVITY_GROUPS: GROUPS,
};
