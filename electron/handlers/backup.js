module.exports = function register(ipcMain, db, log, backup) {
  ipcMain.handle('backup:info', () => backup.getDbInfo(db.getDbPath()));
  ipcMain.handle('backup:save', async () => {
    const r = await backup.backupToFile(db.getDbPath());
    if (r.success) log('export', 'system', `Sauvegarde manuelle créée (${r.size})`);
    return r;
  });
  ipcMain.handle('backup:auto', () => backup.autoBackup(db.getDbPath()));
  ipcMain.handle('backup:list', () => backup.listAutoBackups());
  ipcMain.handle('backup:restore', async () => {
    const r = await backup.restoreFromFile(db.getDbPath(), (src) => db.replaceDatabase(src));
    if (r.success) log('update', 'system', `Base restaurée depuis "${r.source}"`);
    return r;
  });
  ipcMain.handle('backup:restoreAuto', async (_e, bp) => {
    const r = await backup.restoreFromAutoBackup(bp, db.getDbPath(), (src) => db.replaceDatabase(src));
    if (r.success) log('update', 'system', `Base restaurée depuis "${r.source}"`);
    return r;
  });
  ipcMain.handle('backup:delete', (_e, bp) => backup.deleteBackup(bp));
};
