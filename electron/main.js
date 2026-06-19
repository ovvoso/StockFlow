// ============================================================
//  StockFlow v2 — Processus Principal Electron
//  Avec journal d'activité automatique
// ============================================================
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

app.whenReady().then(async () => {
  await db.initialize();
  backup.autoBackup(db.getDbPath());
  db.checkLowStock();
  registerHandlers();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ── Helper: log avec user info ──────────────────────────────
function log(action, category, details, userId, username) {
  db.logActivity(action, category, details, userId, username);
}

function registerHandlers() {
  // ── SETUP ─────────────────────────────────────────────────
  ipcMain.handle('setup:needsSetup', () => db.needsSetup());
  ipcMain.handle('setup:createSuperAdmin', (_e, u, p) => {
    const r = db.createSuperAdmin(u, p);
    if (r.success) log('create', 'auth', `Super Admin "${u}" créé (setup initial)`, r.id, u);
    return r;
  });

  // ── AUTH ───────────────────────────────────────────────────
  ipcMain.handle('auth:login', (_e, u, p) => {
    const r = db.login(u, p);
    if (r.success) log('login', 'auth', `Connexion de "${r.user.username}"`, r.user.id, r.user.username);
    else log('login_fail', 'auth', `Tentative échouée pour "${u}"`);
    return r;
  });
  ipcMain.handle('auth:createUser', (_e, u, p, r) => {
    const res = db.createUser(u, p, r);
    if (res.success) log('create', 'user', `Compte "${u}" créé (rôle: ${r})`);
    return res;
  });
  ipcMain.handle('auth:getUsers', () => db.getAllUsers());
  ipcMain.handle('auth:deleteUser', (_e, id) => {
    const users = db.getAllUsers();
    const u = users.find(x => x.id === id);
    const res = db.deleteUser(id);
    if (res.success) log('delete', 'user', `Compte "${u?.username}" supprimé`);
    return res;
  });
  ipcMain.handle('auth:toggleActive', (_e, id) => {
    const res = db.toggleUserActive(id);
    if (res.success) {
      const users = db.getAllUsers();
      const u = users.find(x => x.id === id);
      log('update', 'user', `Compte "${u?.username}" ${res.active ? 'activé' : 'désactivé'}`);
    }
    return res;
  });
  ipcMain.handle('auth:changePassword', (_e, id, p) => {
    const users = db.getAllUsers();
    const u = users.find(x => x.id === id);
    const res = db.changePassword(id, p);
    if (res.success) log('update', 'user', `Mot de passe changé pour "${u?.username}"`);
    return res;
  });

  // ── PRODUCTS ──────────────────────────────────────────────
  ipcMain.handle('products:getAll', () => db.getAllProducts());
  ipcMain.handle('products:create', (_e, d) => {
    const r = db.createProduct(d);
    if (r.success) log('create', 'product', `Produit "${d.name}" ajouté (qté: ${d.quantity || 0}, prix: ${d.price || 0})`);
    return r;
  });
  ipcMain.handle('products:update', (_e, id, d) => {
    const p = db.getProductById(id);
    const r = db.updateProduct(id, d);
    if (r.success) { log('update', 'product', `Produit "${p?.name || id}" modifié`); db.checkLowStock(); }
    return r;
  });
  ipcMain.handle('products:delete', (_e, id) => {
    const p = db.getProductById(id);
    const r = db.deleteProduct(id);
    if (r.success) log('delete', 'product', `Produit "${p?.name || id}" supprimé`);
    return r;
  });
  ipcMain.handle('products:getByBarcode', (_e, barcode) => db.getProductByBarcode(barcode));

  // ── CATEGORIES ────────────────────────────────────────────
  ipcMain.handle('categories:getAll', () => db.getAllCategories());
  ipcMain.handle('categories:create', (_e, d) => {
    const r = db.createCategory(d);
    if (r.success) log('create', 'category', `Catégorie "${d.name}" créée`);
    return r;
  });
  ipcMain.handle('categories:update', (_e, id, d) => {
    const r = db.updateCategory(id, d);
    if (r.success) log('update', 'category', `Catégorie "${d.name}" modifiée`);
    return r;
  });
  ipcMain.handle('categories:delete', (_e, id) => {
    const cats = db.getAllCategories();
    const c = cats.find(x => x.id === id);
    const r = db.deleteCategory(id);
    if (r.success) log('delete', 'category', `Catégorie "${c?.name || id}" supprimée`);
    return r;
  });

  // ── CLIENTS ───────────────────────────────────────────────
  ipcMain.handle('clients:getAll', () => db.getAllClients());
  ipcMain.handle('clients:create', (_e, d) => {
    const r = db.createClient(d);
    if (r.success) log('create', 'client', `Client "${d.name}" ajouté`);
    return r;
  });
  ipcMain.handle('clients:update', (_e, id, d) => {
    const r = db.updateClient(id, d);
    if (r.success) log('update', 'client', `Client "${d.name}" modifié`);
    return r;
  });
  ipcMain.handle('clients:delete', (_e, id) => {
    const c = db.getClientById(id);
    const r = db.deleteClient(id);
    if (r.success) log('delete', 'client', `Client "${c?.name || id}" supprimé`);
    return r;
  });

  // ── SUPPLIERS ─────────────────────────────────────────────
  ipcMain.handle('suppliers:getAll', () => db.getAllSuppliers());
  ipcMain.handle('suppliers:create', (_e, d) => {
    const r = db.createSupplier(d);
    if (r.success) log('create', 'supplier', `Fournisseur "${d.name}" ajouté`);
    return r;
  });
  ipcMain.handle('suppliers:update', (_e, id, d) => {
    const r = db.updateSupplier(id, d);
    if (r.success) log('update', 'supplier', `Fournisseur "${d.name}" modifié`);
    return r;
  });
  ipcMain.handle('suppliers:delete', (_e, id) => {
    const s = db.getSupplierById(id);
    const r = db.deleteSupplier(id);
    if (r.success) log('delete', 'supplier', `Fournisseur "${s?.name || id}" supprimé`);
    return r;
  });

  // ── PURCHASES ─────────────────────────────────────────────
  ipcMain.handle('purchases:getAll', (_e, f) => db.getPurchases(f));
  ipcMain.handle('purchases:getItems', (_e, id) => db.getPurchaseItems(id));
  ipcMain.handle('purchases:create', (_e, d) => {
    const r = db.createPurchase(d);
    if (r.success) {
      const n = d.items?.length || 0;
      log('create', 'purchase', `Achat #${r.id} — ${n} produit(s) — ${Number(r.total).toLocaleString('fr-FR')} F`, d.created_by);
    }
    return r;
  });
  ipcMain.handle('purchases:delete', (_e, id) => {
    const r = db.deletePurchase(id);
    if (r.success) { log('delete', 'purchase', `Achat #${id} annulé — stocks décrémentés`); db.checkLowStock(); }
    return r;
  });

  // ── SALES ─────────────────────────────────────────────────
  ipcMain.handle('sales:getAll', (_e, f) => db.getSales(f));
  ipcMain.handle('sales:getById', (_e, id) => db.getSaleById(id));
  ipcMain.handle('sales:getItems', (_e, id) => db.getSaleItems(id));
  ipcMain.handle('sales:create', (_e, d) => {
    const r = db.createSale(d);
    if (r.success) {
      const n = d.items?.length || 0;
      log('create', 'sale', `Vente #${r.id} — ${n} produit(s) — ${Number(r.total).toLocaleString('fr-FR')} F`, d.created_by);
      // Vérifier le stock après la vente
      db.checkLowStock();
    }
    return r;
  });
  ipcMain.handle('sales:delete', (_e, id) => {
    const r = db.deleteSale(id);
    if (r.success) log('delete', 'sale', `Vente #${id} annulée — stocks restaurés`);
    return r;
  });

  // ── RETURNS (Retours & Avoirs) ────────────────────────────
  ipcMain.handle('returns:getAll', (_e, f) => db.getReturns(f));
  ipcMain.handle('returns:getItems', (_e, id) => db.getReturnItems(id));
  ipcMain.handle('returns:getBySale', (_e, saleId) => db.getReturnsBySale(saleId));
  ipcMain.handle('returns:create', (_e, d) => {
    const r = db.createReturn(d);
    if (r.success) {
      const n = d.items?.length || 0;
      log('create', 'return', `Retour #${r.id} sur vente #${d.sale_id} — ${n} produit(s) — ${Number(r.total).toLocaleString('fr-FR')} F avoir`, d.created_by);
    }
    return r;
  });
  ipcMain.handle('returns:delete', (_e, id) => {
    const r = db.deleteReturn(id);
    if (r.success) log('delete', 'return', `Retour #${id} annulé — stocks décrémentés`);
    return r;
  });
  ipcMain.handle('returns:clientCredit', (_e, clientId) => db.getClientCredit(clientId));

  // ── DASHBOARD ─────────────────────────────────────────────
  ipcMain.handle('dashboard:get', (_e, storeId) => db.getDashboard(storeId));

  // ── STORES (Multi-boutiques) ──────────────────────────────
  ipcMain.handle('stores:getAll', () => db.getAllStores());
  ipcMain.handle('stores:getDefault', () => db.getDefaultStore());
  ipcMain.handle('stores:create', (_e, d) => {
    const r = db.createStore(d);
    if (r.success) log('create', 'store', `Boutique "${d.name}" créée`);
    return r;
  });
  ipcMain.handle('stores:update', (_e, id, d) => {
    const r = db.updateStore(id, d);
    if (r.success) log('update', 'store', `Boutique #${id} modifiée`);
    return r;
  });
  ipcMain.handle('stores:delete', (_e, id) => {
    const r = db.deleteStore(id);
    if (r.success) log('delete', 'store', `Boutique #${id} supprimée`);
    return r;
  });
  ipcMain.handle('stores:setDefault', (_e, id) => {
    const r = db.setDefaultStore(id);
    if (r.success) log('update', 'store', `Boutique #${id} définie comme par défaut`);
    return r;
  });

  // ── SETTINGS ──────────────────────────────────────────────
  ipcMain.handle('settings:get', (_e, k) => db.getSetting(k));
  ipcMain.handle('settings:set', (_e, k, v) => db.setSetting(k, v));

  // ── SEED ──────────────────────────────────────────────────
  ipcMain.handle('app:seed', () => {
    const r = db.seedDemoData();
    if (r.success) log('create', 'system', 'Données de démonstration chargées');
    return r;
  });

  // ── ACTIVITY LOG ──────────────────────────────────────────
  ipcMain.handle('activity:log', (_e, action, category, details, userId, username) => {
    db.logActivity(action, category, details, userId, username);
  });
  ipcMain.handle('activity:getLog', (_e, filters) => db.getActivityLog(filters));
  ipcMain.handle('activity:getStats', () => db.getActivityStats());
  ipcMain.handle('activity:clear', (_e, beforeDate) => {
    const r = db.clearActivityLog(beforeDate);
    if (r.success) log('delete', 'system', beforeDate ? `Journal purgé avant ${beforeDate}` : 'Journal entièrement vidé');
    return r;
  });

  // ── PROMOTIONS ────────────────────────────────────────────
  ipcMain.handle('promotions:getAll', () => db.getAllPromotions());
  ipcMain.handle('promotions:getActive', () => db.getActivePromotions());
  ipcMain.handle('promotions:getForProduct', (_e, pid) => db.getPromotionForProduct(pid));
  ipcMain.handle('promotions:create', (_e, d) => {
    const r = db.createPromotion(d);
    if (r.success) log('create', 'promotion', `Promotion "${d.name}" créée (${d.type === 'percent' ? d.value + '%' : d.value + ' F'} — ${d.scope})`);
    return r;
  });
  ipcMain.handle('promotions:update', (_e, id, d) => {
    const r = db.updatePromotion(id, d);
    if (r.success) log('update', 'promotion', `Promotion #${id} modifiée`);
    return r;
  });
  ipcMain.handle('promotions:delete', (_e, id) => {
    const r = db.deletePromotion(id);
    if (r.success) log('delete', 'promotion', `Promotion #${id} supprimée`);
    return r;
  });
  ipcMain.handle('promotions:toggle', (_e, id) => {
    const r = db.togglePromotion(id);
    if (r.success) log('update', 'promotion', `Promotion #${id} ${r.active ? 'activée' : 'désactivée'}`);
    return r;
  });

  // ── PDF EXPORTS ───────────────────────────────────────────
  ipcMain.handle('pdf:products', async () => {
    log('export', 'product', 'Export PDF des produits');
    const data = db.getProductsForExport();
    const html = pdf.buildProductsPDF(data);
    return pdf.generatePDF(html, `StockFlow_Produits_${new Date().toISOString().slice(0,10)}.pdf`);
  });
  ipcMain.handle('pdf:clients', async () => {
    log('export', 'client', 'Export PDF des clients');
    const data = db.getClientsForExport();
    const html = pdf.buildClientsPDF(data);
    return pdf.generatePDF(html, `StockFlow_Clients_${new Date().toISOString().slice(0,10)}.pdf`);
  });
  ipcMain.handle('pdf:sales', async (_e, filters) => {
    log('export', 'sale', 'Export PDF des ventes');
    const data = db.getSalesForExport(filters);
    let label = 'Toutes les ventes';
    if (filters?.period === 'day' && filters?.date) label = `Ventes du ${filters.date}`;
    if (filters?.period === 'month' && filters?.month) label = `Ventes de ${filters.month}`;
    const html = pdf.buildSalesPDF(data, label);
    return pdf.generatePDF(html, `StockFlow_Ventes_${new Date().toISOString().slice(0,10)}.pdf`);
  });
  ipcMain.handle('pdf:purchases', async (_e, filters) => {
    log('export', 'purchase', 'Export PDF des achats');
    const data = db.getPurchasesForExport(filters);
    let label = 'Tous les achats';
    if (filters?.period === 'day' && filters?.date) label = `Achats du ${filters.date}`;
    if (filters?.period === 'month' && filters?.month) label = `Achats de ${filters.month}`;
    const html = pdf.buildPurchasesPDF(data, label);
    return pdf.generatePDF(html, `StockFlow_Achats_${new Date().toISOString().slice(0,10)}.pdf`);
  });
  ipcMain.handle('pdf:barcodeLabels', async (_e, productIds) => {
    log('export', 'product', `Export étiquettes codes-barres (${productIds.length} produits)`);
    const products = db.getAllProducts().filter(p => productIds.includes(p.id) && p.barcode);
    const html = pdf.buildBarcodeLabelsPDF(products);
    return pdf.generatePDF(html, `StockFlow_Etiquettes_${new Date().toISOString().slice(0,10)}.pdf`);
  });

  // ── REÇU / TICKET DE CAISSE ───────────────────────────────
  function getStoreInfo() {
    return {
      store_name: db.getSetting('store_name'), store_address: db.getSetting('store_address'),
      store_phone: db.getSetting('store_phone'), store_thanks: db.getSetting('store_thanks'),
    };
  }
  ipcMain.handle('receipt:print', async (_e, saleId) => {
    const sale = db.getSaleById(saleId);
    if (!sale) return { success: false, error: 'Vente introuvable' };
    return receipt.printReceipt(sale, db.getSaleItems(saleId), getStoreInfo());
  });
  ipcMain.handle('receipt:pdf', async (_e, saleId) => {
    const sale = db.getSaleById(saleId);
    if (!sale) return { success: false, error: 'Vente introuvable' };
    return receipt.exportReceiptPDF(sale, db.getSaleItems(saleId), getStoreInfo());
  });

  // ── STORE INFO ────────────────────────────────────────────
  ipcMain.handle('store:getInfo', () => getStoreInfo());
  ipcMain.handle('store:setInfo', (_e, info) => {
    for (const [k, v] of Object.entries(info)) { if (v !== undefined) db.setSetting(k, v); }
    log('update', 'settings', 'Paramètres boutique mis à jour');
    return { success: true };
  });

  // ── BACKUP / RESTORE ──────────────────────────────────────
  ipcMain.handle('backup:info', () => backup.getDbInfo(db.getDbPath()));
  ipcMain.handle('backup:save', async () => {
    const r = await backup.backupToFile(db.getDbPath());
    if (r.success) log('export', 'system', `Sauvegarde manuelle créée (${r.size})`);
    return r;
  });
  ipcMain.handle('backup:auto', () => backup.autoBackup(db.getDbPath()));
  ipcMain.handle('backup:list', () => backup.listAutoBackups());
  ipcMain.handle('backup:restore', async () => {
    const r = await backup.restoreFromFile(db.getDbPath(), () => db.reloadDb());
    if (r.success) log('update', 'system', `Base restaurée depuis "${r.source}"`);
    return r;
  });
  ipcMain.handle('backup:restoreAuto', async (_e, bp) => {
    const r = await backup.restoreFromAutoBackup(bp, db.getDbPath(), () => db.reloadDb());
    if (r.success) log('update', 'system', `Base restaurée depuis "${r.source}"`);
    return r;
  });
  ipcMain.handle('backup:delete', (_e, bp) => backup.deleteBackup(bp));

  // ── NOTIFICATIONS ─────────────────────────────────────────
  ipcMain.handle('notifications:check', () => db.checkLowStock());
  ipcMain.handle('notifications:getAll', (_e, opts) => db.getNotifications(opts));
  ipcMain.handle('notifications:markRead', (_e, id) => db.markNotificationRead(id));
  ipcMain.handle('notifications:markAllRead', () => db.markAllNotificationsRead());
  ipcMain.handle('notifications:dismiss', (_e, id) => db.dismissNotification(id));
  ipcMain.handle('notifications:clearRead', () => db.clearReadNotifications());
}
