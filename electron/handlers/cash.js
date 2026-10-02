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

  // Opérations faites hors ligne par une Caisse reliée, envoyées à son retour
  // (electron/station/offline.js), avec leur heure d'origine.
  const fromRegister = (e) => e?.stationRegister?.code;
  const offlineOf = (d) => ({ uid: d.uid, at: d.at });
  ipcMain.handle('cash:openOffline', (e, d) => {
    if (!fromRegister(e)) return { success: false, error: 'Réservé aux caisses reliées' };
    const r = db.openSession({ registerCode: fromRegister(e), userId: d.userId, openingFloat: d.openingFloat }, offlineOf(d));
    if (r.success && !r.duplicate) log('create', 'sale', `Ouverture de caisse ${fromRegister(e)} hors ligne (fond : ${d.openingFloat})`, d.userId);
    return r;
  });
  ipcMain.handle('cash:movementOffline', (e, d) => {
    if (!fromRegister(e)) return { success: false, error: 'Réservé aux caisses reliées' };
    const r = db.addCashMovement({ ...d, registerCode: fromRegister(e) }, offlineOf(d));
    if (r.success && !r.duplicate) log('create', 'sale', `${d.type === 'in' ? 'Entrée' : 'Sortie'} d'espèces ${fromRegister(e)} hors ligne : ${d.amount} (${d.reason})`, d.userId);
    return r;
  });
  ipcMain.handle('cash:closeOffline', (e, d) => {
    if (!fromRegister(e)) return { success: false, error: 'Réservé aux caisses reliées' };
    const r = db.closeSession({ registerCode: fromRegister(e), userId: d.userId, countedCash: d.countedCash }, offlineOf(d));
    if (r.success && !r.duplicate) log('update', 'sale', `Clôture de caisse ${fromRegister(e)} hors ligne n°${r.z.id}`, d.userId);
    return r;
  });

  // Rapports › Clôtures (licence Pro) : attendu et écart, pour le gérant.
  ipcMain.handle('cash:listSessions', (_e, filters) => db.listCashSessions(filters));

  // Impression du ticket Z sur l'imprimante de ce poste.
  if (receipt) ipcMain.handle('receipt:printZ', (_e, z, ctx) => receipt.printZ(z, ctx));
};
