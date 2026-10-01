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
  const remote = (channel, args) => client.rpc(pairing, version, channel, args);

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
  ipcMain.handle('receipt:pdf', async (_e, saleId) => {
    const data = await remote('receipt:data', [saleId]);
    if (!data) return { success: false, error: 'Vente introuvable' };
    return receipt.exportReceiptPDF(data.sale, data.items, data.ctx);
  });

  console.log(`[Caisse reliée ${pairing.register?.code}] Poste principal : ${pairing.principal.name} (${pairing.principal.host})`);
}

module.exports = { startLinkedRegister };
