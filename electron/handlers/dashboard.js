module.exports = function register(ipcMain, db) {
  ipcMain.handle('dashboard:get', (_e, storeId) => db.getDashboard(storeId));
};
