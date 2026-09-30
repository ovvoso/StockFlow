module.exports = function register(ipcMain, db, log, pdf, receipt) {
  function getStoreInfo() {
    return {
      store_name: db.getSetting('store_name'), store_address: db.getSetting('store_address'),
      store_phone: db.getSetting('store_phone'), store_thanks: db.getSetting('store_thanks'),
      tva_enabled: db.getSetting('tva_enabled') === '1',
      tva_rate: Number(db.getSetting('tva_rate') || 0),
    };
  }

  // ── PDF EXPORTS ───────────────────────────────────────────
  ipcMain.handle('pdf:products', async () => {
    log('export', 'product', 'Export PDF des produits');
    const data = db.getProductsForExport();
    const html = pdf.buildProductsPDF(data);
    return pdf.generatePDF(html, `StockFlow_Produits_${new Date().toISOString().slice(0, 10)}.pdf`);
  });
  ipcMain.handle('pdf:clients', async () => {
    log('export', 'client', 'Export PDF des clients');
    const data = db.getClientsForExport();
    const html = pdf.buildClientsPDF(data);
    return pdf.generatePDF(html, `StockFlow_Clients_${new Date().toISOString().slice(0, 10)}.pdf`);
  });
  ipcMain.handle('pdf:sales', async (_e, filters) => {
    log('export', 'sale', 'Export PDF des ventes');
    const data = db.getSalesForExport(filters);
    let label = 'Toutes les ventes';
    if (filters?.period === 'day' && filters?.date) label = `Ventes du ${filters.date}`;
    if (filters?.period === 'month' && filters?.month) label = `Ventes de ${filters.month}`;
    const si = getStoreInfo();
    const html = pdf.buildSalesPDF(data, label, { enabled: si.tva_enabled, rate: si.tva_rate });
    return pdf.generatePDF(html, `StockFlow_Ventes_${new Date().toISOString().slice(0, 10)}.pdf`);
  });
  ipcMain.handle('pdf:purchases', async (_e, filters) => {
    log('export', 'purchase', 'Export PDF des achats');
    const data = db.getPurchasesForExport(filters);
    let label = 'Tous les achats';
    if (filters?.period === 'day' && filters?.date) label = `Achats du ${filters.date}`;
    if (filters?.period === 'month' && filters?.month) label = `Achats de ${filters.month}`;
    const html = pdf.buildPurchasesPDF(data, label);
    return pdf.generatePDF(html, `StockFlow_Achats_${new Date().toISOString().slice(0, 10)}.pdf`);
  });
  ipcMain.handle('pdf:barcodeLabels', async (_e, productIds) => {
    log('export', 'product', `Export étiquettes codes-barres (${productIds.length} produits)`);
    const products = db.getAllProducts().filter(p => productIds.includes(p.id) && p.barcode);
    const html = pdf.buildBarcodeLabelsPDF(products);
    return pdf.generatePDF(html, `StockFlow_Etiquettes_${new Date().toISOString().slice(0, 10)}.pdf`);
  });

  // ── REÇU / TICKET DE CAISSE ───────────────────────────────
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
};
