/**
 * Imprimante de tickets de ce poste : choisie une fois, ou trouvée toute seule
 * (imprimante par défaut de Windows). Réglages propres au poste (station.json) :
 * chaque caisse a sa propre imprimante.
 *
 * Les imprimantes virtuelles (PDF, OneNote…) sont écartées : une impression directe
 * y ouvrirait une fenêtre « Enregistrer sous » au milieu de l'encaissement.
 */
const VIRTUAL = /pdf|xps|onenote|fax|document writer/i;

// États d'imprimante Windows (winspool) qui empêchent l'impression.
const PROBLEMS = [
  [0x80, 'Imprimante éteinte ou débranchée'],
  [0x10, "Plus de papier dans l'imprimante"],
  [0x8, "Papier bloqué dans l'imprimante"],
  [0x400000, "Capot de l'imprimante ouvert"],
  [0x1000, 'Imprimante indisponible'],
  [0x2, "L'imprimante signale une erreur"],
];

const realPrinters = (list) => list.filter((p) => !VIRTUAL.test(`${p.name} ${p.displayName || ''}`));

/** Imprimante à utiliser : { printer } ou { code } si l'impression directe est impossible. */
function pickPrinter(list, saved) {
  const real = realPrinters(list);
  if (saved) {
    const printer = real.find((p) => p.name === saved);
    return printer ? { printer } : { code: 'PRINTER_MISSING', error: `Imprimante « ${saved} » introuvable` };
  }
  const printer = real.find((p) => p.isDefault) || (real.length === 1 ? real[0] : null);
  return printer ? { printer } : { code: 'NO_PRINTER', error: 'Aucune imprimante choisie' };
}

function printerProblem(printer) {
  const status = Number(printer?.status) || 0;
  return PROBLEMS.find(([bit]) => status & bit)?.[1] || null;
}

module.exports = { realPrinters, pickPrinter, printerProblem };
