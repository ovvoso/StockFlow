// Devises proposées à l'installation et formatage des montants.
// Module partagé : utilisé par le moteur (reçus, PDF) et par l'interface.

const CURRENCIES = {
  XOF: { label: 'Franc CFA — UEMOA (Sénégal, Côte d\'Ivoire, Mali…)', symbol: 'FCFA', decimals: 0 },
  XAF: { label: 'Franc CFA — CEMAC (Cameroun, Gabon, Congo…)',        symbol: 'FCFA', decimals: 0 },
  GNF: { label: 'Franc guinéen',                                     symbol: 'GNF',  decimals: 0 },
  EUR: { label: 'Euro',                                              symbol: '€',    decimals: 2 },
  USD: { label: 'Dollar américain',                                  symbol: '$',    decimals: 2 },
};

const DEFAULT_CURRENCY = 'XOF';

function currencyOf(code) {
  return CURRENCIES[code] || CURRENCIES[DEFAULT_CURRENCY];
}

/** Montant sans symbole, au format français : "1 500" ou "1 500,50". */
function formatAmount(value, code) {
  const { decimals } = currencyOf(code);
  return Number(value || 0).toLocaleString('fr-FR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Montant avec symbole : "1 500 FCFA", "1 500,50 €". */
function formatMoney(value, code) {
  return `${formatAmount(value, code)} ${currencyOf(code).symbol}`;
}

module.exports = { CURRENCIES, DEFAULT_CURRENCY, currencyOf, formatAmount, formatMoney };
