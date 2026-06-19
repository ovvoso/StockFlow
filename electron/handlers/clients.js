module.exports = function register(ipcMain, db, log) {
  ipcMain.handle('clients:getAll', () => db.getAllClients());
  ipcMain.handle('clients:create', (_e, d) => {
    const r = db.createClient(d);
    if (r.success) log('create', 'client', `Client "${d.name}" ajouté`);
    return r;
  });
  ipcMain.handle('clients:update', (_e, id, d) => {
    const r = db.updateClient(id, d);
    if (r.success) log('update', 'client', `Client "${d.name}" modifié`);
    return r;
  });
  ipcMain.handle('clients:delete', (_e, id) => {
    const c = db.getClientById(id);
    const r = db.deleteClient(id);
    if (r.success) log('delete', 'client', `Client "${c?.name || id}" supprimé`);
    return r;
  });
};
