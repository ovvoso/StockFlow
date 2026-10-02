module.exports = function register(ipcMain, db, log) {
  // ── PRODUCTS ──────────────────────────────────────────────
  ipcMain.handle('products:getAll', () => db.getAllProducts());
  ipcMain.handle('products:getFiltered', (_e, f) => db.getProductsFiltered(f));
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
