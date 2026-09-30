const fs = require('fs');
const { app, dialog, BrowserWindow } = require('electron');

module.exports = function register(ipcMain, licenseService, onChange) {
  ipcMain.handle('license:getStatus', () => licenseService.getStatus());

  ipcMain.handle('license:activateText', (_e, text) => {
    const r = licenseService.activate(text);
    if (r.success) onChange();
    return r;
  });

  ipcMain.handle('license:importFile', async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const pick = await dialog.showOpenDialog(win, {
      title: 'Importer une licence StockFlow',
      properties: ['openFile'],
      filters: [
        { name: 'Licences', extensions: ['lic', 'json'] },
        { name: 'Tous les fichiers', extensions: ['*'] },
      ],
    });
    if (pick.canceled || !pick.filePaths?.length) return { success: false, canceled: true };
    let text;
    try {
      text = fs.readFileSync(pick.filePaths[0], 'utf8');
    } catch {
      return { success: false, error: 'Impossible de lire ce fichier.' };
    }
    const r = licenseService.activate(text);
    if (r.success) onChange();
    return r;
  });

  // Développement uniquement : rejouer l'écran d'activation.
  ipcMain.handle('license:resetForTesting', () => {
    if (app.isPackaged) return { success: false };
    licenseService.resetForTesting();
    onChange();
    return { success: true };
  });
};
