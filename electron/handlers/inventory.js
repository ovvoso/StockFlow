// Inventaire physique (licence Pro) : electron/database/inventory.js.
module.exports = function register(ipcMain, db, log) {
  ipcMain.handle('inventory:getOpen', () => db.getOpenInventory());
  ipcMain.handle('inventory:get', (_e, id) => db.getInventory(id));
  ipcMain.handle('inventory:list', () => db.listInventories());
  ipcMain.handle('inventory:start', (_e, userId) => db.startInventory(userId));
  ipcMain.handle('inventory:count', (_e, id, productId, opts) => db.countProduct(id, productId, opts));
  ipcMain.handle('inventory:removeLine', (_e, id, productId) => db.removeInventoryLine(id, productId));
  ipcMain.handle('inventory:validate', (_e, id, userId) => {
    const r = db.validateInventory(id);
    if (r.success) log('update', 'product', `Inventaire n°${id} validé : ${r.products} produits comptés, ${r.gaps} écart(s) corrigé(s)`, userId);
    return r;
  });
  ipcMain.handle('inventory:cancel', (_e, id, userId) => {
    const r = db.cancelInventory(id);
    if (r.success) log('delete', 'product', `Inventaire n°${id} abandonné`, userId);
    return r;
  });
};
