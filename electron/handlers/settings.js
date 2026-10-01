module.exports = function register(ipcMain, db, log) {
  ipcMain.handle('settings:get', (_e, k) => db.getSetting(k));
  ipcMain.handle('settings:set', (_e, k, v) => db.setSetting(k, v));

  ipcMain.handle('app:seed', () => {
    const r = db.seedDemoData();
    if (r.success) log('create', 'system', 'Données de démonstration chargées');
    return r;
  });

};
