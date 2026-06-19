module.exports = function register(ipcMain, db, log) {
  ipcMain.handle('stores:getAll', () => db.getAllStores());
  ipcMain.handle('stores:getDefault', () => db.getDefaultStore());
  ipcMain.handle('stores:create', (_e, d) => {
    const r = db.createStore(d);
    if (r.success) log('create', 'store', `Boutique "${d.name}" créée`);
    return r;
  });
  ipcMain.handle('stores:update', (_e, id, d) => {
    const r = db.updateStore(id, d);
    if (r.success) log('update', 'store', `Boutique #${id} modifiée`);
    return r;
  });
  ipcMain.handle('stores:delete', (_e, id) => {
    const r = db.deleteStore(id);
    if (r.success) log('delete', 'store', `Boutique #${id} supprimée`);
    return r;
  });
  ipcMain.handle('stores:setDefault', (_e, id) => {
    const r = db.setDefaultStore(id);
    if (r.success) log('update', 'store', `Boutique #${id} définie comme par défaut`);
    return r;
  });
};
