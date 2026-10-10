// ============================================================
//  StockFlow v2 — Base de Données (better-sqlite3, fichier SQLite)
//  Rôles: superadmin | admin | user
// ============================================================
const path = require('path');
const fs = require('fs');
const { app } = require('electron');
const { setDb, getDb, closeDb, save, saveNow, queryAll, queryOne, transaction } = require('./db');

// Domain modules
const users = require('./users');
const products = require('./products');
const categories = require('./categories');
const clients = require('./clients');
const suppliers = require('./suppliers');
const sales = require('./sales');
const purchases = require('./purchases');
const returns = require('./returns');
const promotions = require('./promotions');
const stores = require('./stores');
const activityLog = require('./activityLog');
const notifications = require('./notifications');
const { getDashboard } = require('./dashboard');
const { getSetting, setSetting, seedDemoData } = require('./settings');
const company = require('./company');
const register = require('./register');
const linkedRegisters = require('./linkedRegisters');
const cashSessions = require('./cashSessions');
const inventory = require('./inventory');

function isReady() { return getDb() !== null; }
function getDbPath() { return _dbPath; }

let _dbPath = null;

// ── Init ─────────────────────────────────────────────────────
// Repère posé dans le dossier de données une fois la base ouverte par better-sqlite3.
const ENGINE_MARKER = 'db-engine-better-sqlite3';

/**
 * Avant la toute première ouverture par better-sqlite3, copie de sécurité de la
 * base écrite par l'ancien moteur (sql.js). Le format est identique, mais cette
 * copie permet de revenir en arrière en cas de souci.
 */
function backupBeforeEngineSwitch() {
  const marker = path.join(app.getPath('userData'), ENGINE_MARKER);
  if (fs.existsSync(marker) || !fs.existsSync(_dbPath)) return;
  const dir = path.join(app.getPath('userData'), 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  fs.copyFileSync(_dbPath, path.join(dir, `avant-nouveau-moteur_${stamp}.db`));
  console.log('[StockFlow DB] Copie de sécurité avant changement de moteur →', dir);
}

function openConnection() {
  const Database = require('better-sqlite3');
  const conn = new Database(_dbPath);
  // Journal classique (fichier unique, copiable tel quel par les sauvegardes)
  // et écriture synchrone complète : une vente validée survit à une coupure.
  conn.pragma('journal_mode = DELETE');
  conn.pragma('synchronous = FULL');
  conn.pragma('foreign_keys = ON');
  setDb(conn);
  fs.writeFileSync(path.join(app.getPath('userData'), ENGINE_MARKER), new Date().toISOString());
}

async function initialize() {
  _dbPath = path.join(app.getPath('userData'), 'stockflow.db');
  backupBeforeEngineSwitch();
  openConnection();
  const db = getDb();

  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    price REAL NOT NULL DEFAULT 0,
    quantity INTEGER NOT NULL DEFAULT 0,
    alert_threshold INTEGER NOT NULL DEFAULT 5,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER,
    date TEXT DEFAULT (datetime('now')),
    total REAL NOT NULL DEFAULT 0,
    created_by INTEGER,
    FOREIGN KEY (client_id) REFERENCES clients(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS sale_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    color TEXT DEFAULT '#6a7394',
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT DEFAULT '',
    email TEXT DEFAULT '',
    address TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS purchases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    supplier_id INTEGER,
    date TEXT DEFAULT (datetime('now')),
    total REAL NOT NULL DEFAULT 0,
    notes TEXT DEFAULT '',
    created_by INTEGER,
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS purchase_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    purchase_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    unit_cost REAL NOT NULL,
    FOREIGN KEY (purchase_id) REFERENCES purchases(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS activity_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    action TEXT NOT NULL,
    category TEXT NOT NULL,
    details TEXT DEFAULT '',
    user_id INTEGER,
    username TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS returns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER NOT NULL,
    client_id INTEGER,
    reason TEXT DEFAULT '',
    total REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'completed',
    created_by INTEGER,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (sale_id) REFERENCES sales(id),
    FOREIGN KEY (client_id) REFERENCES clients(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS return_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    return_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    FOREIGN KEY (return_id) REFERENCES returns(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    product_id INTEGER,
    read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS promotions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'percent',
    value REAL NOT NULL DEFAULT 0,
    scope TEXT NOT NULL DEFAULT 'all',
    product_id INTEGER DEFAULT NULL,
    category_id INTEGER DEFAULT NULL,
    start_date TEXT DEFAULT NULL,
    end_date TEXT DEFAULT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS stores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    address TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    is_default INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  migrate();
  saveNow();
  console.log('[StockFlow DB] Prêt →', _dbPath);
}

// ── Rechargement ──────────────────────────────────────────────
/**
 * Remplace la base par un autre fichier (restauration de sauvegarde).
 * La connexion est fermée avant la copie : écraser un fichier SQLite ouvert
 * risquerait de le corrompre.
 */
async function replaceDatabase(sourcePath, { move = false } = {}) {
  closeDb();
  try {
    if (move) fs.renameSync(sourcePath, _dbPath);
    else fs.copyFileSync(sourcePath, _dbPath);
  } finally {
    // Rouverte dans tous les cas : la base d'origine si la copie a échoué.
    openConnection();
    migrate();
  }
  console.log('[StockFlow DB] Remplacée depuis', sourcePath);
}

async function reloadDb() {
  closeDb();
  openConnection();
  migrate();
  saveNow();
  console.log('[StockFlow DB] Rechargé →', _dbPath);
}

// ── Migrations ───────────────────────────────────────────────
function migrate() {
  const db = getDb();
  function hasCol(table, col) {
    return queryAll(`PRAGMA table_info(${table})`).some(c => c.name === col);
  }
  if (!hasCol('products', 'alert_threshold'))
    db.run('ALTER TABLE products ADD COLUMN alert_threshold INTEGER NOT NULL DEFAULT 5');
  if (!hasCol('products', 'updated_at'))
    db.run("ALTER TABLE products ADD COLUMN updated_at TEXT DEFAULT (datetime('now'))");
  if (!hasCol('products', 'created_at'))
    db.run("ALTER TABLE products ADD COLUMN created_at TEXT DEFAULT (datetime('now'))");
  if (!hasCol('sales', 'client_id'))
    db.run('ALTER TABLE sales ADD COLUMN client_id INTEGER');
  if (!hasCol('sales', 'created_by'))
    db.run('ALTER TABLE sales ADD COLUMN created_by INTEGER');
  if (!hasCol('users', 'active'))
    db.run('ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1');
  if (!hasCol('sales', 'subtotal'))
    db.run('ALTER TABLE sales ADD COLUMN subtotal REAL NOT NULL DEFAULT 0');
  if (!hasCol('sales', 'discount_type'))
    db.run("ALTER TABLE sales ADD COLUMN discount_type TEXT DEFAULT NULL");
  if (!hasCol('sales', 'discount_value'))
    db.run('ALTER TABLE sales ADD COLUMN discount_value REAL NOT NULL DEFAULT 0');
  if (!hasCol('sales', 'discount_amount'))
    db.run('ALTER TABLE sales ADD COLUMN discount_amount REAL NOT NULL DEFAULT 0');
  if (!hasCol('products', 'category_id'))
    db.run('ALTER TABLE products ADD COLUMN category_id INTEGER DEFAULT NULL');
  if (!hasCol('products', 'cost_price'))
    db.run('ALTER TABLE products ADD COLUMN cost_price REAL NOT NULL DEFAULT 0');
  if (!hasCol('products', 'barcode'))
    db.run("ALTER TABLE products ADD COLUMN barcode TEXT DEFAULT ''");
  if (!hasCol('products', 'tax_mode'))
    db.run("ALTER TABLE products ADD COLUMN tax_mode TEXT NOT NULL DEFAULT 'ttc'");
  if (!hasCol('sales', 'store_id'))
    db.run('ALTER TABLE sales ADD COLUMN store_id INTEGER DEFAULT NULL');
  if (!hasCol('purchases', 'store_id'))
    db.run('ALTER TABLE purchases ADD COLUMN store_id INTEGER DEFAULT NULL');
  if (!hasCol('returns', 'store_id'))
    db.run('ALTER TABLE returns ADD COLUMN store_id INTEGER DEFAULT NULL');
  // Caisse : chaque vente porte le code de sa caisse et son numéro de ticket.
  if (!hasCol('sales', 'register_code'))
    db.run('ALTER TABLE sales ADD COLUMN register_code TEXT DEFAULT NULL');
  if (!hasCol('sales', 'ticket_seq'))
    db.run('ALTER TABLE sales ADD COLUMN ticket_seq INTEGER DEFAULT NULL');
  register.migrateLegacySales();
  products.normalizeStoredBarcodes();
  db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_ticket ON sales(register_code, ticket_seq)');
  // Caisses reliées au Poste principal (docs/adr/0003).
  db.run(`CREATE TABLE IF NOT EXISTS linked_registers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    machine_id TEXT,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT DEFAULT (datetime('now')),
    last_seen_at TEXT,
    revoked_at TEXT
  )`);
  // Argent en caisse : sessions, mouvements d'espèces, moyen de paiement des ventes.
  db.run(`CREATE TABLE IF NOT EXISTS cash_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    register_code TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    opening_float REAL NOT NULL DEFAULT 0,
    opened_at TEXT DEFAULT (datetime('now')),
    closed_at TEXT,
    counted_cash REAL,
    expected_cash REAL,
    difference REAL
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS cash_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    amount REAL NOT NULL,
    reason TEXT NOT NULL,
    user_id INTEGER,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (session_id) REFERENCES cash_sessions(id)
  )`);
  db.run('CREATE INDEX IF NOT EXISTS idx_cash_sessions_open ON cash_sessions(register_code, user_id, closed_at)');
  if (!hasCol('sales', 'payment_method'))
    db.run("ALTER TABLE sales ADD COLUMN payment_method TEXT DEFAULT 'cash'");
  if (!hasCol('sales', 'payment_ref'))
    db.run('ALTER TABLE sales ADD COLUMN payment_ref TEXT DEFAULT NULL');
  if (!hasCol('sales', 'cash_session_id'))
    db.run('ALTER TABLE sales ADD COLUMN cash_session_id INTEGER DEFAULT NULL');
  if (!hasCol('linked_registers', 'last_user'))
    db.run('ALTER TABLE linked_registers ADD COLUMN last_user TEXT DEFAULT NULL');

  const storeCount = queryOne('SELECT COUNT(*) as c FROM stores');
  if (storeCount && storeCount.c === 0) {
    db.run("INSERT INTO stores (name, is_default, active) VALUES ('Boutique principale', 1, 1)");
    const defStore = queryOne("SELECT id FROM stores WHERE is_default = 1");
    if (defStore) {
      db.run('UPDATE sales SET store_id = ? WHERE store_id IS NULL', [defStore.id]);
      db.run('UPDATE purchases SET store_id = ? WHERE store_id IS NULL', [defStore.id]);
      db.run('UPDATE returns SET store_id = ? WHERE store_id IS NULL', [defStore.id]);
    }
  }

  const catCount = queryOne('SELECT COUNT(*) as c FROM categories');
  if (catCount && catCount.c === 0) {
    db.run("INSERT INTO categories (name, color) VALUES ('Non classé', '#6a7394')");
  }

  const allUsers = queryAll('SELECT id, role FROM users');
  for (const u of allUsers) {
    if (!['superadmin', 'admin', 'user'].includes(u.role)) {
      db.run("UPDATE users SET role = 'admin' WHERE id = ?", [u.id]);
    }
  }

  db.run('CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(date)');
  db.run('CREATE INDEX IF NOT EXISTS idx_purchases_date ON purchases(date)');
  db.run('CREATE INDEX IF NOT EXISTS idx_returns_created_at ON returns(created_at)');
  db.run('CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode)');
  db.run('CREATE INDEX IF NOT EXISTS idx_activity_created_at ON activity_log(created_at)');
  db.run('CREATE INDEX IF NOT EXISTS idx_activity_category ON activity_log(category)');
  // Vente faite hors ligne par une Caisse reliée : identifiant unique donné par la
  // caisse, pour ne jamais l'enregistrer deux fois si l'envoi est répété.
  if (!hasCol('sales', 'client_uid'))
    db.run('ALTER TABLE sales ADD COLUMN client_uid TEXT DEFAULT NULL');
  db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_client_uid ON sales(client_uid) WHERE client_uid IS NOT NULL');

  // Opérations de caisse faites hors ligne (ouverture, mouvement, clôture) : même
  // principe que les ventes, un identifiant unique évite tout doublon.
  if (!hasCol('cash_sessions', 'open_uid'))
    db.run('ALTER TABLE cash_sessions ADD COLUMN open_uid TEXT DEFAULT NULL');
  if (!hasCol('cash_sessions', 'close_uid'))
    db.run('ALTER TABLE cash_sessions ADD COLUMN close_uid TEXT DEFAULT NULL');
  if (!hasCol('cash_movements', 'client_uid'))
    db.run('ALTER TABLE cash_movements ADD COLUMN client_uid TEXT DEFAULT NULL');
  db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_cash_sessions_open_uid ON cash_sessions(open_uid) WHERE open_uid IS NOT NULL');
  db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_cash_sessions_close_uid ON cash_sessions(close_uid) WHERE close_uid IS NOT NULL');
  db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_cash_movements_uid ON cash_movements(client_uid) WHERE client_uid IS NOT NULL');

  // Adresse e-mail du Super Admin : réinitialisation de son mot de passe oublié.
  if (!hasCol('users', 'email'))
    db.run('ALTER TABLE users ADD COLUMN email TEXT DEFAULT NULL');
  if (!hasCol('users', 'email_verified'))
    db.run('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0');

  // Journal élargi : poste, origine (en ligne / hors ligne), objet concerné,
  // détails structurés (avant / après…) et « à surveiller ».
  for (const [col, def] of [['station_code', 'TEXT'], ['station_name', 'TEXT'], ['origin', "TEXT DEFAULT 'online'"],
    ['entity_type', 'TEXT'], ['entity_id', 'TEXT'], ['meta', 'TEXT'], ['alert', 'INTEGER NOT NULL DEFAULT 0']]) {
    if (!hasCol('activity_log', col)) db.run(`ALTER TABLE activity_log ADD COLUMN ${col} ${def}`);
  }
  db.run('CREATE INDEX IF NOT EXISTS idx_activity_station ON activity_log(station_code)');
  db.run('CREATE INDEX IF NOT EXISTS idx_activity_alert ON activity_log(alert)');
  db.run('CREATE INDEX IF NOT EXISTS idx_activity_username ON activity_log(username)');

  // Lignes de vente, d'achat et de retour : jointures des rapports et des fiches.
  db.run('CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(sale_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_sale_items_product ON sale_items(product_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_purchase_items_purchase ON purchase_items(purchase_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_purchase_items_product ON purchase_items(product_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_return_items_return ON return_items(return_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_returns_sale ON returns(sale_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_sales_store ON sales(store_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_sales_client ON sales(client_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_sales_session ON sales(cash_session_id)');

  // Inventaire physique : comptage par scan, puis validation qui aligne le stock.
  db.run(`CREATE TABLE IF NOT EXISTS inventories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    status TEXT NOT NULL DEFAULT 'open',
    created_by INTEGER,
    started_at TEXT DEFAULT (datetime('now')),
    finished_at TEXT
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS inventory_lines (
    inventory_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    counted INTEGER NOT NULL DEFAULT 0,
    expected INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT DEFAULT (datetime('now')),
    PRIMARY KEY (inventory_id, product_id),
    FOREIGN KEY (inventory_id) REFERENCES inventories(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
  )`);

  // Produits modifiés : chaque création ou modification (stock compris) reçoit un
  // numéro croissant. Le Mode Caisse ne redemande que les produits changés depuis
  // son dernier chargement, au lieu du catalogue entier à chaque vente.
  if (!hasCol('products', 'change_seq'))
    db.run('ALTER TABLE products ADD COLUMN change_seq INTEGER NOT NULL DEFAULT 0');
  db.run('CREATE TABLE IF NOT EXISTS change_counter (id INTEGER PRIMARY KEY CHECK (id = 1), n INTEGER NOT NULL)');
  db.run('INSERT OR IGNORE INTO change_counter (id, n) VALUES (1, 0)');
  db.run('CREATE INDEX IF NOT EXISTS idx_products_change_seq ON products(change_seq)');
  for (const event of ['INSERT', 'UPDATE']) {
    db.run(`CREATE TRIGGER IF NOT EXISTS trg_products_${event.toLowerCase()}_seq AFTER ${event} ON products
      ${event === 'UPDATE' ? 'WHEN NEW.change_seq = OLD.change_seq' : ''}
      BEGIN
        UPDATE change_counter SET n = n + 1 WHERE id = 1;
        UPDATE products SET change_seq = (SELECT n FROM change_counter WHERE id = 1) WHERE id = NEW.id;
      END`);
  }

  company.migrateLegacyStoreInfo();

  saveNow();
}

// Opérations en plusieurs écritures (en-tête, lignes, stock…) : tout ou rien.
// Une coupure au milieu d'une vente ne laisse ni vente à moitié enregistrée
// ni stock décompté sans vente.
const TRANSACTIONAL = [
  'createSale', 'deleteSale',
  'createPurchase', 'deletePurchase',
  'createReturn', 'deleteReturn',
  'deleteStore', 'seedDemoData',
  'validateInventory',
];

function withTransactions(api) {
  for (const name of TRANSACTIONAL) {
    if (typeof api[name] !== 'function') throw new Error(`[DB] fonction transactionnelle inconnue : ${name}`);
    const fn = api[name];
    api[name] = (...args) => transaction(() => fn(...args));
  }
  return api;
}

module.exports = withTransactions({
  initialize, isReady, getDbPath, reloadDb, replaceDatabase, closeDb, saveNow,
  ...users,
  ...products,
  ...inventory,
  ...categories,
  ...clients,
  ...suppliers,
  ...sales,
  ...purchases,
  ...returns,
  ...promotions,
  ...stores,
  ...company,
  ...register,
  ...linkedRegisters,
  ...cashSessions,
  ...activityLog,
  ...notifications,
  getDashboard,
  getSetting, setSetting, seedDemoData,
});
