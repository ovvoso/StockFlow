module.exports = function register(ipcMain, db, log) {
  ipcMain.handle('suppliers:getAll', () => db.getAllSuppliers());
  ipcMain.handle('suppliers:create', (_e, d) => {
    const r = db.createSupplier(d);
    if (r.success) log('create', 'supplier', `Fournisseur "${d.name}" ajouté`);
    return r;
  });
  ipcMain.handle('suppliers:update', (_e, id, d) => {
    const r = db.updateSupplier(id, d);
    if (r.success) log('update', 'supplier', `Fournisseur "${d.name}" modifié`);
    return r;
  });
  ipcMain.handle('suppliers:delete', (_e, id) => {
    const s = db.getSupplierById(id);
    const r = db.deleteSupplier(id);
    if (r.success) log('delete', 'supplier', `Fournisseur "${s?.name || id}" supprimé`);
    return r;
  });
};
