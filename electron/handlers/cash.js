// Argent en caisse : sessions, mouvements d'espèces, clôture et ticket Z.
// La caisse concernée est celle du poste, ou la Caisse reliée à l'origine de l'appel.
module.exports = function register(ipcMain, db, log, receipt) {
  const registerOf = (e) => e?.stationRegister?.code || db.getRegister().code;

  ipcMain.handle('cash:status', (e, userId) => ({
    session: userId ? db.getOpenSession(registerOf(e), userId) : null,
    lastFloat: db.lastOpeningFloat(registerOf(e)),
  }));

  ipcMain.handle('cash:open', (e, { userId, openingFloat }) => {
    const r = db.openSession({ registerCode: registerOf(e), userId, openingFloat });
    if (r.success) log('create', 'sale', `Ouverture de caisse ${registerOf(e)} (fond : ${openingFloat})`, userId);
    return r;
  });

  ipcMain.handle('cash:movement', (e, data) => {
    const r = db.addCashMovement({ ...data, registerCode: registerOf(e) });
    if (r.success) log('create', 'sale', `${data.type === 'in' ? 'Entrée' : 'Sortie'} d'espèces ${registerOf(e)} : ${data.amount} (${data.reason})`, data.userId);
    return r;
  });

  ipcMain.handle('cash:close', (e, { userId, countedCash }) => {
    const r = db.closeSession({ registerCode: registerOf(e), userId, countedCash });
    if (!r.success) return r;
    log('update', 'sale', `Clôture de caisse ${registerOf(e)} n°${r.z.id}`, userId);
    // Contexte d'impression du ticket Z (nom de l'entreprise, devise).
    return { ...r, ctx: { company: db.getCompany() } };
  });

  // Rapports › Clôtures (licence Pro) : attendu et écart, pour le gérant.
  ipcMain.handle('cash:listSessions', (_e, filters) => db.listCashSessions(filters));

  // Impression du ticket Z sur l'imprimante de ce poste.
  if (receipt) ipcMain.handle('receipt:printZ', (_e, z, ctx) => receipt.printZ(z, ctx));
};
