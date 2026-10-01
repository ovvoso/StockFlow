// Codes-barres : correction de la disposition du clavier.
//
// Un scanner (ou une application de scan sur téléphone) « tape » le code comme un
// clavier QWERTY. Sur un PC réglé en français (AZERTY), la rangée des chiffres sans
// majuscule produit alors & é " ' ( - è _ ç à au lieu de 1 2 3 4 5 6 7 8 9 0 :
// le code 5000… arrive en (àààà… et le produit n'est pas reconnu.

const AZERTY_DIGITS = { '&': '1', 'é': '2', '"': '3', "'": '4', '(': '5', '-': '6', 'è': '7', '_': '8', 'ç': '9', 'à': '0' };

// Un code n'est retraduit que s'il ne contient QUE des chiffres et ces symboles :
// un code alphanumérique légitime (ex. « PRD-001 ») n'est jamais modifié.
const ONLY_DIGITS_OR_AZERTY = /^[0-9&é"'(\-è_çà]+$/;

function normalizeBarcode(value) {
  const code = String(value ?? '').trim();
  if (!code || !ONLY_DIGITS_OR_AZERTY.test(code)) return code;
  return [...code].map((c) => AZERTY_DIGITS[c] ?? c).join('');
}

module.exports = { normalizeBarcode };
