// Installations de ce PC (docs/adr/0005) : repartir de zéro (une caisse, une fois),
// reprendre après une réinstallation, et tout effacer (Super Admin).
const fs = require('fs');
const path = require('path');

const KIND_LABELS = { sale: 'Vente', open: 'Ouverture de caisse', movement: "Mouvement d'espèces", close: 'Clôture' };
const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

/** Opérations hors ligne jamais envoyées : fichier CSV à ressaisir sur le Poste principal. */
function pendingCsv(outbox) {
  const rows = outbox.map((e) => {
    const p = e.payload || {};
    const what = e.kind === 'sale'
      ? (e.items || p.items || []).map((i) => `${i.product_name || `produit ${i.product_id}`} x${i.quantity}`).join(', ')
      : (p.reason || '');
    const amount = e.kind === 'sale' ? e.total : (p.openingFloat ?? p.amount ?? p.countedCash ?? '');
    return [p.date || p.at, KIND_LABELS[e.kind] || e.kind, p.ticket_seq || '', amount, p.payment_method || '', what].map(cell).join(';');
  });
  return `﻿Date (UTC);Opération;N° ticket;Montant;Paiement;Détail\n${rows.join('\n')}\n`;
}

function relaunch(app) {
  app.relaunch();
  app.exit(0);
}

/** Tous les rôles, y compris une Caisse reliée hors ligne : sans licence ni base. */
function registerCommon(ipcMain, { app, installations, station, installStamp, reinstallPrompt }) {
  let promptPending = reinstallPrompt;

  ipcMain.handle('installation:info', () => ({
    current: installations.current(),
    previous: installations.previous(),
    canStartFresh: installations.canStartFresh(),
    reinstallPrompt: promptPending,
  }));

  // Réinstallation : on garde la caisse telle qu'elle était.
  ipcMain.handle('installation:resume', () => {
    installations.acknowledgeInstall(installStamp);
    promptPending = false;
    return { success: true };
  });

  // Une caisse repart de zéro (une seule fois) : nouvelle installation vide, l'ancienne reste de côté.
  ipcMain.handle('installation:startFresh', async (e, { force = false } = {}) => {
    if (!installations.canStartFresh()) {
      return { success: false, error: 'Ce poste a déjà changé de rôle une fois. Contactez le support OVOSO TECH.' };
    }
    const dir = installations.activeDir();
    let outbox = [];
    try { outbox = JSON.parse(fs.readFileSync(path.join(dir, 'offline', 'outbox.json'), 'utf8')); } catch { /* aucune */ }
    if (outbox.length && !force) return { success: false, code: 'PENDING_SALES', count: outbox.length };
    if (outbox.length) {
      // Forcé par un Admin : les opérations non envoyées sont exportées pour être ressaisies.
      const { dialog, BrowserWindow } = require('electron');
      const pick = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender), {
        title: 'Opérations non envoyées au Poste principal',
        defaultPath: `stockflow-operations-non-envoyees-${new Date().toISOString().slice(0, 10)}.csv`,
        filters: [{ name: 'CSV (Excel)', extensions: ['csv'] }],
      });
      if (pick.canceled || !pick.filePath) return { success: false, canceled: true };
      fs.writeFileSync(pick.filePath, pendingCsv(outbox), 'utf8');
    }

    // Le Poste principal libère la place de cette caisse (s'il est joignable).
    const pairing = station.getPairing();
    if (pairing) {
      const client = require('../station/client');
      await Promise.race([
        client.rpc(pairing, app.getVersion(), 'station:leave', []).catch(() => null),
        new Promise((r) => setTimeout(r, 4000)),
      ]);
    }
    installations.startFresh();
    installations.acknowledgeInstall(installStamp);
    setTimeout(() => relaunch(app), 300);
    return { success: true };
  });
}

/** Poste unique ou principal : effacement complet, avec sauvegarde facultative. */
function registerLocal(ipcMain, { app, db, installations }) {
  ipcMain.handle('installation:pickBackupDir', async (e) => {
    const { dialog, BrowserWindow } = require('electron');
    const pick = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
      title: 'Où enregistrer la sauvegarde avant effacement ?',
      properties: ['openDirectory', 'createDirectory'],
    });
    return pick.canceled ? null : pick.filePaths[0];
  });

  ipcMain.handle('installation:wipe', async (_e, { username, password, confirmName, backupDir }) => {
    const auth = db.login(String(username || ''), String(password || ''));
    if (!auth.success || auth.user.role !== 'superadmin') return { success: false, error: 'Identifiants du Super Admin incorrects.' };
    const company = String(db.getCompany()?.name || '').trim().toLowerCase();
    if (!company || String(confirmName || '').trim().toLowerCase() !== company) {
      return { success: false, error: "Le nom saisi ne correspond pas au nom de l'entreprise." };
    }
    if (backupDir) {
      db.saveNow();
      const target = path.join(backupDir, `StockFlow-sauvegarde-avant-effacement-${new Date().toISOString().slice(0, 10)}`);
      try {
        for (const f of installations.businessFiles()) {
          fs.cpSync(f.path, path.join(target, f.installation, f.name), { recursive: true });
        }
      } catch (err) {
        return { success: false, error: `Sauvegarde impossible : ${err.message}. Rien n'a été effacé.` };
      }
    }
    installations.requestWipe();
    db.closeDb();
    setTimeout(() => relaunch(app), 300);
    return { success: true };
  });
}

module.exports = { registerCommon, registerLocal, pendingCsv };
