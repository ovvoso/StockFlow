// Caisse (voir CONTEXT.md) : identité du poste qui encaisse, et numérotation des tickets.
const { queryOne, run } = require('./db');
const { getSetting, setSetting } = require('./settings');
const { DEFAULT_REGISTER_CODE, REGISTER_CODE_PATTERN, parseTicket } = require('../../shared/ticket');

const DEFAULT_REGISTER_NAME = 'Caisse principale';

function getRegister() {
  return {
    code: getSetting('register_code') || DEFAULT_REGISTER_CODE,
    name: getSetting('register_name') || DEFAULT_REGISTER_NAME,
  };
}

function saveRegister({ code, name }) {
  const c = String(code || '').trim().toUpperCase();
  const n = String(name || '').trim();
  if (!REGISTER_CODE_PATTERN.test(c)) {
    return { success: false, error: 'Le code de caisse fait 1 à 4 lettres ou chiffres (ex. C1, C2, CAI1).' };
  }
  if (!n) return { success: false, error: 'Le nom de la caisse est obligatoire.' };
  setSetting('register_code', c);
  setSetting('register_name', n);
  return { success: true, register: getRegister() };
}

/**
 * Prochain numéro de ticket de cette caisse (appelé dans la transaction de la vente).
 * Le dernier numéro attribué est mémorisé : un ticket annulé ne libère pas son
 * numéro, deux tickets papier ne portent donc jamais le même.
 */
function nextTicketSeq(code = getRegister().code) {
  const key = `ticket_counter_${code}`;
  const stored = Number(getSetting(key)) || 0;
  const maxUsed = queryOne('SELECT MAX(ticket_seq) AS m FROM sales WHERE register_code = ?', [code])?.m || 0;
  const next = Math.max(stored, maxUsed) + 1;
  setSetting(key, String(next));
  return next;
}

/** Dernier numéro de ticket attribué à une caisse (sans en consommer un). */
function currentTicketSeq(code) {
  const stored = Number(getSetting(`ticket_counter_${code}`)) || 0;
  const maxUsed = queryOne('SELECT MAX(ticket_seq) AS m FROM sales WHERE register_code = ?', [code])?.m || 0;
  return Math.max(stored, maxUsed);
}

/** Retrouve une vente à partir du numéro imprimé sur le ticket. */
function findSaleIdByTicket(text) {
  const t = parseTicket(text, getRegister().code);
  if (!t) return null;
  return queryOne('SELECT id FROM sales WHERE register_code = ? AND ticket_seq = ?', [t.code, t.seq])?.id || null;
}

/**
 * Migration : les ventes antérieures à la notion de Caisse sont rattachées à C1
 * en gardant leur numéro (le « 000042 » déjà imprimé devient « C1-000042 »).
 */
function migrateLegacySales() {
  run('UPDATE sales SET register_code = ?, ticket_seq = id WHERE register_code IS NULL', [DEFAULT_REGISTER_CODE]);
}

module.exports = { getRegister, saveRegister, nextTicketSeq, currentTicketSeq, findSaleIdByTicket, migrateLegacySales };
