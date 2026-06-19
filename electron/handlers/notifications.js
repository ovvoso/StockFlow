module.exports = function register(ipcMain, db) {
  ipcMain.handle('notifications:check', () => db.checkLowStock());
  ipcMain.handle('notifications:getAll', (_e, opts) => db.getNotifications(opts));
  ipcMain.handle('notifications:markRead', (_e, id) => db.markNotificationRead(id));
  ipcMain.handle('notifications:markAllRead', () => db.markAllNotificationsRead());
  ipcMain.handle('notifications:dismiss', (_e, id) => db.dismissNotification(id));
  ipcMain.handle('notifications:clearRead', () => db.clearReadNotifications());
};
