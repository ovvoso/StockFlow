// Caisses reliées enregistrées sur le Poste principal (docs/adr/0003).
// Seule l'empreinte de la clé secrète d'une caisse est conservée.
const { queryAll, queryOne, run, lastId } = require('./db');
const { getSetting } = require('./settings');

function listLinkedRegisters() {
  return queryAll(`
    SELECT r.id, r.code, r.name, r.machine_id, r.created_at, r.last_seen_at, r.revoked_at,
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
  const code = nextRegisterCode();
  run('INSERT INTO linked_registers (code, name, machine_id, token_hash) VALUES (?, ?, ?, ?)',
    [code, String(name || `Caisse ${code}`).slice(0, 60), machineId || null, tokenHash]);
  return queryOne('SELECT * FROM linked_registers WHERE id = ?', [lastId()]);
}

function findLinkedRegisterByTokenHash(tokenHash) {
  return queryOne('SELECT * FROM linked_registers WHERE token_hash = ?', [tokenHash]);
}

function touchLinkedRegister(id) {
  run("UPDATE linked_registers SET last_seen_at = datetime('now') WHERE id = ?", [id]);
}

function revokeLinkedRegister(code) {
  const changes = run("UPDATE linked_registers SET revoked_at = datetime('now') WHERE code = ? AND revoked_at IS NULL", [code]);
  return { success: changes > 0 };
}

module.exports = {
  listLinkedRegisters, createLinkedRegister, findLinkedRegisterByTokenHash,
  touchLinkedRegister, revokeLinkedRegister,
};
