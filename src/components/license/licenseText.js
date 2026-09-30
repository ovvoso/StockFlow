// Textes de licence partagés entre les écrans, la bannière et Paramètres > Licence.

export function formatDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
}

export function daysText(n) {
  return `${n} jour${n > 1 ? 's' : ''}`;
}

/** Titre de l'écran « licence expirée », adapté au type de licence. */
export function expiredTitle(status) {
  if (status.license?.isTrial) return 'Votre période d\'essai est terminée';
  return `Votre licence ${status.license.typeLabel} a expiré`;
}

/** Phrase d'alerte avant la fin (bannière). */
export function expiringText(status) {
  const { license, expiry } = status;
  if (license.isTrial) {
    return `Votre essai StockFlow se termine dans ${daysText(expiry.daysLeft)}, le ${formatDate(expiry.expiresAt)}.`;
  }
  return `Votre licence ${license.typeLabel} expire dans ${daysText(expiry.daysLeft)}, le ${formatDate(expiry.expiresAt)}.`;
}
