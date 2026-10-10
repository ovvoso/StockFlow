const { formatMoney } = require('../../shared/currency');

module.exports = function register(ipcMain, db, log) {
  ipcMain.handle('purchases:getAll', (_e, f) => db.getPurchases(f));
  ipcMain.handle('purchases:getPaginated', (_e, f) => db.getPurchasesPaginated(f));
  ipcMain.handle('purchases:getItems', (_e, id) => db.getPurchaseItems(id));
  ipcMain.handle('purchases:create', (_e, d) => {
    const r = db.createPurchase(d);
    if (r.success) {
      const n = d.items?.length || 0;
      log('create', 'purchase', `Achat #${r.id} — ${n} produit(s) — ${formatMoney(r.total, db.getCompany().currency)}`, d.created_by, null, { entityType: 'purchase', entityId: r.id });
    }
    return r;
  });
  ipcMain.handle('purchases:delete', (_e, id) => {
    const r = db.deletePurchase(id);
    if (r.success) { log('delete', 'purchase', `Achat #${id} annulé — stocks décrémentés`); db.checkLowStock(); }
    return r;
  });
};
