module.exports = function register(ipcMain, db, log) {
  ipcMain.handle('sales:getAll', (_e, f) => db.getSales(f));
  ipcMain.handle('sales:getPaginated', (_e, f) => db.getSalesPaginated(f));
  ipcMain.handle('sales:getById', (_e, id) => db.getSaleById(id));
  ipcMain.handle('sales:getItems', (_e, id) => db.getSaleItems(id));
  ipcMain.handle('sales:create', (e, d) => {
    // e.stationRegister : renseigné par le Poste principal pour une vente d'une Caisse reliée.
    const r = db.createSale(d, { registerCode: e?.stationRegister?.code });
    if (r.success) {
      const n = d.items?.length || 0;
      log('create', 'sale', `Vente #${r.id} — ${n} produit(s) — ${Number(r.total).toLocaleString('fr-FR')} F`, d.created_by);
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
