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
