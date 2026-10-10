// Argent en caisse : sessions, mouvements d'espèces, clôture et ticket Z.
// La caisse concernée est celle du poste, ou la Caisse reliée à l'origine de l'appel.
const { formatMoney } = require('../../shared/currency');

module.exports = function register(ipcMain, db, log, receipt) {
  const registerOf = (e) => e?.stationRegister?.code || db.getRegister().code;
  const money = (v) => formatMoney(v, db.getCompany().currency);
  const DEFAULT_THRESHOLD = 1000;

  // ── Journal (catégorie Caisse) ────────────────────────────────
  function logOpen(code, userId, openingFloat, session) {
    log('create', 'cash', `Ouverture de caisse ${code} — fond ${money(openingFloat)}`, userId, null,
      { entityType: 'cash_session', entityId: session?.id });
  }
  // Sortie d'espèces : à surveiller.
  function logMovement(code, d, r) {
    log('create', 'cash', `${d.type === 'in' ? 'Entrée' : 'Sortie'} d'espèces ${code} : ${money(d.amount)} (${d.reason})`, d.userId, null,
      { entityType: 'cash_session', entityId: r.sessionId, alert: d.type === 'out' });
  }
  // Écart au-delà du seuil : à surveiller (le gérant voit attendu et écart dans le détail).
  function logClose(code, userId, sessionId) {
    const s = db.getCashSession(sessionId);
    const threshold = Number(db.getSetting('cash_diff_threshold')) || DEFAULT_THRESHOLD;
    const gap = s && Math.abs(Number(s.difference) || 0) >= threshold;
    log('update', 'cash', `Clôture de caisse ${code} n°${sessionId}${gap ? ` — écart de ${money(s.difference)}` : ''}`, userId, null,
      { entityType: 'cash_session', entityId: sessionId, alert: gap });
  }

  ipcMain.handle('cash:status', (e, userId) => ({
    session: userId ? db.getOpenSession(registerOf(e), userId) : null,
    lastFloat: db.lastOpeningFloat(registerOf(e)),
  }));

  ipcMain.handle('cash:open', (e, { userId, openingFloat }) => {
    const r = db.openSession({ registerCode: registerOf(e), userId, openingFloat });
    if (r.success) logOpen(registerOf(e), userId, openingFloat, r.session);
    return r;
  });

  ipcMain.handle('cash:movement', (e, data) => {
    const r = db.addCashMovement({ ...data, registerCode: registerOf(e) });
    if (r.success) logMovement(registerOf(e), data, r);
    return r;
  });

  ipcMain.handle('cash:close', (e, { userId, countedCash }) => {
    const r = db.closeSession({ registerCode: registerOf(e), userId, countedCash });
    if (!r.success) return r;
    logClose(registerOf(e), userId, r.z.id);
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
    if (r.success && !r.duplicate) logOpen(fromRegister(e), d.userId, d.openingFloat, r.session);
    return r;
  });
  ipcMain.handle('cash:movementOffline', (e, d) => {
    if (!fromRegister(e)) return { success: false, error: 'Réservé aux caisses reliées' };
    const r = db.addCashMovement({ ...d, registerCode: fromRegister(e) }, offlineOf(d));
    if (r.success && !r.duplicate) logMovement(fromRegister(e), d, r);
    return r;
  });
  ipcMain.handle('cash:closeOffline', (e, d) => {
    if (!fromRegister(e)) return { success: false, error: 'Réservé aux caisses reliées' };
    const r = db.closeSession({ registerCode: fromRegister(e), userId: d.userId, countedCash: d.countedCash }, offlineOf(d));
    if (r.success && !r.duplicate) logClose(fromRegister(e), d.userId, r.z.id);
    return r;
  });

  // Rapports › Clôtures (licence Pro) : attendu et écart, pour le gérant.
  ipcMain.handle('cash:listSessions', (_e, filters) => db.listCashSessions(filters));

  // Impression du ticket Z sur l'imprimante de ce poste.
  if (receipt) ipcMain.handle('receipt:printZ', (_e, z, ctx) => receipt.printZ(z, ctx));
};
