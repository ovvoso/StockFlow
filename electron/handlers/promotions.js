const { formatMoney } = require('../../shared/currency');
module.exports = function register(ipcMain, db, log) {
  ipcMain.handle('promotions:getAll', () => db.getAllPromotions());
  ipcMain.handle('promotions:getActive', () => db.getActivePromotions());
  ipcMain.handle('promotions:getForProduct', (_e, pid) => db.getPromotionForProduct(pid));
  ipcMain.handle('promotions:create', (_e, d) => {
    const r = db.createPromotion(d);
    if (r.success) log('create', 'promotion', `Promotion "${d.name}" créée (${d.type === 'percent' ? d.value + '%' : formatMoney(d.value, db.getCompany().currency)} — ${d.scope})`);
    return r;
  });
  ipcMain.handle('promotions:update', (_e, id, d) => {
    const r = db.updatePromotion(id, d);
    if (r.success) log('update', 'promotion', `Promotion #${id} modifiée`);
    return r;
  });
  ipcMain.handle('promotions:delete', (_e, id) => {
    const r = db.deletePromotion(id);
    if (r.success) log('delete', 'promotion', `Promotion #${id} supprimée`);
    return r;
  });
  ipcMain.handle('promotions:toggle', (_e, id) => {
    const r = db.togglePromotion(id);
    if (r.success) log('update', 'promotion', `Promotion #${id} ${r.active ? 'activée' : 'désactivée'}`);
    return r;
  });
};
