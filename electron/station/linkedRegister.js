/**
 * Démarrage d'une Caisse reliée : pas de base locale. Les actions de caisse de
 * l'interface partent vers le Poste principal ; seuls le thème et l'impression
 * du ticket restent sur ce poste (docs/adr/0003).
 */
const path = require('path');
const client = require('./client');
const { REGISTER_CHANNELS } = require('./policy');
const { createOfflineStore, REPLAY } = require('./offline');

// Tant que la file n'est pas vide, ces opérations s'y ajoutent : l'ordre est conservé
// (ouverture avant les ventes, ventes avant la clôture, numéros de ticket à la suite).
const QUEUED = new Set(['sales:create', 'cash:status', 'cash:open', 'cash:movement', 'cash:close']);

const SYNC_MS = 5000;
const PROMOS_MS = 60 * 1000;

function startLinkedRegister(ipcMain, { station, app, receipt }) {
  const pairing = station.getPairing();
  const version = app.getVersion();
  const principalId = pairing.principal.fingerprint.slice(0, 23);
  let lastSearch = 0;
  let currentUser = null; // caissier connecté, transmis au Poste principal
  // Hors ligne : copie locale et ventes en attente (electron/station/offline.js).
  const offline = createOfflineStore(path.join(app.getPath('userData'), 'offline'));
  let online = true;
  const sentIds = new Map(); // vente hors ligne envoyée → son numéro sur le Poste principal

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

  async function principal(channel, args) {
    try {
      return await client.rpc(pairing, version, channel, args, currentUser);
    } catch (err) {
      if (err.message !== 'PRINCIPAL_UNREACHABLE' || !(await relocate())) throw err;
      return client.rpc(pairing, version, channel, args, currentUser);
    }
  }

  async function remote(channel, args) {
    // Ventes en attente : les suivantes attendent leur tour, pour garder l'ordre des tickets.
    if (QUEUED.has(channel) && offline.pending() > 0) return offline.answer(channel, args).value;
    // Coupure déjà constatée : réponse locale immédiate, sans attendre le réseau à chaque
    // clic ; le retour du Poste principal est guetté en arrière-plan (sync).
    if (!online) {
      const local = offline.answer(channel, args);
      if (local.found) return local.value;
    }
    try {
      const result = await principal(channel, args);
      online = true;
      offline.remember(channel, args, result);
      if (channel === 'auth:login' && result?.success) offline.rememberLogin(args[0], args[1], result.user);
      return result;
    } catch (err) {
      if (err.message !== 'PRINCIPAL_UNREACHABLE') throw err;
      online = false;
      const local = offline.answer(channel, args);
      if (!local.found) throw err;
      return local.value;
    }
  }

  // Envoi des ventes faites hors ligne dès que le Poste principal répond, dans l'ordre.
  let syncing = false;
  let promosAt = 0;
  async function sync() {
    if (syncing) return;
    syncing = true;
    try {
      if (!offline.pending() && !online) {
        await client.rpc(pairing, version, 'station:dataVersion', [], currentUser).then(() => { online = true; }, () => {});
      }
      // Promotions du jour gardées à jour, pour les appliquer aussi hors ligne.
      if (online && Date.now() - promosAt > PROMOS_MS) {
        promosAt = Date.now();
        await remote('promotions:getActive', []).catch(() => {});
      }
      for (let e = offline.next(); e; e = offline.next()) {
        let r;
        try {
          r = await client.rpc(pairing, version, REPLAY[e.kind], [e.payload], currentUser);
        } catch (err) {
          if (err.message === 'PRINCIPAL_UNREACHABLE') online = false;
          break; // caisse révoquée, version différente… : on garde la file
        }
        online = true;
        if (r?.success) {
          if (e.kind === 'sale') sentIds.set(`offline-${e.uid}`, r.id);
          offline.done(e.uid);
        } else {
          offline.reject(e.uid, r?.error || 'Refusée par le Poste principal');
          console.error(`[Caisse reliée] Opération hors ligne (${e.kind}) refusée : ${r?.error}`);
        }
      }
    } finally {
      syncing = false;
    }
  }
  setInterval(sync, SYNC_MS).unref?.();

  ipcMain.handle('station:linkStatus', () => ({ online, pending: offline.pending() }));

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
    // --updated : mise à jour, pas réinstallation (pas de « Reprendre / Repartir de zéro »).
    spawn(dest, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore' }).unref();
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
  // Vente hors ligne : ticket construit localement tant qu'elle n'est pas envoyée.
  const receiptData = (saleId) => {
    if (sentIds.has(saleId)) return remote('receipt:data', [sentIds.get(saleId)]);
    if (String(saleId).startsWith('offline-')) return offline.receiptData(saleId);
    return remote('receipt:data', [saleId]);
  };
  ipcMain.handle('receipt:print', async (_e, saleId, opts) => {
    const data = await receiptData(saleId);
    if (!data) return { success: false, error: 'Vente introuvable' };
    return receipt.printReceipt(data.sale, data.items, data.ctx, opts);
  });
  // Ticket Z : imprimé sur l'imprimante de la caisse.
  ipcMain.handle('receipt:printZ', (_e, z, ctx) => receipt.printZ(z, ctx));
  ipcMain.handle('receipt:pdf', async (_e, saleId) => {
    const data = await receiptData(saleId);
    if (!data) return { success: false, error: 'Vente introuvable' };
    return receipt.exportReceiptPDF(data.sale, data.items, data.ctx);
  });

  console.log(`[Caisse reliée ${pairing.register?.code}] Poste principal : ${pairing.principal.name} (${pairing.principal.host})`);
}

module.exports = { startLinkedRegister };
