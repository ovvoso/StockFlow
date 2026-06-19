module.exports = function register(ipcMain, db, log) {
  ipcMain.handle('settings:get', (_e, k) => db.getSetting(k));
  ipcMain.handle('settings:set', (_e, k, v) => db.setSetting(k, v));

  ipcMain.handle('app:seed', () => {
    const r = db.seedDemoData();
    if (r.success) log('create', 'system', 'Données de démonstration chargées');
    return r;
  });

  ipcMain.handle('store:getInfo', () => ({
    store_name: db.getSetting('store_name'), store_address: db.getSetting('store_address'),
    store_phone: db.getSetting('store_phone'), store_thanks: db.getSetting('store_thanks'),
  }));
  ipcMain.handle('store:setInfo', (_e, info) => {
    for (const [k, v] of Object.entries(info)) { if (v !== undefined) db.setSetting(k, v); }
    log('update', 'settings', 'Paramètres boutique mis à jour');
    return { success: true };
  });
};
