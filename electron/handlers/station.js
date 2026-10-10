/**
 * Rôle du poste et caisses reliées (docs/adr/0003).
 *
 * registerCommon   : sur tous les postes (choix du rôle, appairage d'une caisse).
 * registerPrincipal: sur un Poste unique / principal (serveur des caisses, gestion).
 */
const os = require('os');
const client = require('../station/client');
const { createPrincipalServer } = require('../station/server');
const { createUpdateStore } = require('../station/updates');
const { getMachineId } = require('../license/machine');

function localAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) out.push(i.address);
  }
  return out;
}

function registerCommon(ipcMain, { station, app }) {
  ipcMain.handle('station:get', () => {
    const pairing = station.getPairing();
    return {
      role: station.getRole(),
      principal: pairing ? { name: pairing.principal.name, host: pairing.principal.host } : null,
      register: pairing?.register || null,
      addresses: localAddresses(),
      hostname: os.hostname(),
      appVersion: app.getVersion(),
    };
  });

  // Préférences propres au poste (ex. thème), y compris sur une Caisse reliée.
  ipcMain.handle('station:getLocal', (_e, key) => station.getLocal(key));
  ipcMain.handle('station:setLocal', (_e, key, value) => station.setLocal(key, value));

  ipcMain.handle('station:discover', () => client.discover());
  // Sur une Caisse reliée, ce canal est fourni par linkedRegister (caissier transmis).
  // Utilisateur connecté sur ce poste : nommé dans le Journal pour ses actions.
  if (station.getRole() !== 'register') {
    ipcMain.handle('station:setCurrentUser', (_e, username) => require('../activity/context').setLocalUser(username));
  }

  ipcMain.handle('station:pair', async (_e, { host, port, code, name }) => {
    try {
      const result = await client.pair({
        host, port: Number(port) || require('../station/config').HTTPS_PORT,
        code, name, machineId: getMachineId(), version: app.getVersion(),
      });
      station.savePairing(result);
      return { success: true, register: result.register, principalName: result.principal.name };
    } catch (err) {
      const unreachable = /ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|TIMEOUT|ENETUNREACH/.test(err.code || err.message);
      return { success: false, error: unreachable ? 'Poste principal injoignable à cette adresse.' : err.message };
    }
  });

  ipcMain.handle('station:forgetPairing', () => {
    if (station.getRole() !== 'register') return { success: false };
    station.forgetPairing();
    return { success: true };
  });

  // Après un appairage ou un changement de rôle : redémarrage dans le nouveau rôle.
  ipcMain.handle('station:relaunch', () => { app.relaunch(); app.exit(0); });
}

function registerPrincipal(guardedIpc, { db, log, station, app }) {
  let server = null;
  const updates = createUpdateStore(require('path').join(app.getPath('userData'), 'station', 'update'));
  const ensureServer = () => {
    if (!server) {
      server = createPrincipalServer({
        db, guardedIpc, log,
        certDir: require('path').join(app.getPath('userData'), 'station'),
        appVersion: app.getVersion(),
        updates,
      });
    }
    return server;
  };
  if (station.getRole() === 'principal') {
    ensureServer().start();
    // Rappel : ce poste a changé de version, ses caisses attendent l'installateur.
    const hasRegisters = db.listLinkedRegisters().some((r) => !r.revoked_at);
    if (hasRegisters && updates.info()?.version !== app.getVersion()) {
      db.addNotificationOnce('update_pending', 'Mise à jour des caisses',
        `Déposez l'installateur ${app.getVersion()} (écran Caisses) : vos caisses se mettront à jour seules.`);
    }
  }

  // Choix du rôle : installation neuve, ou passage Poste unique ⇄ Poste principal.
  // (Devenir Caisse reliée passe par l'appairage.)
  guardedIpc.handle('station:setRole', (_e, role) => {
    const current = station.getRole();
    const allowed = current === null
      ? ['single', 'principal'].includes(role)
      : ['single', 'principal'].includes(current) && ['single', 'principal'].includes(role);
    if (!allowed) return { success: false, error: 'Changement de rôle non autorisé.' };
    station.setRole(role);
    if (role === 'principal') ensureServer().start();
    else server?.stop();
    log('update', 'station', `Rôle du poste : ${role === 'principal' ? 'Poste principal' : 'Poste unique'}`);
    return { success: true };
  });

  guardedIpc.handle('station:startPairing', () => {
    if (station.getRole() !== 'principal') return { success: false, error: 'Ce poste n\'est pas un Poste principal.' };
    if (!guardedIpc.hasFeature('linkedRegisters')) return { success: false, error: 'FEATURE_REQUIRED:linkedRegisters' };
    return { success: true, ...ensureServer().startPairing(), addresses: localAddresses() };
  });
  // Mise à jour des caisses : installateur de la version de ce poste, choisi par le Super Admin.
  guardedIpc.handle('station:updatePackage', () => ({ appVersion: app.getVersion(), update: updates.info() }));
  guardedIpc.handle('station:publishUpdate', async (e) => {
    const { dialog, BrowserWindow } = require('electron');
    const pick = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
      title: 'Installateur StockFlow pour les caisses',
      properties: ['openFile'],
      filters: [{ name: 'Installateur StockFlow', extensions: ['exe'] }],
    });
    if (pick.canceled || !pick.filePaths?.length) return { success: false, canceled: true };
    const r = await updates.publish(pick.filePaths[0], app.getVersion());
    if (r.success) log('update', 'station', `Mise à jour ${r.update.version} déposée pour les caisses`);
    return r;
  });
  guardedIpc.handle('station:cancelPairing', () => { server?.cancelPairing(); return { success: true }; });
  guardedIpc.handle('station:listRegisters', () => db.listLinkedRegisters());
  guardedIpc.handle('station:overview', (_e, opts) => ({ role: station.getRole(), lastPaired: server?.lastPaired() || null, ...db.getRegistersOverview(opts) }));
  guardedIpc.handle('station:reactivateRegister', (_e, code) => {
    const max = guardedIpc.status().license?.maxLinkedRegisters || 0;
    if (db.countActiveLinkedRegisters() >= max) {
      return { success: false, error: `Votre licence permet ${max} caisse(s) reliée(s). Révoquez-en une avant d'en réactiver une autre.` };
    }
    const r = db.reactivateLinkedRegister(code);
    if (r.success) log('update', 'station', `Caisse reliée ${code} réactivée`);
    return r;
  });
  guardedIpc.handle('station:renameRegister', (_e, code, name) => {
    const r = db.renameLinkedRegister(code, name);
    if (r?.success !== false) log('update', 'station', `Caisse reliée ${code} renommée « ${name} »`);
    return r;
  });
  guardedIpc.handle('station:revokeRegister', (_e, code) => {
    const r = db.revokeLinkedRegister(code);
    if (r.success) log('delete', 'station', `Caisse reliée ${code} révoquée`, null, null, { alert: true });
    return r;
  });
}

module.exports = { registerCommon, registerPrincipal };
