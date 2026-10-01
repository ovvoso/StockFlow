// ============================================================
//  StockFlow — IPC Handlers Google Drive
// ============================================================
const drive  = require('../driveManager');
const backup = require('../backupManager');

module.exports = function register(ipcMain, db) {
  const get = k    => db.getSetting(k);
  const set = (k,v)=> db.setSetting(k, v);

  ipcMain.handle('drive:status', () => {
    try { return drive.getStatus(get); }
    catch (err) { return { connected: false, error: err.message }; }
  });

  ipcMain.handle('drive:connect', async () => {
    try { return await drive.connect(get, set); }
    catch (err) { return { success: false, error: err.message }; }
  });

  ipcMain.handle('drive:disconnect', () => {
    try { drive.disconnect(set); return { success: true }; }
    catch (err) { return { success: false, error: err.message }; }
  });

  ipcMain.handle('drive:upload', async () => {
    try { return await drive.uploadBackup(db.getDbPath(), get, set); }
    catch (err) { return { success: false, error: err.message }; }
  });

  ipcMain.handle('drive:list', async () => {
    try { return await drive.listBackups(get, set); }
    catch (err) { return { success: false, error: err.message }; }
  });

  ipcMain.handle('drive:restore', async (_e, fileId) => {
    try {
      return await drive.downloadAndRestore(
        fileId, db.getDbPath(), (src, opts) => db.replaceDatabase(src, opts),
        get, set, p => backup.autoBackup(p),
      );
    } catch (err) { return { success: false, error: err.message }; }
  });

  ipcMain.handle('drive:quota', async () => {
    try { return await drive.getStorageQuota(get, set); }
    catch (err) { return { success: false, error: err.message }; }
  });

  ipcMain.handle('drive:setAutoBackup', (_e, { enabled, freq }) => {
    try {
      set('drive_auto_backup',      enabled ? '1' : '0');
      set('drive_auto_backup_freq', freq || 'daily');
      return { success: true };
    } catch (err) { return { success: false, error: err.message }; }
  });
};
