const { app, BrowserWindow, ipcMain, Menu, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const db = require('./database');
const pdf = require('./pdfGenerator');
const receipt = require('./receiptGenerator');
const backup = require('./backupManager');
const { createLicenseService } = require('./license/service');
const { createGuardedIpc } = require('./license/ipcGuard');
const { createStationConfig } = require('./station/config');

const isDev = !app.isPackaged;
let mainWindow = null;

// Développement : instance isolée (base, licence, réglages) dans un autre dossier,
// pour tester l'installation sans toucher aux données habituelles.
if (isDev && process.env.STOCKFLOW_USER_DATA) {
  app.setPath('userData', process.env.STOCKFLOW_USER_DATA);
}

// Installations de ce PC (docs/adr/0005) : chacune a son dossier, StockFlow
// n'ouvre que l'active. Fait avant tout le reste (base, licence, rôle du poste).
const { createInstallations } = require('./installations');
const installations = createInstallations(app.getPath('userData'));
if (installations.performPendingWipe()) console.log('[StockFlow] Toutes les données ont été effacées : nouvelle installation');
app.setPath('userData', installations.activeDir());

// Réinstallation manuelle : l'installateur laisse « installed.stamp » à côté de l'exe
// (pas lors d'une mise à jour automatique). Une caisse demande alors
// « Reprendre » ou « Repartir de zéro ».
function readInstallStamp() {
  if (isDev) return process.env.STOCKFLOW_INSTALL_STAMP || null;
  try { return fs.statSync(path.join(path.dirname(process.execPath), 'installed.stamp')).mtime.toISOString(); } catch { return null; }
}
const installStamp = readInstallStamp();
const reinstallPrompt = installations.reinstallPrompt(installStamp);
if (!reinstallPrompt) installations.acknowledgeInstall(installStamp);

// Identité Windows (regroupement + icône dans la barre des tâches). Doit
// correspondre à l'appId défini dans package.json > build.
const APP_USER_MODEL_ID = 'com.stockflow.app';
if (process.platform === 'win32') {
  app.setAppUserModelId(APP_USER_MODEL_ID);
}

// Windows exige un .ico multi-résolution (16→256 px) : un .ico mono-taille
// fait retomber la barre des tâches sur l'icône Electron par défaut.
function resolveIcon() {
  const packagedIco = path.join(process.resourcesPath, 'icon.ico');
  const devIco = path.join(__dirname, '..', 'build', 'icon.ico');
  const fallbackPng = path.join(__dirname, '..', 'build', 'icon.png');
  if (process.platform === 'win32') {
    if (fs.existsSync(packagedIco)) return packagedIco;
    if (fs.existsSync(devIco)) return devIco;
  }
  return fallbackPng;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400, height: 900, minWidth: 1100, minHeight: 750,
    title: 'StockFlow', backgroundColor: '#0c1017', show: false,
    icon: resolveIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false,
      // Outils de développement coupés dans l'exe : ils permettraient d'appeler
      // le moteur directement.
      devTools: isDev,
    },
  });
  mainWindow.maximize();
  if (isDev) { mainWindow.loadURL('http://localhost:3500'); }
  else { mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html')); }
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });
}

// extra : objet concerné, détails (avant / après…) et « à surveiller » (Journal).
function log(action, category, details, userId, username, extra) {
  db.logActivity(action, category, details, userId, username, extra);
}

// ── Poste unique / Poste principal : moteur et base locaux ──────────────────
async function startLocalEngine(station) {
  await db.initialize();
  // Auto-backup local : une seule fois par jour maximum
  const lastBackups = backup.listAutoBackups();
  const lastBackup  = lastBackups.backups?.[0];
  const hoursSinceLast = lastBackup
    ? (Date.now() - new Date(lastBackup.date).getTime()) / 3_600_000
    : Infinity;
  if (hoursSinceLast >= 24) {
    backup.autoBackup(db.getDbPath());
  }
  db.checkLowStock();
  // Journal d'activité de plus d'un an : archivé en CSV (dossier « archives »).
  try {
    const archived = db.archiveOldActivity(require('path').join(app.getPath('userData'), 'archives'));
    if (archived) console.log(`[StockFlow] Journal : ${archived} entrées de plus d'un an archivées`);
  } catch (err) { console.error('[StockFlow] Archivage du journal :', err.message); }

  // Tests de chaque niveau de licence en développement : clé publique de test
  // (fichier PEM). Ignorée par l'exe installé, qui n'accepte que la clé OVOSO.
  const licensePublicKey = isDev && process.env.STOCKFLOW_TEST_LICENSE_KEY
    ? require('fs').readFileSync(process.env.STOCKFLOW_TEST_LICENSE_KEY, 'utf8')
    : undefined;
  const licenseService = createLicenseService({
    userDataDir: app.getPath('userData'),
    getSetting: (k) => db.getSetting(k),
    setSetting: (k, v) => db.setSetting(k, v),
    publicKey: licensePublicKey,
  });
  // Tous les canaux métier passent par ce garde : sans licence valide, ils refusent.
  // Temps réel : chaque modification réussie (sur ce poste ou une Caisse reliée)
  // incrémente la version des données et prévient les fenêtres ouvertes.
  let dataVersion = 0;
  const guardedIpc = createGuardedIpc(ipcMain, licenseService, {
    getDefaultStoreId: () => db.getDefaultStore()?.id ?? null,
    onMutation: () => {
      dataVersion += 1;
      for (const w of BrowserWindow.getAllWindows()) w.webContents.send('data:changed', dataVersion);
    },
  });
  guardedIpc.handle('station:dataVersion', () => dataVersion);
  require('./handlers/license')(guardedIpc, licenseService, () => guardedIpc.invalidate());
  const mailer = require('./mail/mailer').createMailer({ isDev, appVersion: app.getVersion() });
  require('./handlers/recovery')(guardedIpc, db, log, mailer);

  require('./handlers/auth')(guardedIpc, db, log, () => guardedIpc.status());
  require('./handlers/products')(guardedIpc, db, log);
  require('./handlers/inventory')(guardedIpc, db, log);
  require('./handlers/clients')(guardedIpc, db, log);
  require('./handlers/suppliers')(guardedIpc, db, log);
  require('./handlers/purchases')(guardedIpc, db, log);
  require('./handlers/sales')(guardedIpc, db, log);
  require('./handlers/cash')(guardedIpc, db, log, receipt);
  require('./handlers/returns')(guardedIpc, db, log);
  require('./handlers/dashboard')(guardedIpc, db, log);
  require('./handlers/stores')(guardedIpc, db, log);
  require('./handlers/settings')(guardedIpc, db, log);
  require('./handlers/company')(guardedIpc, db, log);
  require('./handlers/register')(guardedIpc, db, log);
  require('./handlers/activity')(guardedIpc, db, log);
  require('./handlers/promotions')(guardedIpc, db, log);
  require('./handlers/exports')(guardedIpc, db, log, pdf, receipt);
  require('./handlers/backup')(guardedIpc, db, log, backup);
  require('./handlers/notifications')(guardedIpc, db, log);
  require('./handlers/reports')(guardedIpc);
  require('./handlers/drive')(guardedIpc, db);
  // Poste principal : mise à disposition du moteur pour les Caisses reliées.
  require('./handlers/station').registerPrincipal(guardedIpc, { db, log, station, app, licenseService });
  require('./handlers/installation').registerLocal(ipcMain, { app, db, installations });

  // Auto-backup Drive au démarrage (délai 8s pour laisser l'app charger)
  setTimeout(() => {
    if (!guardedIpc.hasFeature('driveBackup')) return;
    const driveManager = require('./driveManager');
    driveManager.checkAutoBackup(
      db.getDbPath(),
      k => db.getSetting(k),
      (k, v) => db.setSetting(k, v),
    ).catch(() => {});
  }, 8000);
}

app.whenReady().then(async () => {
  // Rôle du poste (docs/adr/0003). Une installation existante est un Poste unique ;
  // une installation neuve choisit son rôle au premier écran.
  const station = createStationConfig({ userDataDir: app.getPath('userData'), safeStorage });
  if (!station.getRole() && !station.isRoleChoicePending() && fs.existsSync(path.join(app.getPath('userData'), 'stockflow.db'))) {
    station.setRole('single');
  }
  require('./handlers/station').registerCommon(ipcMain, { station, app });
  require('./handlers/printer')(ipcMain, { station, receipt });
  require('./handlers/installation').registerCommon(ipcMain, { app, installations, station, installStamp, reinstallPrompt });

  if (station.getRole() === 'register' && station.getPairing()) {
    require('./station/linkedRegister').startLinkedRegister(ipcMain, { station, app, receipt });
  } else {
    await startLocalEngine(station);
  }

  // Pas de menu Electron par défaut (File/Edit/View…) dans l'exe.
  if (!isDev) Menu.setApplicationMenu(null);

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Flush any pending debounced save before the process exits
app.on('before-quit', () => { if (db.isReady()) db.saveNow(); });
