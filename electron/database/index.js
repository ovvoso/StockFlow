// ============================================================
//  StockFlow v2 — Base de Données (sql.js WASM)
//  Rôles: superadmin | admin | user
//  Migrations automatiques depuis v1
// ============================================================
const path = require('path');
const fs = require('fs');
const { app } = require('electron');
const bcrypt = require('bcryptjs');

let db = null;
let dbPath = null;

function save() {
  if (!db) return;
  fs.writeFileSync(dbPath, Buffer.from(db.export()));
}

// ── Init ─────────────────────────────────────────────────────
async function initialize() {
  const initSqlJs = require('sql.js');
  dbPath = path.join(app.getPath('userData'), 'stockflow.db');
  const SQL = await initSqlJs();

  if (fs.existsSync(dbPath)) {
    db = new SQL.Database(fs.readFileSync(dbPath));
  } else {
    db = new SQL.Database();
  }

  db.run('PRAGMA foreign_keys = ON;');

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
  save();
  console.log('[StockFlow DB] Prêt →', dbPath);
}

function isReady() { return db !== null; }

// ── Chemin de la BDD et rechargement ─────────────────────────
function getDbPath() { return dbPath; }

async function reloadDb() {
  const initSqlJs = require('sql.js');
  const SQL = await initSqlJs();
  if (fs.existsSync(dbPath)) {
    db = new SQL.Database(fs.readFileSync(dbPath));
  } else {
    db = new SQL.Database();
  }
  db.run('PRAGMA foreign_keys = ON;');
  migrate();
  save();
  console.log('[StockFlow DB] Rechargé →', dbPath);
}

// ── Migrations ───────────────────────────────────────────────
function migrate() {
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
  // v3: Remises
  if (!hasCol('sales', 'subtotal'))
    db.run('ALTER TABLE sales ADD COLUMN subtotal REAL NOT NULL DEFAULT 0');
  if (!hasCol('sales', 'discount_type'))
    db.run("ALTER TABLE sales ADD COLUMN discount_type TEXT DEFAULT NULL");
  if (!hasCol('sales', 'discount_value'))
    db.run('ALTER TABLE sales ADD COLUMN discount_value REAL NOT NULL DEFAULT 0');
  if (!hasCol('sales', 'discount_amount'))
    db.run('ALTER TABLE sales ADD COLUMN discount_amount REAL NOT NULL DEFAULT 0');
  // v4: Catégories
  if (!hasCol('products', 'category_id'))
    db.run('ALTER TABLE products ADD COLUMN category_id INTEGER DEFAULT NULL');
  // v5: Prix d'achat / marge
  if (!hasCol('products', 'cost_price'))
    db.run('ALTER TABLE products ADD COLUMN cost_price REAL NOT NULL DEFAULT 0');
  // v6: Codes-barres
  if (!hasCol('products', 'barcode'))
    db.run("ALTER TABLE products ADD COLUMN barcode TEXT DEFAULT ''");
  // v7: Multi-boutiques
  if (!hasCol('sales', 'store_id'))
    db.run('ALTER TABLE sales ADD COLUMN store_id INTEGER DEFAULT NULL');
  if (!hasCol('purchases', 'store_id'))
    db.run('ALTER TABLE purchases ADD COLUMN store_id INTEGER DEFAULT NULL');
  if (!hasCol('returns', 'store_id'))
    db.run('ALTER TABLE returns ADD COLUMN store_id INTEGER DEFAULT NULL');
  // Créer la boutique par défaut si aucune n'existe
  const storeCount = queryOne('SELECT COUNT(*) as c FROM stores');
  if (storeCount && storeCount.c === 0) {
    db.run("INSERT INTO stores (name, is_default, active) VALUES ('Boutique principale', 1, 1)");
    // Associer les transactions existantes à la boutique par défaut
    const defStore = queryOne("SELECT id FROM stores WHERE is_default = 1");
    if (defStore) {
      db.run('UPDATE sales SET store_id = ? WHERE store_id IS NULL', [defStore.id]);
      db.run('UPDATE purchases SET store_id = ? WHERE store_id IS NULL', [defStore.id]);
      db.run('UPDATE returns SET store_id = ? WHERE store_id IS NULL', [defStore.id]);
    }
  }
  // Créer la catégorie par défaut si aucune n'existe
  const catCount = queryOne('SELECT COUNT(*) as c FROM categories');
  if (catCount && catCount.c === 0) {
    db.run("INSERT INTO categories (name, color) VALUES ('Non classé', '#6a7394')");
  }
  // Migrer anciens rôles
  const users = queryAll('SELECT id, role FROM users');
  for (const u of users) {
    if (!['superadmin','admin','user'].includes(u.role)) {
      db.run("UPDATE users SET role = 'admin' WHERE id = ?", [u.id]);
    }
  }

  // Index SQL pour les colonnes fréquemment filtrées
  db.run('CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(date)');
  db.run('CREATE INDEX IF NOT EXISTS idx_purchases_date ON purchases(date)');
  db.run('CREATE INDEX IF NOT EXISTS idx_returns_created_at ON returns(created_at)');
  db.run('CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode)');
  db.run('CREATE INDEX IF NOT EXISTS idx_activity_created_at ON activity_log(created_at)');
  db.run('CREATE INDEX IF NOT EXISTS idx_activity_category ON activity_log(category)');

  save();
}

// ── Helpers ──────────────────────────────────────────────────
function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length) stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}
function queryOne(sql, params = []) {
  return queryAll(sql, params)[0] || null;
}
function run(sql, params = []) {
  db.run(sql, params);
  save();
  return db.getRowsModified();
}
function lastId() {
  return db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
}

// =============================================================
//  SETUP / PREMIÈRE INSTALLATION
// =============================================================
function isSetupComplete() {
  const s = queryOne("SELECT value FROM settings WHERE key = 'setup_complete'");
  return s && s.value === 'true';
}

function needsSetup() {
  const superadmins = queryAll("SELECT id FROM users WHERE role = 'superadmin'");
  return superadmins.length === 0;
}

function completeSetup() {
  db.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('setup_complete', 'true')");
  save();
}

function createSuperAdmin(username, password) {
  try {
    const hash = bcrypt.hashSync(password, 10);
    db.run("INSERT INTO users (username, password_hash, role, active) VALUES (?, ?, 'superadmin', 1)",
      [username, hash]);
    save();
    completeSetup();
    return { success: true, id: lastId() };
  } catch (e) {
    return { success: false, error: e.message.includes('UNIQUE') ? 'Ce nom existe déjà' : e.message };
  }
}

// =============================================================
//  AUTH
// =============================================================
function login(username, password) {
  const user = queryOne('SELECT * FROM users WHERE username = ?', [username]);
  if (!user) return { success: false, error: 'Utilisateur introuvable' };
  if (!user.active) return { success: false, error: 'Compte désactivé. Contactez un administrateur.' };
  if (!bcrypt.compareSync(password, user.password_hash))
    return { success: false, error: 'Mot de passe incorrect' };
  return {
    success: true,
    user: { id: user.id, username: user.username, role: user.role },
  };
}

function createUser(username, password, role) {
  try {
    if (!['admin','user'].includes(role)) role = 'user';
    const hash = bcrypt.hashSync(password, 10);
    db.run('INSERT INTO users (username, password_hash, role, active) VALUES (?, ?, ?, 1)',
      [username, hash, role]);
    save();
    return { success: true, id: lastId() };
  } catch (e) {
    return { success: false, error: e.message.includes('UNIQUE') ? 'Ce nom existe déjà' : e.message };
  }
}

function getAllUsers() {
  return queryAll('SELECT id, username, role, active, created_at FROM users ORDER BY role, username');
}

function toggleUserActive(id) {
  const user = queryOne('SELECT role, active FROM users WHERE id = ?', [id]);
  if (!user) return { success: false, error: 'Utilisateur introuvable' };
  if (user.role === 'superadmin') return { success: false, error: 'Impossible de modifier le Super Admin' };
  run('UPDATE users SET active = ? WHERE id = ?', [user.active ? 0 : 1, id]);
  return { success: true, active: !user.active };
}

function deleteUser(id) {
  const user = queryOne('SELECT role FROM users WHERE id = ?', [id]);
  if (!user) return { success: false, error: 'Introuvable' };
  if (user.role === 'superadmin') return { success: false, error: 'Impossible de supprimer le Super Admin' };
  run('DELETE FROM users WHERE id = ?', [id]);
  return { success: true };
}

function changePassword(id, newPassword) {
  const hash = bcrypt.hashSync(newPassword, 10);
  run('UPDATE users SET password_hash = ? WHERE id = ?', [hash, id]);
  return { success: true };
}

// =============================================================
//  PRODUCTS (avec catégories)
// =============================================================
function getAllProducts() {
  return queryAll(`
    SELECT p.*, c.name as category_name, c.color as category_color
    FROM products p
    LEFT JOIN categories c ON p.category_id = c.id
    ORDER BY p.updated_at DESC
  `);
}
function createProduct({ name, price, cost_price, quantity, alert_threshold, category_id, barcode }) {
  try {
    db.run('INSERT INTO products (name, price, cost_price, quantity, alert_threshold, category_id, barcode) VALUES (?,?,?,?,?,?,?)',
      [name, price||0, cost_price||0, quantity||0, alert_threshold??5, category_id||null, barcode||'']);
    save();
    return { success: true, id: lastId() };
  } catch (e) { return { success: false, error: e.message }; }
}
function updateProduct(id, data) {
  const allowed = ['name','price','cost_price','quantity','alert_threshold','category_id','barcode'];
  const fields = [], values = [];
  for (const [k,v] of Object.entries(data)) {
    if (allowed.includes(k)) { fields.push(`${k} = ?`); values.push(v); }
  }
  if (!fields.length) return { success: false };
  fields.push("updated_at = datetime('now')");
  values.push(id);
  run(`UPDATE products SET ${fields.join(', ')} WHERE id = ?`, values);
  return { success: true };
}
function deleteProduct(id) {
  run('DELETE FROM products WHERE id = ?', [id]);
  return { success: true };
}
function getProductByBarcode(barcode) {
  if (!barcode) return null;
  return queryOne(`
    SELECT p.*, c.name as category_name, c.color as category_color
    FROM products p LEFT JOIN categories c ON p.category_id = c.id
    WHERE p.barcode = ?
  `, [barcode]);
}
function getProductById(id) {
  return queryOne(`
    SELECT p.*, c.name as category_name, c.color as category_color
    FROM products p LEFT JOIN categories c ON p.category_id = c.id
    WHERE p.id = ?
  `, [id]);
}

// =============================================================
//  CATEGORIES
// =============================================================
function getAllCategories() {
  return queryAll(`
    SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) as product_count
    FROM categories c ORDER BY c.name
  `);
}
function createCategory({ name, color }) {
  try {
    db.run('INSERT INTO categories (name, color) VALUES (?, ?)', [name, color || '#6a7394']);
    save();
    return { success: true, id: lastId() };
  } catch (e) {
    return { success: false, error: e.message.includes('UNIQUE') ? 'Cette catégorie existe déjà' : e.message };
  }
}
function updateCategory(id, { name, color }) {
  try {
    run('UPDATE categories SET name = ?, color = ? WHERE id = ?', [name, color || '#6a7394', id]);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message.includes('UNIQUE') ? 'Ce nom existe déjà' : e.message };
  }
}
function deleteCategory(id) {
  // Détacher les produits de cette catégorie
  run('UPDATE products SET category_id = NULL WHERE category_id = ?', [id]);
  run('DELETE FROM categories WHERE id = ?', [id]);
  return { success: true };
}

// =============================================================
//  SUPPLIERS (Fournisseurs)
// =============================================================
function getAllSuppliers() {
  return queryAll(`
    SELECT s.*,
      (SELECT COUNT(*) FROM purchases p WHERE p.supplier_id = s.id) as purchase_count,
      (SELECT COALESCE(SUM(p.total), 0) FROM purchases p WHERE p.supplier_id = s.id) as total_spent
    FROM suppliers s ORDER BY s.name
  `);
}
function getSupplierById(id) { return queryOne('SELECT * FROM suppliers WHERE id = ?', [id]); }
function createSupplier({ name, phone, email, address, notes }) {
  try {
    db.run('INSERT INTO suppliers (name, phone, email, address, notes) VALUES (?,?,?,?,?)',
      [name, phone||'', email||'', address||'', notes||'']);
    save();
    return { success: true, id: lastId() };
  } catch (e) { return { success: false, error: e.message }; }
}
function updateSupplier(id, data) {
  const allowed = ['name','phone','email','address','notes'];
  const fields = [], values = [];
  for (const [k,v] of Object.entries(data)) {
    if (allowed.includes(k)) { fields.push(`${k} = ?`); values.push(v || ''); }
  }
  if (!fields.length) return { success: false };
  values.push(id);
  run(`UPDATE suppliers SET ${fields.join(', ')} WHERE id = ?`, values);
  return { success: true };
}
function deleteSupplier(id) {
  run('DELETE FROM suppliers WHERE id = ?', [id]);
  return { success: true };
}

// =============================================================
//  PURCHASES (Achats / Approvisionnement)
// =============================================================
function getPurchases({ period, date, month, store_id } = {}) {
  let where = [];
  const params = [];
  if (period === 'day' && date) { where.push("date(p.date) = ?"); params.push(date); }
  else if (period === 'month' && month) { where.push("strftime('%Y-%m', p.date) = ?"); params.push(month); }
  if (store_id) { where.push("p.store_id = ?"); params.push(store_id); }
  const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  return queryAll(`
    SELECT p.*, s.name as supplier_name, u.username as created_by_name, st.name as store_name
    FROM purchases p
    LEFT JOIN suppliers s ON p.supplier_id = s.id
    LEFT JOIN users u ON p.created_by = u.id
    LEFT JOIN stores st ON p.store_id = st.id
    ${whereClause} ORDER BY p.date DESC
  `, params);
}

function getPurchaseItems(purchaseId) {
  return queryAll(`
    SELECT pi.*, pr.name as product_name
    FROM purchase_items pi JOIN products pr ON pi.product_id = pr.id
    WHERE pi.purchase_id = ?
  `, [purchaseId]);
}

function createPurchase({ supplier_id, items, notes, created_by, store_id }) {
  for (const item of items) {
    const p = queryOne('SELECT id, name FROM products WHERE id = ?', [item.product_id]);
    if (!p) return { success: false, error: 'Produit introuvable' };
    if (!item.quantity || item.quantity <= 0) return { success: false, error: 'Quantité invalide pour ' + p.name };
  }
  const total = items.reduce((s, it) => s + (it.unit_cost || 0) * it.quantity, 0);
  db.run('INSERT INTO purchases (supplier_id, total, notes, created_by, store_id) VALUES (?,?,?,?,?)',
    [supplier_id || null, total, notes || '', created_by || null, store_id || null]);
  const purchaseId = lastId();
  for (const item of items) {
    db.run('INSERT INTO purchase_items (purchase_id, product_id, quantity, unit_cost) VALUES (?,?,?,?)',
      [purchaseId, item.product_id, item.quantity, item.unit_cost || 0]);
    db.run("UPDATE products SET quantity = quantity + ?, updated_at = datetime('now') WHERE id = ?",
      [item.quantity, item.product_id]);
    // Mettre à jour le prix d'achat avec le dernier coût unitaire
    if (item.unit_cost > 0) {
      db.run("UPDATE products SET cost_price = ? WHERE id = ?", [item.unit_cost, item.product_id]);
    }
  }
  save();
  return { success: true, id: purchaseId, total };
}

function deletePurchase(id) {
  const items = queryAll('SELECT * FROM purchase_items WHERE purchase_id = ?', [id]);
  for (const item of items) {
    db.run('UPDATE products SET quantity = MAX(0, quantity - ?) WHERE id = ?', [item.quantity, item.product_id]);
  }
  run('DELETE FROM purchase_items WHERE purchase_id = ?', [id]);
  run('DELETE FROM purchases WHERE id = ?', [id]);
  return { success: true };
}

function getPurchasesForExport({ period, date, month, store_id } = {}) {
  const purchases = getPurchases({ period, date, month, store_id });
  return purchases.map(p => ({ ...p, items: getPurchaseItems(p.id) }));
}

// =============================================================
//  CLIENTS
// =============================================================
function getAllClients() { return queryAll('SELECT * FROM clients ORDER BY name'); }
function getClientById(id) { return queryOne('SELECT * FROM clients WHERE id = ?', [id]); }
function createClient({ name, phone }) {
  db.run('INSERT INTO clients (name, phone) VALUES (?, ?)', [name, phone||'']);
  save();
  return { success: true, id: lastId() };
}
function updateClient(id, { name, phone }) {
  run('UPDATE clients SET name = ?, phone = ? WHERE id = ?', [name, phone||'', id]);
  return { success: true };
}
function deleteClient(id) {
  run('DELETE FROM clients WHERE id = ?', [id]);
  return { success: true };
}

// =============================================================
//  SALES
// =============================================================
function getSales({ period, date, month, store_id } = {}) {
  let where = [];
  const params = [];
  if (period === 'day' && date) { where.push("date(s.date) = ?"); params.push(date); }
  else if (period === 'month' && month) { where.push("strftime('%Y-%m', s.date) = ?"); params.push(month); }
  if (store_id) { where.push("s.store_id = ?"); params.push(store_id); }
  const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  return queryAll(`
    SELECT s.*, c.name as client_name, u.username as created_by_name, st.name as store_name
    FROM sales s
    LEFT JOIN clients c ON s.client_id = c.id
    LEFT JOIN users u ON s.created_by = u.id
    LEFT JOIN stores st ON s.store_id = st.id
    ${whereClause}
    ORDER BY s.date DESC
  `, params);
}

function getSaleItems(saleId) {
  return queryAll(`
    SELECT si.*, p.name as product_name
    FROM sale_items si JOIN products p ON si.product_id = p.id
    WHERE si.sale_id = ?
  `, [saleId]);
}

function createSale({ client_id, items, created_by, discount_type, discount_value, store_id }) {
  for (const item of items) {
    const p = queryOne('SELECT * FROM products WHERE id = ?', [item.product_id]);
    if (!p) return { success: false, error: `Produit ID ${item.product_id} introuvable` };
    if (p.quantity < item.quantity)
      return { success: false, error: `Stock insuffisant pour "${p.name}" (dispo: ${p.quantity})` };
  }

  let subtotal = 0;
  const enriched = items.map(item => {
    const p = queryOne('SELECT * FROM products WHERE id = ?', [item.product_id]);
    const lt = p.price * item.quantity;
    subtotal += lt;
    return { ...item, unit_price: p.price };
  });

  // Calcul de la remise
  let discountAmount = 0;
  const dType = discount_type || null;
  const dValue = Number(discount_value) || 0;

  if (dType === 'percent' && dValue > 0 && dValue <= 100) {
    discountAmount = Math.round(subtotal * dValue / 100);
  } else if (dType === 'fixed' && dValue > 0) {
    discountAmount = Math.min(dValue, subtotal);
  }

  const total = subtotal - discountAmount;

  db.run(
    'INSERT INTO sales (client_id, subtotal, discount_type, discount_value, discount_amount, total, created_by, store_id) VALUES (?,?,?,?,?,?,?,?)',
    [client_id||null, subtotal, dType, dValue, discountAmount, total, created_by||null, store_id||null]
  );
  const saleId = lastId();

  for (const item of enriched) {
    db.run('INSERT INTO sale_items (sale_id, product_id, quantity, unit_price) VALUES (?,?,?,?)',
      [saleId, item.product_id, item.quantity, item.unit_price]);
    db.run("UPDATE products SET quantity = quantity - ?, updated_at = datetime('now') WHERE id = ?",
      [item.quantity, item.product_id]);
  }
  save();
  return { success: true, id: saleId, total, subtotal, discountAmount };
}

function getSaleById(id) {
  return queryOne(`
    SELECT s.*, c.name as client_name, u.username as created_by_name, st.name as store_name
    FROM sales s
    LEFT JOIN clients c ON s.client_id = c.id
    LEFT JOIN users u ON s.created_by = u.id
    LEFT JOIN stores st ON s.store_id = st.id
    WHERE s.id = ?
  `, [id]);
}

function deleteSale(id) {
  const items = queryAll('SELECT * FROM sale_items WHERE sale_id = ?', [id]);
  for (const item of items) {
    db.run('UPDATE products SET quantity = quantity + ? WHERE id = ?', [item.quantity, item.product_id]);
  }
  run('DELETE FROM sale_items WHERE sale_id = ?', [id]);
  run('DELETE FROM sales WHERE id = ?', [id]);
  return { success: true };
}

// =============================================================
//  RETURNS (Retours & Avoirs)
// =============================================================
function getReturns({ period, date, month, store_id } = {}) {
  let where = [];
  const params = [];
  if (period === 'day' && date) { where.push("date(r.created_at) = ?"); params.push(date); }
  else if (period === 'month' && month) { where.push("strftime('%Y-%m', r.created_at) = ?"); params.push(month); }
  if (store_id) { where.push("r.store_id = ?"); params.push(store_id); }
  const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  return queryAll(`
    SELECT r.*, c.name as client_name, u.username as created_by_name, st.name as store_name
    FROM returns r
    LEFT JOIN clients c ON r.client_id = c.id
    LEFT JOIN users u ON r.created_by = u.id
    LEFT JOIN stores st ON r.store_id = st.id
    ${whereClause} ORDER BY r.created_at DESC
  `, params);
}

function getReturnItems(returnId) {
  return queryAll(`
    SELECT ri.*, p.name as product_name
    FROM return_items ri JOIN products p ON ri.product_id = p.id
    WHERE ri.return_id = ?
  `, [returnId]);
}

function getReturnsBySale(saleId) {
  return queryAll('SELECT * FROM returns WHERE sale_id = ?', [saleId]);
}

function createReturn({ sale_id, items, reason, created_by, store_id }) {
  // items = [{ product_id, quantity, unit_price }]
  // Vérifier que la vente existe
  const sale = queryOne('SELECT * FROM sales WHERE id = ?', [sale_id]);
  if (!sale) return { success: false, error: 'Vente introuvable' };

  // Vérifier que les produits font partie de la vente et que les quantités sont valides
  const saleItems = queryAll('SELECT * FROM sale_items WHERE sale_id = ?', [sale_id]);
  const existingReturns = queryAll(`
    SELECT ri.product_id, SUM(ri.quantity) as returned_qty
    FROM return_items ri
    JOIN returns r ON ri.return_id = r.id
    WHERE r.sale_id = ?
    GROUP BY ri.product_id
  `, [sale_id]);

  for (const item of items) {
    const saleItem = saleItems.find(si => si.product_id === item.product_id);
    if (!saleItem) {
      const p = queryOne('SELECT name FROM products WHERE id = ?', [item.product_id]);
      return { success: false, error: `"${p?.name || item.product_id}" ne fait pas partie de cette vente` };
    }
    const alreadyReturned = existingReturns.find(er => er.product_id === item.product_id)?.returned_qty || 0;
    const maxReturnable = saleItem.quantity - alreadyReturned;
    if (item.quantity > maxReturnable) {
      const p = queryOne('SELECT name FROM products WHERE id = ?', [item.product_id]);
      return { success: false, error: `"${p?.name}": max retournable = ${maxReturnable} (${alreadyReturned} déjà retourné(s))` };
    }
    if (item.quantity <= 0) {
      return { success: false, error: 'Quantité invalide' };
    }
  }

  // Calculer le total du retour
  const total = items.reduce((s, it) => s + it.unit_price * it.quantity, 0);

  // Créer le retour
  db.run('INSERT INTO returns (sale_id, client_id, reason, total, created_by, store_id) VALUES (?,?,?,?,?,?)',
    [sale_id, sale.client_id || null, reason || '', total, created_by || null, store_id || sale.store_id || null]);
  const returnId = lastId();

  // Insérer les articles et re-créditer le stock
  for (const item of items) {
    db.run('INSERT INTO return_items (return_id, product_id, quantity, unit_price) VALUES (?,?,?,?)',
      [returnId, item.product_id, item.quantity, item.unit_price]);
    db.run("UPDATE products SET quantity = quantity + ?, updated_at = datetime('now') WHERE id = ?",
      [item.quantity, item.product_id]);
  }

  save();
  return { success: true, id: returnId, total };
}

function deleteReturn(id) {
  // Décrémenter les stocks (annuler le retour)
  const items = queryAll('SELECT * FROM return_items WHERE return_id = ?', [id]);
  for (const item of items) {
    db.run('UPDATE products SET quantity = MAX(0, quantity - ?) WHERE id = ?', [item.quantity, item.product_id]);
  }
  run('DELETE FROM return_items WHERE return_id = ?', [id]);
  run('DELETE FROM returns WHERE id = ?', [id]);
  return { success: true };
}

function getClientCredit(clientId) {
  const totalReturns = queryOne(
    'SELECT COALESCE(SUM(total), 0) as t FROM returns WHERE client_id = ?', [clientId]
  )?.t || 0;
  return { clientId, credit: totalReturns };
}

// =============================================================
//  DASHBOARD + STATISTIQUES
// =============================================================
function getDashboard(storeId) {
  const sf = storeId ? ' AND store_id = ' + Number(storeId) : '';
  const sw = storeId ? ' WHERE store_id = ' + Number(storeId) : '';

  const totalProducts = queryOne('SELECT COUNT(*) as c FROM products')?.c || 0;
  const totalSales = queryOne('SELECT COUNT(*) as c FROM sales WHERE 1=1' + sf)?.c || 0;
  const revenue = queryOne('SELECT COALESCE(SUM(total), 0) as t FROM sales WHERE 1=1' + sf)?.t || 0;
  const lowStock = queryAll('SELECT * FROM products WHERE quantity <= alert_threshold ORDER BY quantity');
  const recentSales = queryAll(`
    SELECT s.id, s.date, s.total, c.name as client_name
    FROM sales s LEFT JOIN clients c ON s.client_id = c.id
    WHERE 1=1${sf.replace('store_id', 's.store_id')}
    ORDER BY s.date DESC LIMIT 7
  `);
  const totalClients = queryOne('SELECT COUNT(*) as c FROM clients')?.c || 0;

  const today = new Date().toISOString().slice(0, 10);
  const todaySales = queryOne("SELECT COUNT(*) as c, COALESCE(SUM(total),0) as t FROM sales WHERE date(date) = ?" + sf, [today]);

  const thisMonth = new Date().toISOString().slice(0, 7);
  const monthSales = queryOne("SELECT COUNT(*) as c, COALESCE(SUM(total),0) as t FROM sales WHERE strftime('%Y-%m', date) = ?" + sf, [thisMonth]);

  const dailyStats = queryAll(`
    SELECT date(date) as day, COUNT(*) as count, COALESCE(SUM(total),0) as total
    FROM sales WHERE date >= date('now', '-6 days')${sf}
    GROUP BY date(date) ORDER BY day
  `);

  const sjoin = storeId ? ` JOIN sales sa ON si.sale_id = sa.id AND sa.store_id = ${Number(storeId)}` : '';
  const topProducts = queryAll(`
    SELECT p.name, SUM(si.quantity) as total_qty, SUM(si.quantity * si.unit_price) as total_revenue
    FROM sale_items si JOIN products p ON si.product_id = p.id${sjoin}
    GROUP BY si.product_id ORDER BY total_qty DESC LIMIT 5
  `);

  const pf = storeId ? ' WHERE store_id = ' + Number(storeId) : '';
  return {
    totalProducts, totalSales, revenue, lowStock, recentSales, totalClients,
    todaySales: { count: todaySales?.c || 0, total: todaySales?.t || 0 },
    monthSales: { count: monthSales?.c || 0, total: monthSales?.t || 0 },
    dailyStats, topProducts,
    totalDiscounts: queryOne('SELECT COALESCE(SUM(discount_amount), 0) as d FROM sales WHERE 1=1' + sf)?.d || 0,
    categoryStats: queryAll(`
      SELECT c.name, c.color, COUNT(p.id) as count, COALESCE(SUM(p.quantity), 0) as total_stock,
             COALESCE(SUM(p.price * p.quantity), 0) as total_value
      FROM categories c LEFT JOIN products p ON p.category_id = c.id
      GROUP BY c.id ORDER BY total_value DESC
    `),
    totalSuppliers: queryOne('SELECT COUNT(*) as c FROM suppliers')?.c || 0,
    totalPurchases: queryOne('SELECT COUNT(*) as c FROM purchases' + pf)?.c || 0,
    totalPurchasesCost: queryOne('SELECT COALESCE(SUM(total), 0) as t FROM purchases' + pf)?.t || 0,
    recentPurchases: queryAll(`
      SELECT p.id, p.date, p.total, s.name as supplier_name
      FROM purchases p LEFT JOIN suppliers s ON p.supplier_id = s.id
      ${pf} ORDER BY p.date DESC LIMIT 5
    `),
    totalReturns: queryOne('SELECT COUNT(*) as c FROM returns' + (storeId ? ' WHERE store_id = ' + Number(storeId) : ''))?.c || 0,
    totalReturnsCost: queryOne('SELECT COALESCE(SUM(total), 0) as t FROM returns' + (storeId ? ' WHERE store_id = ' + Number(storeId) : ''))?.t || 0,
    stockValueCost: queryOne('SELECT COALESCE(SUM(cost_price * quantity), 0) as v FROM products')?.v || 0,
    stockValueSell: queryOne('SELECT COALESCE(SUM(price * quantity), 0) as v FROM products')?.v || 0,
    totalCostSold: queryOne(`
      SELECT COALESCE(SUM(si.quantity * p.cost_price), 0) as c
      FROM sale_items si JOIN products p ON si.product_id = p.id${sjoin}
    `)?.c || 0,
    marginProducts: queryAll(`
      SELECT p.name, p.price, p.cost_price,
        CASE WHEN p.price > 0 THEN ROUND((p.price - p.cost_price) * 100.0 / p.price, 1) ELSE 0 END as margin_pct,
        (p.price - p.cost_price) as margin_unit
      FROM products p WHERE p.cost_price > 0 ORDER BY margin_pct ASC LIMIT 5
    `),
    activePromotions: getActivePromotions().length,
    storeId: storeId || null,
  };
}

// =============================================================
//  PDF DATA
// =============================================================
function getProductsForExport() {
  return queryAll(`
    SELECT p.*, c.name as category_name
    FROM products p LEFT JOIN categories c ON p.category_id = c.id
    ORDER BY c.name, p.name
  `);
}

function getClientsForExport() {
  return queryAll('SELECT * FROM clients ORDER BY name');
}

function getSalesForExport({ period, date, month, store_id } = {}) {
  const sales = getSales({ period, date, month, store_id });
  const result = [];
  for (const sale of sales) {
    const items = getSaleItems(sale.id);
    result.push({ ...sale, items });
  }
  return result;
}

// =============================================================
//  ACTIVITY LOG (Journal d'activité)
// =============================================================
function logActivity(action, category, details, userId, username) {
  try {
    db.run(
      'INSERT INTO activity_log (action, category, details, user_id, username) VALUES (?,?,?,?,?)',
      [action, category, details || '', userId || null, username || '']
    );
    save();
  } catch (e) {
    console.error('[ActivityLog] Erreur:', e.message);
  }
}

function getActivityLog({ limit, offset, category, search, date, month } = {}) {
  let where = [];
  const params = [];

  if (category && category !== 'all') {
    where.push('category = ?');
    params.push(category);
  }
  if (search) {
    where.push('(details LIKE ? OR username LIKE ? OR action LIKE ?)');
    const s = `%${search}%`;
    params.push(s, s, s);
  }
  if (date) {
    where.push("date(created_at) = ?");
    params.push(date);
  } else if (month) {
    where.push("strftime('%Y-%m', created_at) = ?");
    params.push(month);
  }

  const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const lim = limit || 100;
  const off = offset || 0;

  const total = queryOne(`SELECT COUNT(*) as c FROM activity_log ${whereClause}`, params)?.c || 0;

  const logs = queryAll(
    `SELECT * FROM activity_log ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, lim, off]
  );

  return { logs, total, limit: lim, offset: off };
}

function clearActivityLog(beforeDate) {
  if (beforeDate) {
    run("DELETE FROM activity_log WHERE date(created_at) < ?", [beforeDate]);
  } else {
    run("DELETE FROM activity_log");
  }
  return { success: true };
}

function getActivityStats() {
  const today = new Date().toISOString().slice(0, 10);
  const todayCount = queryOne("SELECT COUNT(*) as c FROM activity_log WHERE date(created_at) = ?", [today])?.c || 0;
  const totalCount = queryOne("SELECT COUNT(*) as c FROM activity_log")?.c || 0;
  const byCategory = queryAll(`
    SELECT category, COUNT(*) as count FROM activity_log
    GROUP BY category ORDER BY count DESC
  `);
  const byUser = queryAll(`
    SELECT username, COUNT(*) as count FROM activity_log
    WHERE username != ''
    GROUP BY username ORDER BY count DESC LIMIT 10
  `);
  return { todayCount, totalCount, byCategory, byUser };
}

// =============================================================
//  NOTIFICATIONS
// =============================================================
function checkLowStock() {
  const lowProducts = queryAll(`
    SELECT id, name, quantity, alert_threshold
    FROM products
    WHERE quantity <= alert_threshold AND quantity >= 0
    ORDER BY quantity ASC
  `);

  const newNotifs = [];
  for (const p of lowProducts) {
    // Vérifier si une notification non-lue existe déjà pour ce produit
    const existing = queryOne(
      "SELECT id FROM notifications WHERE product_id = ? AND type = 'low_stock' AND read = 0",
      [p.id]
    );
    if (!existing) {
      const isOut = p.quantity === 0;
      const type = isOut ? 'out_of_stock' : 'low_stock';
      const title = isOut ? 'Rupture de stock' : 'Stock faible';
      const message = isOut
        ? `"${p.name}" est en rupture de stock`
        : `"${p.name}" — ${p.quantity} restant(s) (seuil: ${p.alert_threshold})`;

      db.run('INSERT INTO notifications (type, title, message, product_id) VALUES (?,?,?,?)',
        [type, title, message, p.id]);
      newNotifs.push({ type, title, message, product_name: p.name, quantity: p.quantity });
    }
  }
  if (newNotifs.length > 0) save();
  return newNotifs;
}

function getNotifications({ unreadOnly, limit } = {}) {
  let where = '';
  if (unreadOnly) where = 'WHERE n.read = 0';
  const lim = limit || 50;
  const notifs = queryAll(`
    SELECT n.*, p.name as product_name, p.quantity as current_qty, p.alert_threshold
    FROM notifications n
    LEFT JOIN products p ON n.product_id = p.id
    ${where}
    ORDER BY n.created_at DESC
    LIMIT ?
  `, [lim]);

  const unreadCount = queryOne('SELECT COUNT(*) as c FROM notifications WHERE read = 0')?.c || 0;
  return { notifications: notifs, unreadCount };
}

function markNotificationRead(id) {
  run('UPDATE notifications SET read = 1 WHERE id = ?', [id]);
  return { success: true };
}

function markAllNotificationsRead() {
  run('UPDATE notifications SET read = 1 WHERE read = 0');
  return { success: true };
}

function dismissNotification(id) {
  run('DELETE FROM notifications WHERE id = ?', [id]);
  return { success: true };
}

function clearReadNotifications() {
  run('DELETE FROM notifications WHERE read = 1');
  return { success: true };
}

// =============================================================
//  PROMOTIONS
// =============================================================
function getAllPromotions() {
  return queryAll(`
    SELECT pr.*, p.name as product_name, c.name as category_name, c.color as category_color
    FROM promotions pr
    LEFT JOIN products p ON pr.product_id = p.id
    LEFT JOIN categories c ON pr.category_id = c.id
    ORDER BY pr.active DESC, pr.created_at DESC
  `);
}

function getActivePromotions() {
  const now = new Date().toISOString().slice(0, 10);
  return queryAll(`
    SELECT pr.*, p.name as product_name, c.name as category_name
    FROM promotions pr
    LEFT JOIN products p ON pr.product_id = p.id
    LEFT JOIN categories c ON pr.category_id = c.id
    WHERE pr.active = 1
      AND (pr.start_date IS NULL OR pr.start_date <= ?)
      AND (pr.end_date IS NULL OR pr.end_date >= ?)
    ORDER BY pr.value DESC
  `, [now, now]);
}

function getPromotionForProduct(productId) {
  // Retourne la meilleure promotion active pour un produit donné
  const product = queryOne('SELECT * FROM products WHERE id = ?', [productId]);
  if (!product) return null;

  const now = new Date().toISOString().slice(0, 10);
  // Chercher : promo sur ce produit spécifique, promo sur sa catégorie, promo globale
  const promos = queryAll(`
    SELECT * FROM promotions
    WHERE active = 1
      AND (start_date IS NULL OR start_date <= ?)
      AND (end_date IS NULL OR end_date >= ?)
      AND (
        (scope = 'product' AND product_id = ?) OR
        (scope = 'category' AND category_id = ?) OR
        scope = 'all'
      )
    ORDER BY
      CASE scope WHEN 'product' THEN 1 WHEN 'category' THEN 2 ELSE 3 END,
      value DESC
    LIMIT 1
  `, [now, now, productId, product.category_id || -1]);

  if (promos.length === 0) return null;

  const promo = promos[0];
  let discountedPrice = product.price;
  if (promo.type === 'percent') {
    discountedPrice = Math.round(product.price * (1 - promo.value / 100));
  } else if (promo.type === 'fixed') {
    discountedPrice = Math.max(0, product.price - promo.value);
  }

  return {
    ...promo,
    original_price: product.price,
    discounted_price: discountedPrice,
    savings: product.price - discountedPrice,
  };
}

function createPromotion({ name, type, value, scope, product_id, category_id, start_date, end_date }) {
  try {
    db.run(`INSERT INTO promotions (name, type, value, scope, product_id, category_id, start_date, end_date)
      VALUES (?,?,?,?,?,?,?,?)`,
      [name, type || 'percent', value || 0, scope || 'all',
       product_id || null, category_id || null,
       start_date || null, end_date || null]);
    save();
    return { success: true, id: lastId() };
  } catch (e) { return { success: false, error: e.message }; }
}

function updatePromotion(id, data) {
  const allowed = ['name','type','value','scope','product_id','category_id','start_date','end_date','active'];
  const fields = [], values = [];
  for (const [k,v] of Object.entries(data)) {
    if (allowed.includes(k)) { fields.push(`${k} = ?`); values.push(v); }
  }
  if (!fields.length) return { success: false };
  values.push(id);
  run(`UPDATE promotions SET ${fields.join(', ')} WHERE id = ?`, values);
  return { success: true };
}

function deletePromotion(id) {
  run('DELETE FROM promotions WHERE id = ?', [id]);
  return { success: true };
}

function togglePromotion(id) {
  const p = queryOne('SELECT active FROM promotions WHERE id = ?', [id]);
  if (!p) return { success: false };
  const newActive = p.active ? 0 : 1;
  run('UPDATE promotions SET active = ? WHERE id = ?', [newActive, id]);
  return { success: true, active: newActive };
}

// =============================================================
//  STORES (Multi-boutiques)
// =============================================================
function getAllStores() {
  return queryAll(`
    SELECT s.*,
      (SELECT COUNT(*) FROM sales WHERE store_id = s.id) as sales_count,
      (SELECT COALESCE(SUM(total), 0) FROM sales WHERE store_id = s.id) as total_revenue,
      (SELECT COUNT(*) FROM purchases WHERE store_id = s.id) as purchases_count
    FROM stores s ORDER BY s.is_default DESC, s.name
  `);
}

function getDefaultStore() {
  return queryOne('SELECT * FROM stores WHERE is_default = 1') || queryOne('SELECT * FROM stores LIMIT 1');
}

function createStore({ name, address, phone }) {
  try {
    db.run('INSERT INTO stores (name, address, phone) VALUES (?,?,?)',
      [name, address || '', phone || '']);
    save();
    return { success: true, id: lastId() };
  } catch (e) { return { success: false, error: e.message }; }
}

function updateStore(id, data) {
  const allowed = ['name', 'address', 'phone', 'active'];
  const fields = [], values = [];
  for (const [k, v] of Object.entries(data)) {
    if (allowed.includes(k)) { fields.push(`${k} = ?`); values.push(v); }
  }
  if (!fields.length) return { success: false };
  values.push(id);
  run(`UPDATE stores SET ${fields.join(', ')} WHERE id = ?`, values);
  return { success: true };
}

function deleteStore(id) {
  const store = queryOne('SELECT is_default FROM stores WHERE id = ?', [id]);
  if (store && store.is_default) return { success: false, error: 'Impossible de supprimer la boutique par défaut' };
  // Réassigner les transactions orphelines à la boutique par défaut
  const def = getDefaultStore();
  if (def) {
    run('UPDATE sales SET store_id = ? WHERE store_id = ?', [def.id, id]);
    run('UPDATE purchases SET store_id = ? WHERE store_id = ?', [def.id, id]);
    run('UPDATE returns SET store_id = ? WHERE store_id = ?', [def.id, id]);
  }
  run('DELETE FROM stores WHERE id = ?', [id]);
  return { success: true };
}

function setDefaultStore(id) {
  run('UPDATE stores SET is_default = 0');
  run('UPDATE stores SET is_default = 1 WHERE id = ?', [id]);
  return { success: true };
}

// =============================================================
//  SETTINGS
// =============================================================
function getSetting(k) { return queryOne('SELECT value FROM settings WHERE key = ?', [k])?.value || null; }
function setSetting(k, v) { db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?,?)', [k, v]); save(); }

// =============================================================
//  SEED
// =============================================================
function seedDemoData() {
  if ((queryOne('SELECT COUNT(*) as c FROM products')?.c || 0) > 0)
    return { success: false, error: 'Des données existent déjà' };

  // Catégories
  const cats = [
    ['Matériaux de base', '#e8a838'],
    ['Peinture & Finition', '#42a5f5'],
    ['Électricité', '#f0b429'],
    ['Plomberie', '#3dd68c'],
    ['Toiture & Couverture', '#ef5350'],
  ];
  const catIds = {};
  for (const [name, color] of cats) {
    db.run('INSERT INTO categories (name, color) VALUES (?, ?)', [name, color]);
    catIds[name] = lastId();
  }

  const products = [
    ['Ciment Portland 50kg', 4500, 3200, 120, 20, 'Matériaux de base', '6001234500010'],
    ['Fer à béton 10mm (barre)', 3200, 2400, 85, 15, 'Matériaux de base', '6001234500027'],
    ['Sac de sable 25kg', 1500, 900, 200, 30, 'Matériaux de base', '6001234500034'],
    ['Peinture vinylique 20L', 18500, 13000, 35, 10, 'Peinture & Finition', '6001234500041'],
    ['Tôle ondulée 3m', 8500, 6200, 60, 10, 'Toiture & Couverture', '6001234500058'],
    ['Brique creuse (lot 10)', 2800, 1800, 150, 25, 'Matériaux de base', '6001234500065'],
    ['Tube PVC 110mm', 4200, 2900, 45, 10, 'Plomberie', '6001234500072'],
    ['Câble électrique 2.5mm (100m)', 22000, 16500, 30, 5, 'Électricité', '6001234500089'],
    ['Interrupteur double', 1200, 700, 80, 15, 'Électricité', '6001234500096'],
    ['Robinet mitigeur', 15000, 10500, 25, 5, 'Plomberie', '6001234500102'],
  ];
  for (const [n, p, cp, q, t, cat, bc] of products)
    db.run('INSERT INTO products (name, price, cost_price, quantity, alert_threshold, category_id, barcode) VALUES (?,?,?,?,?,?,?)',
      [n, p, cp, q, t, catIds[cat] || null, bc]);

  const clients = [
    ['Entreprise Diallo & Fils', '77 123 45 67'],
    ['Bâtiment Express SARL', '78 234 56 78'],
    ['Mme Fatou Ndiaye', '76 345 67 89'],
    ['Quincaillerie Centrale', '70 456 78 90'],
  ];
  for (const [n, p] of clients)
    db.run('INSERT INTO clients (name, phone) VALUES (?, ?)', [n, p]);

  // Fournisseurs
  const suppliers = [
    ['SOCOCIM Industries', '33 879 72 00', 'contact@sococim.sn', 'Zone industrielle, Rufisque'],
    ['Ets Mamadou Fer', '77 555 12 34', '', 'Marché Sandaga, Dakar'],
    ['Peintures du Sahel', '78 666 23 45', 'info@peintsahel.sn', 'Route de Ouakam'],
  ];
  for (const [n, ph, em, addr] of suppliers)
    db.run('INSERT INTO suppliers (name, phone, email, address) VALUES (?,?,?,?)', [n, ph, em, addr]);

  save();
  return { success: true };
}

module.exports = {
  initialize, isReady, getDbPath, reloadDb,
  needsSetup, isSetupComplete, completeSetup, createSuperAdmin,
  login, createUser, getAllUsers, deleteUser, toggleUserActive, changePassword,
  getAllProducts, createProduct, updateProduct, deleteProduct, getProductByBarcode, getProductById,
  getAllCategories, createCategory, updateCategory, deleteCategory,
  getAllSuppliers, createSupplier, updateSupplier, deleteSupplier, getSupplierById,
  getPurchases, getPurchaseItems, createPurchase, deletePurchase, getPurchasesForExport,
  getAllClients, createClient, updateClient, deleteClient, getClientById,
  getSales, getSaleItems, createSale, deleteSale, getSaleById,
  getReturns, getReturnItems, getReturnsBySale, createReturn, deleteReturn, getClientCredit,
  getDashboard,
  logActivity, getActivityLog, clearActivityLog, getActivityStats,
  checkLowStock, getNotifications, markNotificationRead, markAllNotificationsRead,
  dismissNotification, clearReadNotifications,
  getAllPromotions, getActivePromotions, getPromotionForProduct,
  createPromotion, updatePromotion, deletePromotion, togglePromotion,
  getAllStores, getDefaultStore, createStore, updateStore, deleteStore, setDefaultStore,
  getProductsForExport, getClientsForExport, getSalesForExport,
  getSetting, setSetting, seedDemoData,
};
