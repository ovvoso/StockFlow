const { getDb, save, queryAll, queryOne, run } = require('./db');

function logActivity(action, category, details, userId, username) {
  try {
    getDb().run(
      'INSERT INTO activity_log (action, category, details, user_id, username) VALUES (?,?,?,?,?)',
      [action, category, details || '', userId || null, username || '']
    );
    save();
  } catch (e) {
    console.error('[ActivityLog] Erreur:', e.message);
  }
}

function getActivityLog({ limit, offset, category, search, date, month } = {}) {
  const where = [], params = [];

  if (category && category !== 'all') { where.push('category = ?'); params.push(category); }
  if (search) {
    where.push('(details LIKE ? OR username LIKE ? OR action LIKE ?)');
    const s = `%${search}%`;
    params.push(s, s, s);
  }
  if (date) { where.push("date(created_at) = ?"); params.push(date); }
  else if (month) { where.push("strftime('%Y-%m', created_at) = ?"); params.push(month); }

  const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const lim = limit || 100;
  const off = offset || 0;

  const total = queryOne(`SELECT COUNT(*) as c FROM activity_log ${whereClause}`, params)?.c || 0;
  const logs = queryAll(
    `SELECT * FROM activity_log ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, lim, off]
  );

  return { logs, total, limit: lim, offset: off };
}

function clearActivityLog(beforeDate) {
  if (beforeDate) {
    run('DELETE FROM activity_log WHERE date(created_at) < ?', [beforeDate]);
  } else {
    run('DELETE FROM activity_log');
  }
  return { success: true };
}

function getActivityStats() {
  const today = new Date().toISOString().slice(0, 10);
  const todayCount = queryOne("SELECT COUNT(*) as c FROM activity_log WHERE date(created_at) = ?", [today])?.c || 0;
  const totalCount = queryOne("SELECT COUNT(*) as c FROM activity_log")?.c || 0;
  const byCategory = queryAll('SELECT category, COUNT(*) as count FROM activity_log GROUP BY category ORDER BY count DESC');
  const byUser = queryAll(`
    SELECT username, COUNT(*) as count FROM activity_log
    WHERE username != '' GROUP BY username ORDER BY count DESC LIMIT 10
  `);
  return { todayCount, totalCount, byCategory, byUser };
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
  const rows = queryAll("SELECT * FROM activity_log WHERE created_at < datetime('now', ?) ORDER BY created_at", [cutoff]);
  if (!rows.length) return 0;
  fs.mkdirSync(dir, { recursive: true });
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const byYear = {};
  for (const r of rows) (byYear[String(r.created_at).slice(0, 4)] ||= []).push(r);
  for (const [year, list] of Object.entries(byYear)) {
    const file = path.join(dir, `journal-${year}.csv`);
    const head = fs.existsSync(file) ? '' : '﻿Date;Utilisateur;Action;Catégorie;Détails\n';
    const body = list.map((r) => [r.created_at, r.username, r.action, r.category, r.details].map(cell).join(';')).join('\n');
    fs.appendFileSync(file, head + body + '\n', 'utf8');
  }
  run("DELETE FROM activity_log WHERE created_at < datetime('now', ?)", [cutoff]);
  return rows.length;
}

module.exports = { logActivity, getActivityLog, clearActivityLog, getActivityStats, archiveOldActivity };
