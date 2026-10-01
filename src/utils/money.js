// Affichage des montants dans la devise de l'entreprise.
// La devise est fixée au démarrage (App.jsx) puis après une modification du profil.
import { DEFAULT_CURRENCY, currencyOf, formatAmount, formatMoney } from '../../shared/currency';

let currentCurrency = DEFAULT_CURRENCY;

export function setCurrency(code) {
  currentCurrency = code || DEFAULT_CURRENCY;
}

/** "1 500 FCFA" */
export function money(value) {
  return formatMoney(value, currentCurrency);
}

/** "1 500" (sans symbole, pour les colonnes titrées avec la devise) */
export function amount(value) {
  return formatAmount(value, currentCurrency);
}

/** "FCFA", "GNF", "€"… */
export function currencySymbol() {
  return currencyOf(currentCurrency).symbol;
}
