// Journal d'activité (licence Pro) : consultation, détail, export. Pas de purge
// manuelle : l'historique est seulement archivé en CSV au-delà d'un an.
const SESSION_EVENTS = {
  lock: 'Session verrouillée',
  unlock: 'Session déverrouillée',
  logout: 'Déconnexion',
  switch: 'Changement d\'utilisateur',
};

module.exports = function register(ipcMain, db, log) {
  ipcMain.handle('activity:getLog', (_e, filters) => db.getActivityLog(filters));
  ipcMain.handle('activity:getStats', (_e, filters) => db.getActivityStats(filters));
  ipcMain.handle('activity:detail', (_e, id) => db.getActivityDetail(id));

  // Verrouillage, déverrouillage, déconnexion : signalés par l'interface (ce poste ou une caisse).
  ipcMain.handle('activity:session', (_e, event, username) => {
    if (!SESSION_EVENTS[event]) return { success: false };
    log(event === 'unlock' ? 'login' : event, 'auth', SESSION_EVENTS[event], null, username);
    return { success: true };
  });

  ipcMain.handle('activity:export', async (e, filters) => {
    const { dialog, BrowserWindow } = require('electron');
    const fs = require('fs');
    const day = new Date().toISOString().slice(0, 10);
    const pick = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender), {
      title: 'Exporter le journal',
      defaultPath: `journal-stockflow-${day}.csv`,
      filters: [{ name: 'CSV (Excel)', extensions: ['csv'] }],
    });
    if (pick.canceled || !pick.filePath) return { success: false, canceled: true };
    fs.writeFileSync(pick.filePath, db.exportActivityCsv(filters), 'utf8');
    log('export', 'system', 'Journal exporté (CSV)');
    return { success: true, path: pick.filePath };
  });
};
