module.exports = function register(ipcMain, db, log) {
  ipcMain.handle('register:get', () => db.getRegister());
  ipcMain.handle('register:save', (_e, data) => {
    const r = db.saveRegister(data);
    if (r.success) log('update', 'settings', `Caisse : ${r.register.code} — ${r.register.name}`);
    return r;
  });
  // Numéro imprimé sur le ticket → vente (ex. retour d'un client avec son ticket).
  ipcMain.handle('sales:findByTicket', (_e, text) => {
    const id = db.findSaleIdByTicket(text);
    return id ? db.getSaleById(id) : null;
  });
};
