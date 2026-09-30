const { dialog, nativeImage, BrowserWindow } = require('electron');

const LOGO_MAX_SIZE = 320; // px : assez pour les PDF, léger dans la base

module.exports = function register(ipcMain, db, log) {
  ipcMain.handle('company:get', () => db.getCompany());
  ipcMain.handle('company:needsProfile', () => db.needsCompanyProfile());

  ipcMain.handle('company:save', (_e, data) => {
    const r = db.saveCompany(data);
    if (r.success) log('update', 'settings', 'Profil entreprise mis à jour');
    return r;
  });

  ipcMain.handle('company:setup', (_e, data) => {
    const r = db.setupCompany(data);
    if (r.success) log('create', 'settings', `Profil entreprise créé : "${r.company.name}"`);
    return r;
  });

  // Le logo est redimensionné puis stocké dans la base : il suit les sauvegardes.
  ipcMain.handle('company:pickLogo', async (e) => {
    const pick = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
      title: 'Choisir le logo de l\'entreprise',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg'] }],
    });
    if (pick.canceled || !pick.filePaths?.length) return { success: false, canceled: true };

    let image = nativeImage.createFromPath(pick.filePaths[0]);
    if (image.isEmpty()) return { success: false, error: 'Image illisible. Choisissez un fichier PNG ou JPG.' };
    const { width, height } = image.getSize();
    if (Math.max(width, height) > LOGO_MAX_SIZE) {
      image = width >= height
        ? image.resize({ width: LOGO_MAX_SIZE, quality: 'best' })
        : image.resize({ height: LOGO_MAX_SIZE, quality: 'best' });
    }
    const r = db.setCompanyLogo(image.toDataURL());
    log('update', 'settings', 'Logo de l\'entreprise modifié');
    return r;
  });

  ipcMain.handle('company:removeLogo', () => {
    const r = db.setCompanyLogo('');
    log('update', 'settings', 'Logo de l\'entreprise retiré');
    return r;
  });

  // Développement uniquement (appelé par la zone de test des Paramètres).
  ipcMain.handle('company:resetForTesting', () => {
    if (require('electron').app.isPackaged) return { success: false };
    db.resetCompanyForTesting();
    return { success: true };
  });
};
