// Champs d'un produit suivis dans le Journal (avant → après).
const PRODUCT_FIELDS = {
  name: 'Nom', price: 'Prix', cost_price: "Prix d'achat", quantity: 'Stock', alert_threshold: "Seuil d'alerte",
  barcode: 'Code-barres', tax_mode: 'TVA', category_id: 'Catégorie',
};

module.exports = function register(ipcMain, db, log) {
  // ── PRODUCTS ──────────────────────────────────────────────
  ipcMain.handle('products:getAll', () => db.getAllProducts());
  ipcMain.handle('products:getFiltered', (_e, f) => db.getProductsFiltered(f));
  ipcMain.handle('products:create', (_e, d) => {
    const r = db.createProduct(d);
    if (r.success) log('create', 'product', `Produit "${d.name}" ajouté (qté: ${d.quantity || 0}, prix: ${d.price || 0})`, null, null, { entityType: 'product', entityId: r.id });
    return r;
  });
  ipcMain.handle('products:update', (_e, id, d) => {
    const p = db.getProductById(id);
    const r = db.updateProduct(id, d);
    if (r.success) {
      // Avant → après ; prix et stock modifiés à la main : à surveiller.
      const after = db.getProductById(id);
      const changes = Object.entries(PRODUCT_FIELDS)
        .filter(([k]) => p && after && String(p[k] ?? '') !== String(after[k] ?? ''))
        .map(([k, label]) => ({ label, before: p[k], after: after[k] }));
      const sensitive = changes.some((c) => c.label === PRODUCT_FIELDS.price || c.label === PRODUCT_FIELDS.quantity);
      const summary = changes.length ? changes.map((c) => `${c.label} ${c.before ?? '—'} → ${c.after ?? '—'}`).join(', ') : 'modifié';
      log('update', 'product', `Produit "${after?.name || p?.name || id}" : ${summary}`, null, null,
        { entityType: 'product', entityId: id, meta: { changes }, alert: sensitive });
      db.checkLowStock();
    }
    return r;
  });
  ipcMain.handle('products:delete', (_e, id) => {
    const p = db.getProductById(id);
    const r = db.deleteProduct(id);
    if (r.success) log('delete', 'product', `Produit "${p?.name || id}" supprimé`, null, null, { meta: { product: p } });
    return r;
  });
  ipcMain.handle('products:getByBarcode', (_e, barcode) => db.getProductByBarcode(barcode));
  ipcMain.handle('products:getChanges', (_e, since) => db.getProductChanges(since));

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
};
