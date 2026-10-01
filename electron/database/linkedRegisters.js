// Caisses reliées enregistrées sur le Poste principal (docs/adr/0003).
// Seule l'empreinte de la clé secrète d'une caisse est conservée.
const { queryAll, queryOne, run, lastId } = require('./db');
const { getSetting } = require('./settings');

function listLinkedRegisters() {
  return queryAll(`
    SELECT r.id, r.code, r.name, r.machine_id, r.created_at, r.last_seen_at, r.revoked_at, r.last_user,
      -- En ligne : la caisse a contacté le Poste principal il y a moins de 30 s
      -- (elle le fait toutes les 4 s pour le temps réel).
      (r.last_seen_at IS NOT NULL AND (julianday('now') - julianday(r.last_seen_at)) * 86400 < 30) AS online,
      (SELECT MAX(s.date) FROM sales s WHERE s.register_code = r.code) AS last_sale_at,
      (SELECT COUNT(*) FROM sales s WHERE s.register_code = r.code AND date(s.date) = date('now', 'localtime')) AS sales_today,
      (SELECT COALESCE(SUM(total), 0) FROM sales s WHERE s.register_code = r.code AND date(s.date) = date('now', 'localtime')) AS revenue_today
    FROM linked_registers r ORDER BY r.revoked_at IS NOT NULL, r.code
  `);
}

/** Prochain code libre : C2, C3… (C1 et le code du Poste principal sont réservés). */
function nextRegisterCode() {
  const used = new Set(queryAll('SELECT code FROM linked_registers').map((r) => r.code));
  used.add(getSetting('register_code') || 'C1');
  used.add('C1');
  for (let n = 2; ; n++) if (!used.has(`C${n}`)) return `C${n}`;
}

function createLinkedRegister({ name, machineId, tokenHash }) {
  // Un PC déjà connu (ré-appairé après un changement de réseau, ou révoqué puis
  // relié à nouveau) reprend son code : pas de doublon, ses ventes restent les siennes.
  const known = machineId && queryOne('SELECT id FROM linked_registers WHERE machine_id = ?', [machineId]);
  if (known) {
    run('UPDATE linked_registers SET token_hash = ?, name = ?, revoked_at = NULL WHERE id = ?',
      [tokenHash, String(name || '').slice(0, 60) || 'Caisse', known.id]);
    return queryOne('SELECT * FROM linked_registers WHERE id = ?', [known.id]);
  }
  const code = nextRegisterCode();
  run('INSERT INTO linked_registers (code, name, machine_id, token_hash) VALUES (?, ?, ?, ?)',
    [code, String(name || `Caisse ${code}`).slice(0, 60), machineId || null, tokenHash]);
  return queryOne('SELECT * FROM linked_registers WHERE id = ?', [lastId()]);
}

/** Caisses reliées actives (non révoquées), sans compter un PC qui se ré-appaire. */
function countActiveLinkedRegisters({ exceptMachineId = null } = {}) {
  return queryOne('SELECT COUNT(*) AS c FROM linked_registers WHERE revoked_at IS NULL AND (machine_id IS NOT ? OR ? IS NULL)',
    [exceptMachineId, exceptMachineId])?.c || 0;
}

function findLinkedRegisterByTokenHash(tokenHash) {
  return queryOne('SELECT * FROM linked_registers WHERE token_hash = ?', [tokenHash]);
}

function touchLinkedRegister(id, user) {
  run("UPDATE linked_registers SET last_seen_at = datetime('now'), last_user = ? WHERE id = ?", [user || null, id]);
}

function reactivateLinkedRegister(code) {
  const changes = run('UPDATE linked_registers SET revoked_at = NULL WHERE code = ? AND revoked_at IS NOT NULL', [code]);
  return { success: changes > 0 };
}

function renameLinkedRegister(code, name) {
  const n = String(name || '').trim().slice(0, 60);
  if (!n) return { success: false, error: 'Le nom est obligatoire.' };
  run('UPDATE linked_registers SET name = ? WHERE code = ?', [n, code]);
  return { success: true };
}

function revokeLinkedRegister(code) {
  const changes = run("UPDATE linked_registers SET revoked_at = datetime('now') WHERE code = ? AND revoked_at IS NULL", [code]);
  return { success: changes > 0 };
}

/** Écran « Caisses » : ce poste, les caisses reliées et les dernières ventes de toutes les caisses. */
function getRegistersOverview({ feedLimit = 30 } = {}) {
  const { getRegister } = require('./register');
  const self = getRegister();
  const today = (code) => queryOne(`
    SELECT COUNT(*) AS sales_today, COALESCE(SUM(total), 0) AS revenue_today, MAX(date) AS last_sale_at
    FROM sales WHERE register_code = ? AND date(date) = date('now', 'localtime')`, [code]);
  // Fil « ventes en direct » : la journée en cours seulement, par pages.
  const limit = Math.min(Math.max(Number(feedLimit) || 30, 1), 500);
  const feed = queryAll(`
    SELECT s.id, s.date, s.total, s.register_code, s.ticket_seq, u.username AS seller,
      (SELECT COUNT(*) FROM sale_items i WHERE i.sale_id = s.id) AS items
    FROM sales s LEFT JOIN users u ON u.id = s.created_by
    WHERE date(s.date) = date('now', 'localtime')
    ORDER BY s.id DESC LIMIT ?`, [limit]);
  const feedTotal = queryOne("SELECT COUNT(*) AS c FROM sales WHERE date(date) = date('now', 'localtime')")?.c || 0;
  return { self: { ...self, ...today(self.code) }, registers: listLinkedRegisters(), feed, feedTotal };
}

module.exports = {
  getRegistersOverview,
  listLinkedRegisters, createLinkedRegister, findLinkedRegisterByTokenHash, countActiveLinkedRegisters,
  touchLinkedRegister, revokeLinkedRegister, reactivateLinkedRegister, renameLinkedRegister,
};
