module.exports = function register(ipcMain, db, log, pdf, receipt) {
  // Contexte des documents : Profil entreprise, Boutique de la vente, TVA.
  function getDocContext(storeId) {
    const stores = db.getAllStores();
    return {
      company: db.getCompany(),
      store: stores.find((s) => s.id === storeId) || stores.find((s) => s.is_default) || null,
      tva_enabled: db.getSetting('tva_enabled') === '1',
      tva_rate: Number(db.getSetting('tva_rate') || 0),
      register: db.getRegister(),
    };
  }

  // Chaque PDF reprend le nom, le logo et la devise de l'entreprise.
  function withContext(fn) {
    return async (...args) => {
      pdf.setContext(getDocContext());
      return fn(...args);
    };
  }

  // ── PDF EXPORTS ───────────────────────────────────────────
  ipcMain.handle('pdf:products', withContext(async () => {
    log('export', 'product', 'Export PDF des produits');
    const data = db.getProductsForExport();
    const html = pdf.buildProductsPDF(data);
    return pdf.generatePDF(html, `StockFlow_Produits_${new Date().toISOString().slice(0, 10)}.pdf`);
  }));
  ipcMain.handle('pdf:clients', withContext(async () => {
    log('export', 'client', 'Export PDF des clients');
    const data = db.getClientsForExport();
    const html = pdf.buildClientsPDF(data);
    return pdf.generatePDF(html, `StockFlow_Clients_${new Date().toISOString().slice(0, 10)}.pdf`);
  }));
  ipcMain.handle('pdf:sales', withContext(async (_e, filters) => {
    log('export', 'sale', 'Export PDF des ventes');
    const data = db.getSalesForExport(filters);
    let label = 'Toutes les ventes';
    if (filters?.period === 'day' && filters?.date) label = `Ventes du ${filters.date}`;
    if (filters?.period === 'month' && filters?.month) label = `Ventes de ${filters.month}`;
    const ctx = getDocContext();
    const html = pdf.buildSalesPDF(data, label, { enabled: ctx.tva_enabled, rate: ctx.tva_rate });
    return pdf.generatePDF(html, `StockFlow_Ventes_${new Date().toISOString().slice(0, 10)}.pdf`);
  }));
  ipcMain.handle('pdf:purchases', withContext(async (_e, filters) => {
    log('export', 'purchase', 'Export PDF des achats');
    const data = db.getPurchasesForExport(filters);
    let label = 'Tous les achats';
    if (filters?.period === 'day' && filters?.date) label = `Achats du ${filters.date}`;
    if (filters?.period === 'month' && filters?.month) label = `Achats de ${filters.month}`;
    const html = pdf.buildPurchasesPDF(data, label);
    return pdf.generatePDF(html, `StockFlow_Achats_${new Date().toISOString().slice(0, 10)}.pdf`);
  }));
  ipcMain.handle('pdf:barcodeLabels', withContext(async (_e, productIds) => {
    log('export', 'product', `Export étiquettes codes-barres (${productIds.length} produits)`);
    const products = db.getAllProducts().filter(p => productIds.includes(p.id) && p.barcode);
    const html = pdf.buildBarcodeLabelsPDF(products);
    return pdf.generatePDF(html, `StockFlow_Etiquettes_${new Date().toISOString().slice(0, 10)}.pdf`);
  }));

  // ── REÇU / TICKET DE CAISSE ───────────────────────────────
  // Données d'un ticket, pour qu'une Caisse reliée l'imprime sur sa propre imprimante.
  ipcMain.handle('receipt:data', (_e, saleId) => {
    const sale = db.getSaleById(saleId);
    if (!sale) return null;
    return { sale, items: db.getSaleItems(saleId), ctx: getDocContext(sale.store_id) };
  });

  ipcMain.handle('receipt:print', async (_e, saleId, opts) => {
    const sale = db.getSaleById(saleId);
    if (!sale) return { success: false, error: 'Vente introuvable' };
    return receipt.printReceipt(sale, db.getSaleItems(saleId), getDocContext(sale.store_id), opts);
  });
  ipcMain.handle('receipt:pdf', async (_e, saleId) => {
    const sale = db.getSaleById(saleId);
    if (!sale) return { success: false, error: 'Vente introuvable' };
    return receipt.exportReceiptPDF(sale, db.getSaleItems(saleId), getDocContext(sale.store_id));
  });
};
