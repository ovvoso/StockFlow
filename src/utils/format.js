export const fCurrency = n => Number(n).toLocaleString('fr-FR');

export const fDate = d => d ? new Date(d).toLocaleDateString('fr-FR') : '—';
