const { getDb, save, queryAll, queryOne, run, lastId } = require('./db');

function getSetting(k) {
  return queryOne('SELECT value FROM settings WHERE key = ?', [k])?.value || null;
}

function setSetting(k, v) {
  getDb().run('INSERT OR REPLACE INTO settings (key, value) VALUES (?,?)', [k, v]);
  save();
}

function seedDemoData() {
  if ((queryOne('SELECT COUNT(*) as c FROM products')?.c || 0) > 0)
    return { success: false, error: 'Des données existent déjà' };

  const db = getDb();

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

module.exports = { getSetting, setSetting, seedDemoData };
