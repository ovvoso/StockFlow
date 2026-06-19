const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const db = require('./database');
const pdf = require('./pdfGenerator');
const receipt = require('./receiptGenerator');
const backup = require('./backupManager');

const isDev = !app.isPackaged;
let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400, height: 900, minWidth: 1100, minHeight: 750,
    title: 'StockFlow', backgroundColor: '#0c1017', show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false,
    },
  });
  mainWindow.maximize();
  if (isDev) { mainWindow.loadURL('http://localhost:3000'); }
  else { mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html')); }
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });
}

function log(action, category, details, userId, username) {
  db.logActivity(action, category, details, userId, username);
}

app.whenReady().then(async () => {
  await db.initialize();
  backup.autoBackup(db.getDbPath());
  db.checkLowStock();

  require('./handlers/auth')(ipcMain, db, log);
  require('./handlers/products')(ipcMain, db, log);
  require('./handlers/clients')(ipcMain, db, log);
  require('./handlers/suppliers')(ipcMain, db, log);
  require('./handlers/purchases')(ipcMain, db, log);
  require('./handlers/sales')(ipcMain, db, log);
  require('./handlers/returns')(ipcMain, db, log);
  require('./handlers/dashboard')(ipcMain, db, log);
  require('./handlers/stores')(ipcMain, db, log);
  require('./handlers/settings')(ipcMain, db, log);
  require('./handlers/activity')(ipcMain, db, log);
  require('./handlers/promotions')(ipcMain, db, log);
  require('./handlers/exports')(ipcMain, db, log, pdf, receipt);
  require('./handlers/backup')(ipcMain, db, log, backup);
  require('./handlers/notifications')(ipcMain, db, log);

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Flush any pending debounced save before the process exits
app.on('before-quit', () => db.saveNow());
