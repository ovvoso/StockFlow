module.exports = function register(ipcMain, db, log) {
  // Promotions appliquées à l'enregistrement seulement si la licence les inclut.
  const promotionsIncluded = () => (typeof ipcMain.hasFeature === 'function' ? ipcMain.hasFeature('promotions') : false);
  ipcMain.handle('sales:getAll', (_e, f) => db.getSales(f));
  ipcMain.handle('sales:getPaginated', (_e, f) => db.getSalesPaginated(f));
  ipcMain.handle('sales:getById', (_e, id) => db.getSaleById(id));
  ipcMain.handle('sales:getItems', (_e, id) => db.getSaleItems(id));
  ipcMain.handle('sales:create', (e, d) => {
    // e.stationRegister : renseigné par le Poste principal pour une vente d'une Caisse reliée.
    const r = db.createSale(d, { registerCode: e?.stationRegister?.code, applyPromotions: promotionsIncluded() });
    if (r.success) {
      const n = d.items?.length || 0;
      log('create', 'sale', `Vente #${r.id} — ${n} produit(s) — ${Number(r.total).toLocaleString('fr-FR')} F`, d.created_by);
      db.checkLowStock();
    }
    return r;
  });
  // Vente faite hors ligne par une Caisse reliée, envoyée au retour de la connexion.
  ipcMain.handle('sales:createOffline', (e, d) => {
    if (!e?.stationRegister) return { success: false, error: 'Réservé aux caisses reliées' };
    const r = db.createSale(d, { registerCode: e.stationRegister.code, offline: { uid: d.uid, ticketSeq: d.ticket_seq, date: d.date }, applyPromotions: promotionsIncluded() });
    if (r.success && !r.duplicate) {
      log('create', 'sale', `Vente hors ligne #${r.id} (caisse ${e.stationRegister.code}) — ${Number(r.total).toLocaleString('fr-FR')} F`, d.created_by);
      db.checkLowStock();
    }
    return r;
  });
  ipcMain.handle('sales:delete', (_e, id) => {
    const r = db.deleteSale(id);
    if (r.success) log('delete', 'sale', `Vente #${id} annulée — stocks restaurés`);
    return r;
  });
};
