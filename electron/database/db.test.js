// Tests du moteur de base de données (better-sqlite3).
// Lancés dans le Node d'Electron : npm run test:db
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

// Le module de base lit app.getPath('userData') : on le dirige vers un dossier temporaire.
let userData;
const realLoad = Module._load;
Module._load = function load(request, ...rest) {
  if (request === 'electron') return { app: { getPath: () => userData } };
  return realLoad.call(this, request, ...rest);
};

function freshDir() {
  userData = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-db-'));
  return userData;
}

function freshDb() {
  // Nouvelle instance des modules pour chaque test (état de connexion isolé).
  for (const k of Object.keys(require.cache)) if (k.includes(`${path.sep}database${path.sep}`)) delete require.cache[k];
  return require('./index');
}

test('une base écrite par l\'ancien moteur (sql.js) s\'ouvre telle quelle, avec copie de sécurité', async () => {
  const dir = freshDir();
  const initSqlJs = require('sql.js');
  const SQL = await initSqlJs();
  const old = new SQL.Database();
  old.run('CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT)');
  old.run("INSERT INTO settings VALUES ('company_name', 'Boutique Ancienne')");
  fs.writeFileSync(path.join(dir, 'stockflow.db'), Buffer.from(old.export()));

  const db = freshDb();
  await db.initialize();
  assert.equal(db.getSetting('company_name'), 'Boutique Ancienne');
  const backups = fs.readdirSync(path.join(dir, 'backups')).filter((f) => f.startsWith('avant-nouveau-moteur_'));
  assert.equal(backups.length, 1, 'copie de sécurité avant changement de moteur');
  db.closeDb();

  // Second démarrage : pas de nouvelle copie.
  const again = freshDb();
  await again.initialize();
  assert.equal(fs.readdirSync(path.join(dir, 'backups')).filter((f) => f.startsWith('avant-nouveau-moteur_')).length, 1);
  again.closeDb();
});

test('une vente est écrite sur le disque immédiatement, sans attendre', async () => {
  freshDir();
  const db = freshDb();
  await db.initialize();
  db.createProduct({ name: 'Riz 25kg', price: 15000, quantity: 10 });
  const product = db.getAllProducts().find((p) => p.name === 'Riz 25kg');
  const r = db.createSale({ items: [{ product_id: product.id, quantity: 2 }] });
  assert.equal(r.success, true);

  // Lecture par une connexion indépendante, comme après une coupure de courant.
  const Database = require('better-sqlite3');
  const other = new Database(db.getDbPath(), { readonly: true });
  assert.equal(other.prepare('SELECT total FROM sales WHERE id = ?').get(r.id).total, 30000);
  assert.equal(other.prepare('SELECT quantity FROM products WHERE id = ?').get(product.id).quantity, 8);
  other.close();
  db.closeDb();
});

test('une vente interrompue au milieu ne laisse aucune trace (tout ou rien)', async () => {
  freshDir();
  const db = freshDb();
  await db.initialize();
  db.createProduct({ name: 'Huile 5L', price: 6000, quantity: 5 });
  const product = db.getAllProducts().find((p) => p.name === 'Huile 5L');
  const salesBefore = db.getSales().length;

  // Panne simulée au moment de décompter le stock, donc APRÈS l'écriture de
  // l'en-tête de vente et de ses lignes.
  const { run } = require('./db');
  run("CREATE TRIGGER panne BEFORE UPDATE OF quantity ON products BEGIN SELECT RAISE(ABORT, 'coupure simulée'); END");
  assert.throws(() => db.createSale({ items: [{ product_id: product.id, quantity: 1 }] }), /coupure simulée/);
  run('DROP TRIGGER panne');
  assert.equal(db.getSales().length, salesBefore, 'aucune vente partielle');
  assert.equal(db.getAllProducts().find((p) => p.id === product.id).quantity, 5, 'stock intact');
  db.closeDb();
});

test('l\'adaptateur accepte undefined et les booléens comme sql.js', async () => {
  freshDir();
  const db = freshDb();
  await db.initialize();
  const { run, queryOne } = require('./db');
  run('INSERT INTO settings (key, value) VALUES (?, ?)', ['t_undef', undefined]);
  assert.equal(queryOne('SELECT value FROM settings WHERE key = ?', ['t_undef']).value, null);
  run('INSERT INTO settings (key, value) VALUES (?, ?)', ['t_bool', true]);
  assert.equal(queryOne('SELECT value FROM settings WHERE key = ?', ['t_bool']).value, '1');
  // Un entier rangé dans une colonne texte reste « 5 », pas « 5.0 » (réglages comparés en texte).
  run('INSERT INTO settings (key, value) VALUES (?, ?)', ['t_int', 5]);
  assert.equal(queryOne('SELECT value FROM settings WHERE key = ?', ['t_int']).value, '5');
  // Les décimaux restent décimaux, et les entiers relus sont des nombres JS.
  run('INSERT INTO settings (key, value) VALUES (?, ?)', ['t_real', 2.5]);
  assert.equal(queryOne('SELECT value FROM settings WHERE key = ?', ['t_real']).value, '2.5');
  assert.equal(typeof queryOne('SELECT COUNT(*) AS c FROM settings').c, 'number');
  assert.equal(run('DELETE FROM settings WHERE key LIKE ?', ['t_%']), 4, 'nombre de lignes modifiées');
  db.closeDb();
});

test('restauration : la base est remplacée par la sauvegarde et rouverte', async () => {
  const dir = freshDir();
  const db = freshDb();
  await db.initialize();
  db.setSetting('company_name', 'Avant');
  const copy = path.join(dir, 'sauvegarde.db');
  fs.copyFileSync(db.getDbPath(), copy);
  db.setSetting('company_name', 'Après');

  await db.replaceDatabase(copy);
  assert.equal(db.getSetting('company_name'), 'Avant');
  db.closeDb();
});

test('Caisse : tickets numérotés par caisse, jamais réutilisés, retrouvables', async () => {
  freshDir();
  const db = freshDb();
  await db.initialize();
  db.createProduct({ name: 'Sucre 1kg', price: 800, quantity: 100 });
  const p = db.getAllProducts().find((x) => x.name === 'Sucre 1kg');
  const sell = () => db.createSale({ items: [{ product_id: p.id, quantity: 1 }] });

  const a = sell(); const b = sell();
  assert.deepEqual([a.register_code, a.ticket_seq, b.ticket_seq], ['C1', 1, 2]);

  // Annuler la dernière vente ne libère pas son numéro.
  db.deleteSale(b.id);
  assert.equal(sell().ticket_seq, 3);

  // Changement de caisse : nouvelle numérotation.
  assert.equal(db.saveRegister({ code: 'c2', name: 'Caisse 2' }).register.code, 'C2');
  assert.deepEqual([sell().register_code, db.getRegister().name], ['C2', 'Caisse 2']);
  assert.equal(db.saveRegister({ code: 'trop-long', name: 'x' }).success, false);

  // Recherche par numéro imprimé.
  assert.equal(db.findSaleIdByTicket('C1-000001'), a.id);
  assert.equal(db.findSaleIdByTicket('c1-1'), a.id);
  assert.equal(db.findSaleIdByTicket('C9-000001'), null);
  db.closeDb();
});

test('Caisse : les ventes antérieures gardent leur numéro, rattachées à C1', async () => {
  const dir = freshDir();
  const initSqlJs = require('sql.js');
  const SQL = await initSqlJs();
  const old = new SQL.Database();
  old.run('CREATE TABLE sales (id INTEGER PRIMARY KEY AUTOINCREMENT, client_id INTEGER, total REAL, date TEXT DEFAULT (datetime(\'now\')))');
  old.run('INSERT INTO sales (id, total) VALUES (41, 100), (42, 200)');
  fs.writeFileSync(path.join(dir, 'stockflow.db'), Buffer.from(old.export()));

  const db = freshDb();
  await db.initialize();
  assert.equal(db.findSaleIdByTicket('C1-000042'), 42, 'le « 000042 » imprimé correspond toujours');
  assert.equal(db.findSaleIdByTicket('000042'), 42, 'saisie sans le code de caisse');
  db.createProduct({ name: 'Thé', price: 500, quantity: 5 });
  const p = db.getAllProducts().find((x) => x.name === 'Thé');
  assert.equal(db.createSale({ items: [{ product_id: p.id, quantity: 1 }] }).ticket_seq, 43, 'la numérotation reprend après');
  db.closeDb();
});

test('stock : vente au-delà du stock affiché (par défaut) avec alerte, ou refus si désactivé', async () => {
  freshDir();
  const db = freshDb();
  await db.initialize();
  db.createProduct({ name: 'Savon', price: 300, quantity: 1, alert_threshold: 0 });
  const p = db.getAllProducts().find((x) => x.name === 'Savon');

  const r = db.createSale({ items: [{ product_id: p.id, quantity: 3 }] });
  assert.equal(r.success, true, 'le client a l\'article en main : la vente passe');
  assert.equal(db.getAllProducts().find((x) => x.id === p.id).quantity, -2);
  db.checkLowStock();
  const alert = db.getNotifications({}).notifications.find((n) => n.type === 'stock_mismatch' && n.product_id === p.id);
  assert.ok(alert, 'alerte « stock incohérent »');
  db.checkLowStock();
  assert.equal(db.getNotifications({}).notifications.filter((n) => n.type === 'stock_mismatch').length, 1, 'pas de doublon');

  db.setSetting('sell_beyond_stock', '0');
  assert.equal(db.createSale({ items: [{ product_id: p.id, quantity: 1 }] }).success, false, 'stock strict');
  db.closeDb();
});

test('clôture : session par caissier, attendu, écart à l’aveugle, alerte au-delà du seuil', async () => {
  freshDir();
  const db = freshDb();
  await db.initialize();
  db.createSuperAdmin('gerant', 'secret123');
  db.createUser('awa', 'caisse123', 'user');
  const gerant = db.getAllUsers().find((u) => u.username === 'gerant').id;
  const awa = db.getAllUsers().find((u) => u.username === 'awa').id;
  db.createProduct({ name: 'Riz', price: 10000, quantity: 100 });
  const riz = db.getAllProducts().find((p) => p.name === 'Riz').id;
  const sell = (method) => db.createSale({ items: [{ product_id: riz, quantity: 1 }], created_by: awa, payment_method: method, require_session: true });

  // Pas de vente au Mode Caisse sans ouverture.
  assert.equal(sell('cash').code, 'SESSION_REQUIRED');
  assert.equal(db.openSession({ registerCode: 'C1', userId: awa, openingFloat: 20000 }).success, true);
  assert.equal(db.lastOpeningFloat('C1'), 20000);

  sell('cash'); sell('cash'); sell('mobile'); sell('card');
  // Mouvements : réservés aux Admins, motif obligatoire.
  assert.equal(db.addCashMovement({ registerCode: 'C1', userId: awa, type: 'out', amount: 5000, reason: 'x' }).success, false);
  assert.equal(db.addCashMovement({ registerCode: 'C1', userId: gerant, cashierId: awa, type: 'out', amount: 5000, reason: '' }).success, false);
  assert.equal(db.addCashMovement({ registerCode: 'C1', userId: gerant, cashierId: awa, type: 'out', amount: 5000, reason: 'Dépôt banque' }).success, true);
  assert.equal(db.addCashMovement({ registerCode: 'C1', userId: gerant, cashierId: awa, type: 'in', amount: 2000, reason: 'Monnaie' }).success, true);

  // Attendu = 20 000 + 2 × 10 000 (espèces) + 2 000 − 5 000 = 37 000 ; compté 34 000 → manque de 3 000.
  const r = db.closeSession({ registerCode: 'C1', userId: awa, countedCash: 34000 });
  assert.equal(r.success, true);
  assert.equal(r.z.expected, undefined, 'le ticket Z ne révèle pas l’attendu');
  assert.equal(r.z.difference, undefined, 'ni l’écart');
  assert.deepEqual([r.z.byMethod.cash.total, r.z.byMethod.mobile.total, r.z.byMethod.card.total], [20000, 10000, 10000]);
  const s = db.listCashSessions()[0];
  assert.deepEqual([s.expected_cash, s.counted_cash, s.difference], [37000, 34000, -3000]);
  assert.ok(db.getNotifications({}).notifications.some((n) => n.type === 'cash_difference'), 'alerte au-delà de 1 000');
  assert.equal(sell('cash').code, 'SESSION_REQUIRED', 'session close : nouvelle ouverture nécessaire');
  db.closeDb();
});

test('clôture : petit écart sous le seuil, sans alerte ; vente hors Mode Caisse sans session', async () => {
  freshDir();
  const db = freshDb();
  await db.initialize();
  db.createUser('moussa', 'x12345', 'user');
  const moussa = db.getAllUsers().find((u) => u.username === 'moussa').id;
  db.createProduct({ name: 'Pain', price: 250, quantity: 10 });
  const pain = db.getAllProducts().find((p) => p.name === 'Pain').id;
  assert.equal(db.createSale({ items: [{ product_id: pain, quantity: 1 }], created_by: moussa }).success, true, 'vente du back-office');
  db.openSession({ registerCode: 'C1', userId: moussa, openingFloat: 0 });
  db.createSale({ items: [{ product_id: pain, quantity: 1 }], created_by: moussa, require_session: true });
  db.closeSession({ registerCode: 'C1', userId: moussa, countedCash: 225 });
  assert.equal(db.listCashSessions()[0].difference, -25);
  assert.equal(db.getNotifications({}).notifications.filter((n) => n.type === 'cash_difference').length, 0);
  db.closeDb();
});

test('mouvement d’espèces par le gérant sur la session ouverte d’un caissier', async () => {
  freshDir();
  const db = freshDb();
  await db.initialize();
  db.createSuperAdmin('gerant', 'secret123');
  db.createUser('awa', 'caisse123', 'user');
  const gerant = db.getAllUsers().find((u) => u.username === 'gerant').id;
  const awa = db.getAllUsers().find((u) => u.username === 'awa').id;
  db.openSession({ registerCode: 'C2', userId: awa, openingFloat: 10000 });
  assert.equal(db.addCashMovement({ registerCode: 'C2', userId: gerant, type: 'out', amount: 4000, reason: 'Dépôt à la banque' }).success, true);
  db.closeSession({ registerCode: 'C2', userId: awa, countedCash: 6000 });
  assert.equal(db.listCashSessions()[0].difference, 0, 'la sortie a bien été imputée à la session d’Awa');
  db.closeDb();
});

test('code-barres scanné en AZERTY (« (àààà… ») : retrouvé, enregistré et corrigé en chiffres', async () => {
  freshDir();
  let db = freshDb();
  await db.initialize();
  db.createProduct({ name: 'Beurre', price: 2500, quantity: 5, barcode: '(çéàéèà\'&ç"&\'' });
  const beurre = db.getAllProducts().find((p) => p.name === 'Beurre');
  assert.equal(beurre.barcode, '5920270419314', 'enregistré en chiffres');
  assert.equal(db.getProductByBarcode('5920270419314').id, beurre.id);
  assert.equal(db.getProductByBarcode(' (çéàéèà\'&ç"&\' ').id, beurre.id, 'scan AZERTY retrouvé');

  // Code mal enregistré par une version précédente : corrigé à l'ouverture de la base.
  require('./db').getDb().run("UPDATE products SET barcode = '(àààà' WHERE id = ?", [beurre.id]);
  db.createProduct({ name: 'Interne', price: 100, quantity: 1, barcode: 'PRD-001' });
  db.closeDb();
  db = freshDb();
  await db.initialize();
  assert.equal(db.getProductByBarcode('50000').id, beurre.id);
  assert.equal(db.getProductByBarcode('PRD-001').name, 'Interne', 'un code alphanumérique reste tel quel');
  db.closeDb();
});

test('Mode Caisse : seuls les produits modifiés depuis le dernier chargement sont renvoyés', async () => {
  freshDir();
  const db = freshDb();
  await db.initialize();
  db.createProduct({ name: 'Riz', price: 1000, quantity: 10 });
  db.createProduct({ name: 'Huile', price: 2000, quantity: 5 });
  const all = db.getProductChanges(-1);
  assert.equal(all.rows.length, 2);
  assert.deepEqual(db.getProductChanges(all.seq).rows, [], 'rien de neuf');

  const riz = all.rows.find((p) => p.name === 'Riz');
  db.createSale({ items: [{ product_id: riz.id, quantity: 3 }] });
  const after = db.getProductChanges(all.seq);
  assert.deepEqual(after.rows.map((p) => [p.name, p.quantity]), [['Riz', 7]], 'le stock vendu remonte seul');

  db.deleteProduct(all.rows.find((p) => p.name === 'Huile').id);
  assert.equal(db.getProductChanges(after.seq).ids.length, 1, 'le produit supprimé disparaît de la liste');
  db.closeDb();
});

test('journal de plus d\'un an : archivé en CSV puis retiré de la base', async () => {
  const dir = freshDir();
  const db = freshDb();
  await db.initialize();
  db.logActivity('create', 'sale', 'Vente récente', null, 'awa');
  require('./db').getDb().run("INSERT INTO activity_log (action, category, details, username, created_at) VALUES ('create','sale','Vente ancienne','awa', datetime('now','-14 months'))");
  const archives = path.join(dir, 'archives');
  assert.equal(db.archiveOldActivity(archives), 1);
  assert.equal(db.getActivityLog({}).total, 1);
  const csv = fs.readFileSync(path.join(archives, fs.readdirSync(archives)[0]), 'utf8');
  assert.match(csv, /Vente ancienne/);
  db.closeDb();
});

test('inventaire : scans comptés, validation qui aligne le stock et garde les écarts', async () => {
  freshDir();
  const db = freshDb();
  await db.initialize();
  db.createProduct({ name: 'Riz', price: 1000, quantity: 10 });
  db.createProduct({ name: 'Huile', price: 2000, quantity: 5 });
  db.createProduct({ name: 'Sucre', price: 800, quantity: 7 });
  const [riz, huile, sucre] = ['Riz', 'Huile', 'Sucre'].map((n) => db.getAllProducts().find((p) => p.name === n));

  const inv = db.startInventory(null).inventory;
  assert.equal(db.startInventory(null).inventory.id, inv.id, 'un seul inventaire ouvert à la fois');
  for (let i = 0; i < 8; i++) db.countProduct(inv.id, riz.id);      // 8 scans
  db.countProduct(inv.id, huile.id, { set: 5 });                     // saisi : conforme
  const open = db.getInventory(inv.id);
  assert.deepEqual(open.lines.map((l) => [l.name, l.counted, l.expected, l.difference]).sort(),
    [['Huile', 5, 5, 0], ['Riz', 8, 10, -2]]);

  assert.deepEqual(db.validateInventory(inv.id), { success: true, products: 2, gaps: 1 });
  assert.equal(db.getProductById(riz.id).quantity, 8);
  assert.equal(db.getProductById(sucre.id).quantity, 7, 'non compté : inchangé');
  db.createSale({ items: [{ product_id: riz.id, quantity: 1 }] });
  assert.equal(db.getInventory(inv.id).lines.find((l) => l.name === 'Riz').difference, -2, 'écart figé à la validation');
  assert.equal(db.countProduct(inv.id, riz.id).success, false, 'inventaire clos');
  assert.equal(db.listInventories()[0].gaps, 1);
  db.closeDb();
});

test('promotion : le prix affiché par la caisse est celui enregistré', async () => {
  freshDir();
  const db = freshDb();
  await db.initialize();
  db.createProduct({ name: 'Savon', price: 1000, quantity: 20 });
  const savon = db.getAllProducts().find((p) => p.name === 'Savon');
  db.createPromotion({ name: 'Soldes', type: 'percent', value: 20, scope: 'product', product_id: savon.id });

  assert.equal(db.getPromotionForProduct(savon.id).discounted_price, 800);
  const promo = db.createSale({ items: [{ product_id: savon.id, quantity: 2 }] }, { applyPromotions: true });
  assert.equal(promo.total, 1600, 'remise appliquée à l\'enregistrement');
  assert.equal(db.getSaleItems(promo.id)[0].unit_price, 800);

  const sansLicence = db.createSale({ items: [{ product_id: savon.id, quantity: 1 }] }, { applyPromotions: false });
  assert.equal(sansLicence.total, 1000, 'licence sans promotions : prix normal');

  const horsLigne = db.createSale({ items: [{ product_id: savon.id, quantity: 1, unit_price: 850 }] },
    { applyPromotions: true, offline: { uid: 'u-promo-1', ticketSeq: 99, date: '2026-10-10 09:00:00' } });
  assert.equal(horsLigne.total, 850, 'vente hors ligne : prix déjà encaissé conservé');
  db.closeDb();
});

test('journal : poste, origine hors ligne, alertes et détail d\'une vente', async () => {
  freshDir();
  const db = freshDb();
  await db.initialize();
  const { runInContext, contextFor } = require('../activity/context');
  db.createProduct({ name: 'Lait', price: 500, quantity: 10 });
  const lait = db.getAllProducts().find((p) => p.name === 'Lait');

  // Action d'une Caisse reliée, faite hors ligne puis reçue.
  const evt = { stationRegister: { code: 'C2', name: 'Caisse 2' }, stationUser: 'awa' };
  runInContext(contextFor('sales:createOffline', evt), () => {
    const r = db.createSale({ items: [{ product_id: lait.id, quantity: 1 }] });
    db.logActivity('create', 'sale', 'Vente C2', null, null, { entityType: 'sale', entityId: r.id });
  });
  // Action du Poste principal.
  db.logActivity('update', 'product', 'Prix modifié', null, 'gerant', { alert: true, meta: { changes: [{ label: 'Prix', before: 500, after: 600 }] } });

  const { logs } = db.getActivityLog({});
  const vente = logs.find((l) => l.details === 'Vente C2');
  assert.deepEqual([vente.station_code, vente.username, vente.origin], ['C2', 'awa', 'offline']);
  assert.equal(logs.find((l) => l.details === 'Prix modifié').station_name, 'Poste principal');

  assert.equal(db.getActivityLog({ station: 'C2' }).total, 1, 'filtre par poste');
  assert.equal(db.getActivityLog({ alertOnly: true }).total, 1, 'filtre « à surveiller »');
  assert.equal(db.getActivityLog({ group: 'product' }).total, 1, 'filtre par type');
  const stats = db.getActivityStats({});
  assert.deepEqual(stats.stations.map((s) => s.code).sort(), ['C1', 'C2']);
  assert.equal(stats.alerts, 1);

  const detail = db.getActivityDetail(vente.id);
  assert.equal(detail.entity.items[0].product_id, lait.id, 'détail : le ticket et ses lignes');
  assert.deepEqual(db.getActivityDetail(logs.find((l) => l.alert).id).entry.meta.changes[0], { label: 'Prix', before: 500, after: 600 });
  assert.match(db.exportActivityCsv({}), /"Caisse 2";"awa"/);

  // Échecs de connexion d'affilée.
  for (let i = 0; i < 3; i++) db.logActivity('login_fail', 'auth', 'x', null, 'ibrahima');
  assert.equal(db.recentLoginFailures('ibrahima'), 3);
  db.logActivity('login', 'auth', 'ok', null, 'ibrahima');
  assert.equal(db.recentLoginFailures('ibrahima'), 0, 'remis à zéro par une connexion réussie');
  db.closeDb();
});
