module.exports = function register(ipcMain, db, log) {
  ipcMain.handle('activity:log', (_e, action, category, details, userId, username) => {
    db.logActivity(action, category, details, userId, username);
  });
  ipcMain.handle('activity:getLog', (_e, filters) => db.getActivityLog(filters));
  ipcMain.handle('activity:getStats', () => db.getActivityStats());
  ipcMain.handle('activity:clear', (_e, beforeDate) => {
    const r = db.clearActivityLog(beforeDate);
    if (r.success) log('delete', 'system', beforeDate ? `Journal purgé avant ${beforeDate}` : 'Journal entièrement vidé');
    return r;
  });
};
