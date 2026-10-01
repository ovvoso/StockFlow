/**
 * Démarrage d'une Caisse reliée : pas de base locale. Les actions de caisse de
 * l'interface partent vers le Poste principal ; seuls le thème et l'impression
 * du ticket restent sur ce poste (docs/adr/0003).
 */
const client = require('./client');
const { REGISTER_CHANNELS } = require('./policy');

function startLinkedRegister(ipcMain, { station, app, receipt }) {
  const pairing = station.getPairing();
  const version = app.getVersion();
  const principalId = pairing.principal.fingerprint.slice(0, 23);
  let lastSearch = 0;
  let currentUser = null; // caissier connecté, transmis au Poste principal

  /**
   * Poste principal injoignable : il a peut-être changé d'adresse (box redémarrée,
   * reconnexion au wifi). On le recherche par son identifiant et on réessaie.
   */
  async function relocate() {
    if (Date.now() - lastSearch < 10000) return false;
    lastSearch = Date.now();
    const found = (await client.discover(2000)).find((p) => p.id === principalId);
    if (!found || found.host === pairing.principal.host) return false;
    console.log(`[Caisse reliée] Poste principal retrouvé à ${found.host} (avant : ${pairing.principal.host})`);
    pairing.principal.host = found.host;
    station.updatePrincipalHost(found.host);
    return true;
  }

  async function remote(channel, args) {
    try {
      return await client.rpc(pairing, version, channel, args, currentUser);
    } catch (err) {
      if (err.message !== 'PRINCIPAL_UNREACHABLE' || !(await relocate())) throw err;
      return client.rpc(pairing, version, channel, args, currentUser);
    }
  }

  ipcMain.handle('station:setCurrentUser', (_e, username) => { currentUser = username || null; });

  // Mise à jour depuis le Poste principal (version différente) : téléchargée,
  // vérifiée, installée en silence, puis StockFlow redémarre dans la nouvelle version.
  ipcMain.handle('station:updateInfo', async () => {
    try {
      const info = await client.updateInfo(pairing);
      return { currentVersion: version, update: info };
    } catch {
      return { currentVersion: version, update: null };
    }
  });
  ipcMain.handle('station:installUpdate', async (e) => {
    const info = await client.updateInfo(pairing);
    if (!info) return { success: false, error: 'Aucune mise à jour déposée sur le Poste principal.' };
    const dest = require('path').join(require('os').tmpdir(), `StockFlow-Setup-${info.version}.exe`);
    try {
      await client.downloadUpdate(pairing, dest, info, (p) => e.sender.send('station:updateProgress', p));
    } catch (err) {
      return { success: false, error: err.message };
    }
    const { spawn } = require('child_process');
    spawn(dest, ['/S', '--force-run'], { detached: true, stdio: 'ignore' }).unref();
    setTimeout(() => app.quit(), 500);
    return { success: true };
  });

  const LOCAL = new Set(['settings:get', 'receipt:data']);
  for (const channel of REGISTER_CHANNELS) {
    if (LOCAL.has(channel)) continue;
    ipcMain.handle(channel, (_e, ...args) => remote(channel, args));
  }

  // Le thème est propre au poste ; les autres réglages viennent du Poste principal.
  ipcMain.handle('settings:get', (_e, key) => (key === 'theme' ? station.getLocal('theme') : remote('settings:get', [key])));
  ipcMain.handle('settings:set', (_e, key, value) => {
    if (key !== 'theme') throw new Error('NOT_ALLOWED');
    station.setLocal('theme', value);
  });

  // Ticket : données demandées au Poste principal, impression sur l'imprimante de la caisse.
  ipcMain.handle('receipt:print', async (_e, saleId) => {
    const data = await remote('receipt:data', [saleId]);
    if (!data) return { success: false, error: 'Vente introuvable' };
    return receipt.printReceipt(data.sale, data.items, data.ctx);
  });
  // Ticket Z : imprimé sur l'imprimante de la caisse.
  ipcMain.handle('receipt:printZ', (_e, z, ctx) => receipt.printZ(z, ctx));
  ipcMain.handle('receipt:pdf', async (_e, saleId) => {
    const data = await remote('receipt:data', [saleId]);
    if (!data) return { success: false, error: 'Vente introuvable' };
    return receipt.exportReceiptPDF(data.sale, data.items, data.ctx);
  });

  console.log(`[Caisse reliée ${pairing.register?.code}] Poste principal : ${pairing.principal.name} (${pairing.principal.host})`);
}

module.exports = { startLinkedRegister };
