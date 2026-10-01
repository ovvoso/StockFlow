// Numéro de ticket : code de la Caisse + compteur propre à cette caisse (« C1-000042 »).
// Partagé entre le moteur (tickets imprimés) et l'interface.

const DEFAULT_REGISTER_CODE = 'C1';
const REGISTER_CODE_PATTERN = /^[A-Z0-9]{1,4}$/;

function formatTicket(registerCode, seq) {
  if (seq === null || seq === undefined) return '';
  return `${registerCode || DEFAULT_REGISTER_CODE}-${String(seq).padStart(6, '0')}`;
}

/**
 * Lit un numéro saisi : « C1-000042 », « c1-42 », ou seulement « 000042 » / « 42 »
 * (anciens tickets, ou ticket de la caisse courante).
 * @returns {{ code: string, seq: number } | null}
 */
function parseTicket(text, currentCode = DEFAULT_REGISTER_CODE) {
  const t = String(text || '').trim().toUpperCase().replace(/^#/, '');
  let m = t.match(/^([A-Z0-9]{1,4})-0*(\d+)$/);
  if (m) return { code: m[1], seq: Number(m[2]) };
  m = t.match(/^0*(\d+)$/);
  if (m) return { code: currentCode, seq: Number(m[1]) };
  return null;
}

module.exports = { DEFAULT_REGISTER_CODE, REGISTER_CODE_PATTERN, formatTicket, parseTicket };
