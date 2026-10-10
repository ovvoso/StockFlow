const { formatMoney } = require('../../shared/currency');

module.exports = function register(ipcMain, db, log) {
  ipcMain.handle('returns:getAll', (_e, f) => db.getReturns(f));
  ipcMain.handle('returns:getPaginated', (_e, f) => db.getReturnsPaginated(f));
  ipcMain.handle('returns:getItems', (_e, id) => db.getReturnItems(id));
  ipcMain.handle('returns:getBySale', (_e, saleId) => db.getReturnsBySale(saleId));
  ipcMain.handle('returns:create', (_e, d) => {
    const r = db.createReturn(d);
    if (r.success) {
      const n = d.items?.length || 0;
      log('create', 'return', `Retour #${r.id} sur vente #${d.sale_id} — ${n} produit(s) — ${formatMoney(r.total, db.getCompany().currency)} d'avoir`, d.created_by, null, { entityType: 'return', entityId: r.id });
    }
    return r;
  });
  ipcMain.handle('returns:delete', (_e, id) => {
    const r = db.deleteReturn(id);
    if (r.success) log('delete', 'return', `Retour #${id} annulé — stocks décrémentés`);
    return r;
  });
  ipcMain.handle('returns:clientCredit', (_e, clientId) => db.getClientCredit(clientId));
};
