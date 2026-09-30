// ============================================================
//  StockFlow — Générateur PDF (Electron natif)
//  Utilise BrowserWindow.printToPDF — aucune dépendance externe
// ============================================================
const { BrowserWindow, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

const { formatMoney } = require('../shared/currency');

function formatNum(n) {
  return Number(n).toLocaleString('fr-FR');
}

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function baseCSS() {
  return `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11px; color: #1a1a2e; padding: 32px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; padding-bottom: 16px; border-bottom: 2px solid #e8a838; }
    .header h1 { font-size: 22px; font-weight: 800; color: #1a1a2e; }
    .header h1 span { color: #e8a838; }
    .header .meta { text-align: right; font-size: 10px; color: #666; }
    .subtitle { font-size: 14px; font-weight: 600; color: #444; margin-bottom: 16px; }
    .stats { display: flex; gap: 16px; margin-bottom: 20px; }
    .stat-box { flex: 1; background: #f8f9fb; border: 1px solid #e2e5ec; border-radius: 6px; padding: 12px; text-align: center; }
    .stat-box .val { font-size: 18px; font-weight: 800; color: #1a1a2e; }
    .stat-box .lbl { font-size: 9px; color: #888; text-transform: uppercase; letter-spacing: 0.5px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
    th { background: #1a1a2e; color: #fff; padding: 8px 10px; text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.3px; font-weight: 600; }
    td { padding: 7px 10px; border-bottom: 1px solid #e8ecf0; font-size: 11px; }
    tr:nth-child(even) { background: #f8f9fb; }
    .num { text-align: right; font-family: 'Courier New', monospace; }
    .warning { color: #d32f2f; font-weight: 600; }
    .footer { margin-top: 24px; padding-top: 12px; border-top: 1px solid #ddd; font-size: 9px; color: #999; text-align: center; }
    .sale-block { margin-bottom: 18px; border: 1px solid #e2e5ec; border-radius: 6px; overflow: hidden; }
    .sale-header { background: #f0f1f5; padding: 8px 12px; display: flex; justify-content: space-between; font-weight: 600; font-size: 11px; }
    .sale-block table { margin: 0; }
    .sale-total { text-align: right; padding: 8px 12px; font-weight: 700; background: #f8f9fb; border-top: 1px solid #e2e5ec; }
    .page-break { page-break-before: always; }
  `;
}

// Contexte du document en cours : Profil entreprise (nom, logo, devise).
let company = {};
function setContext(ctx) { company = ctx?.company || {}; }
function money(n) { return formatMoney(n, company.currency); }
function esc(v) {
  return String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function header(title, subtitle) {
  const now = new Date();
  const brand = company.name
    ? `<h1 style="display:flex;align-items:center;gap:10px;">${company.logo ? `<img src="${company.logo}" alt="" style="max-height:40px;max-width:120px;"/>` : ''}${esc(company.name)}</h1>`
    : '<h1>Stock<span>Flow</span></h1>';
  return `
    <div class="header">
      <div>
        ${brand}
        <div class="subtitle">${title}</div>
      </div>
      <div class="meta">
        ${subtitle ? `<div>${subtitle}</div>` : ''}
        <div>Généré le ${now.toLocaleDateString('fr-FR')} à ${now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</div>
      </div>
    </div>
  `;
}

function footer() {
  return `<div class="footer">${company.name ? `${esc(company.name)} — ` : ''}Généré avec StockFlow</div>`;
}

// ── PRODUITS (groupés par catégorie, avec marge) ─────────────
function buildProductsPDF(products) {
  const totalValue = products.reduce((s, p) => s + p.price * p.quantity, 0);
  const totalCostValue = products.reduce((s, p) => s + (p.cost_price || 0) * p.quantity, 0);
  const lowStock = products.filter(p => p.quantity <= p.alert_threshold).length;
  const avgMargin = totalValue > 0 ? ((totalValue - totalCostValue) / totalValue * 100).toFixed(1) : 0;

  const groups = {};
  for (const p of products) {
    const cat = p.category_name || 'Non classé';
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(p);
  }

  let tableHTML = '';
  let counter = 0;
  for (const [catName, items] of Object.entries(groups)) {
    tableHTML += `<tr><td colspan="8" style="background:#1a1a2e;color:#fff;font-weight:700;font-size:11px;padding:8px 10px;letter-spacing:.3px;">${catName} (${items.length})</td></tr>`;
    for (const p of items) {
      counter++;
      const margin = p.cost_price > 0 ? ((p.price - p.cost_price) / p.price * 100).toFixed(1) : '—';
      const marginColor = margin !== '—' ? (parseFloat(margin) >= 20 ? '#1a9a5a' : parseFloat(margin) >= 10 ? '#b8860b' : '#d32f2f') : '#888';
      tableHTML += `<tr>
        <td>${counter}</td>
        <td><strong>${p.name}</strong></td>
        <td class="num">${formatNum(p.price)}</td>
        <td class="num" style="color:#888">${p.cost_price ? formatNum(p.cost_price) : '—'}</td>
        <td class="num" style="color:${marginColor};font-weight:600">${margin}${margin !== '—' ? '%' : ''}</td>
        <td class="num">${p.quantity}</td>
        <td class="num">${formatNum(p.price * p.quantity)}</td>
        <td>${p.quantity <= p.alert_threshold ? '<span class="warning">⚠ Faible</span>' : '✓ OK'}</td>
      </tr>`;
    }
  }

  const catCount = Object.keys(groups).length;

  return `<!DOCTYPE html><html><head><style>${baseCSS()}</style></head><body>
    ${header('Rapport des produits', `${products.length} produits — ${catCount} catégories`)}
    <div class="stats">
      <div class="stat-box"><div class="val">${products.length}</div><div class="lbl">Produits</div></div>
      <div class="stat-box"><div class="val">${money(totalValue)}</div><div class="lbl">Valeur vente</div></div>
      <div class="stat-box"><div class="val">${money(totalCostValue)}</div><div class="lbl">Valeur coût</div></div>
      <div class="stat-box"><div class="val">${avgMargin}%</div><div class="lbl">Marge moyenne</div></div>
      <div class="stat-box"><div class="val ${lowStock > 0 ? 'warning' : ''}">${lowStock}</div><div class="lbl">Stock faible</div></div>
    </div>
    <table>
      <thead><tr><th>#</th><th>Produit</th><th class="num">P. Vente</th><th class="num">P. Achat</th><th class="num">Marge</th><th class="num">Qté</th><th class="num">Valeur</th><th>Statut</th></tr></thead>
      <tbody>${tableHTML}</tbody>
    </table>
    ${footer()}
  </body></html>`;
}

// ── CLIENTS ─────────────────────────────────────────────────
function buildClientsPDF(clients) {
  return `<!DOCTYPE html><html><head><style>${baseCSS()}</style></head><body>
    ${header('Liste des clients', `${clients.length} clients`)}
    <table>
      <thead><tr><th>#</th><th>Nom</th><th>Téléphone</th><th>Date d'ajout</th></tr></thead>
      <tbody>
        ${clients.map((c, i) => `<tr>
          <td>${i+1}</td>
          <td><strong>${c.name}</strong></td>
          <td>${c.phone || '—'}</td>
          <td>${formatDate(c.created_at)}</td>
        </tr>`).join('')}
      </tbody>
    </table>
    ${footer()}
  </body></html>`;
}

// ── VENTES ──────────────────────────────────────────────────
function buildSalesPDF(sales, periodLabel, tva) {
  const totalRevenue = sales.reduce((s, sale) => s + sale.total, 0);
  const totalDiscounts = sales.reduce((s, sale) => s + (sale.discount_amount || 0), 0);
  const tvaEnabled = tva?.enabled && tva?.rate > 0;
  const tvaRateDec = tvaEnabled ? tva.rate / 100 : 0;

  let totalTvaAll = 0;

  const salesHTML = sales.map(sale => {
    const hasDiscount = sale.discount_amount > 0;
    const discountInfo = hasDiscount
      ? (sale.discount_type === 'percent'
        ? `Remise ${sale.discount_value}% (-${money(sale.discount_amount)})`
        : `Remise -${money(sale.discount_amount)}`)
      : '';

    let saleTva = 0;
    if (tvaEnabled) {
      for (const it of (sale.items || [])) {
        if (it.tax_mode !== 'exempt') {
          saleTva += it.unit_price * it.quantity * tvaRateDec / (1 + tvaRateDec);
        }
      }
      totalTvaAll += saleTva;
    }

    return `
    <div class="sale-block">
      <div class="sale-header">
        <span>Vente #${sale.id} — ${formatDate(sale.date)}</span>
        <span>${sale.client_name || 'Sans client'}${sale.created_by_name ? ' — par ' + sale.created_by_name : ''}</span>
      </div>
      <table>
        <thead><tr><th>Produit</th><th class="num">Prix unitaire</th><th class="num">Qté</th><th class="num">Total</th></tr></thead>
        <tbody>
          ${(sale.items || []).map(it => `<tr>
            <td>${it.product_name}${it.tax_mode === 'exempt' ? ' <em style="color:#888;font-size:9px;">(exonéré)</em>' : ''}</td>
            <td class="num">${money(it.unit_price)}</td>
            <td class="num">${it.quantity}</td>
            <td class="num">${money(it.unit_price * it.quantity)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
      ${hasDiscount ? `
        <div class="sale-subtotal">Sous-total : ${money(sale.subtotal || (sale.total + sale.discount_amount))}</div>
        <div class="sale-discount">${discountInfo}</div>
      ` : ''}
      ${tvaEnabled ? `
        <div class="sale-subtotal">Total HT : ${money(Math.round(sale.total - saleTva))}</div>
        <div class="sale-subtotal">TVA ${tva.rate}% : ${money(Math.round(saleTva))}</div>
      ` : ''}
      <div class="sale-total">Total TTC : ${money(sale.total)}</div>
    </div>
  `}).join('');

  return `<!DOCTYPE html><html><head><style>${baseCSS()}
    .sale-subtotal { text-align: right; padding: 6px 12px; font-size: 11px; color: #666; background: #f8f9fb; }
    .sale-discount { text-align: right; padding: 4px 12px; font-size: 11px; color: #d32f2f; background: #fff5f5; font-weight: 600; }
  </style></head><body>
    ${header('Rapport des ventes', periodLabel || 'Toutes les ventes')}
    <div class="stats">
      <div class="stat-box"><div class="val">${sales.length}</div><div class="lbl">Ventes</div></div>
      <div class="stat-box"><div class="val">${money(totalRevenue)}</div><div class="lbl">Chiffre d'affaires TTC</div></div>
      ${tvaEnabled ? `<div class="stat-box"><div class="val">${money(Math.round(totalRevenue - totalTvaAll))}</div><div class="lbl">Total HT</div></div>` : ''}
      ${tvaEnabled ? `<div class="stat-box"><div class="val">${money(Math.round(totalTvaAll))}</div><div class="lbl">TVA ${tva.rate}% collectée</div></div>` : ''}
      ${totalDiscounts > 0 ? `<div class="stat-box"><div class="val warning">${money(totalDiscounts)}</div><div class="lbl">Remises accordées</div></div>` : ''}
    </div>
    ${salesHTML || '<p>Aucune vente pour cette période.</p>'}
    ${footer()}
  </body></html>`;
}

// ── ACHATS (Purchases) ──────────────────────────────────────
function buildPurchasesPDF(purchases, periodLabel) {
  const totalCost = purchases.reduce((s, p) => s + p.total, 0);

  const purchasesHTML = purchases.map(purchase => `
    <div class="sale-block">
      <div class="sale-header">
        <span>Achat #${purchase.id} — ${formatDate(purchase.date)}</span>
        <span>${purchase.supplier_name || 'Sans fournisseur'}${purchase.created_by_name ? ' — par ' + purchase.created_by_name : ''}</span>
      </div>
      <table>
        <thead><tr><th>Produit</th><th class="num">Coût unitaire</th><th class="num">Qté</th><th class="num">Total</th></tr></thead>
        <tbody>
          ${(purchase.items || []).map(it => `<tr>
            <td>${it.product_name}</td>
            <td class="num">${money(it.unit_cost)}</td>
            <td class="num">${it.quantity}</td>
            <td class="num">${money(it.unit_cost * it.quantity)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
      <div class="sale-total">Total : ${money(purchase.total)}</div>
      ${purchase.notes ? `<div style="padding:6px 12px;font-size:10px;color:#666;background:#f8f9fb;">Note : ${purchase.notes}</div>` : ''}
    </div>
  `).join('');

  return `<!DOCTYPE html><html><head><style>${baseCSS()}</style></head><body>
    ${header('Rapport des achats', periodLabel || 'Tous les achats')}
    <div class="stats">
      <div class="stat-box"><div class="val">${purchases.length}</div><div class="lbl">Achats</div></div>
      <div class="stat-box"><div class="val">${money(totalCost)}</div><div class="lbl">Coût total</div></div>
    </div>
    ${purchasesHTML || '<p>Aucun achat pour cette période.</p>'}
    ${footer()}
  </body></html>`;
}

// ── GENERATE PDF ────────────────────────────────────────────
async function generatePDF(htmlContent, defaultName) {
  const win = new BrowserWindow({
    show: false,
    width: 800,
    height: 600,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  });

  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(htmlContent));

  // Petit délai pour le rendu
  await new Promise(r => setTimeout(r, 500));

  const pdfBuffer = await win.webContents.printToPDF({
    printBackground: true,
    pageSize: 'A4',
    margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 },
  });

  win.close();

  const { filePath } = await dialog.showSaveDialog({
    title: 'Enregistrer le PDF',
    defaultPath: defaultName,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });

  if (!filePath) return { success: false, error: 'Annulé' };

  fs.writeFileSync(filePath, pdfBuffer);
  return { success: true, path: filePath };
}

// ── ÉTIQUETTES CODES-BARRES ─────────────────────────────────
function buildBarcodeLabelsPDF(products) {
  const labelsHTML = products.map(p => `
    <div class="label">
      <div class="label-name">${p.name}</div>
      <svg class="label-barcode" id="bc-${p.id}"></svg>
      <div class="label-code">${p.barcode}</div>
      <div class="label-price">${money(p.price)}</div>
    </div>
  `).join('');

  // Script JsBarcode via CDN inline simplifié — on génère le SVG côté HTML
  const barcodeScript = products.map(p => `
    try {
      JsBarcode("#bc-${p.id}", "${p.barcode}", {
        format: "CODE128", width: 1.5, height: 50,
        displayValue: false, margin: 0
      });
    } catch(e) {}
  `).join('\n');

  return `<!DOCTYPE html><html><head>
    <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body { font-family: Arial, sans-serif; padding: 10mm; }
      .labels { display: flex; flex-wrap: wrap; gap: 4mm; }
      .label {
        width: 62mm; height: 30mm; border: 1px solid #ccc;
        border-radius: 2mm; padding: 2mm 3mm;
        display: flex; flex-direction: column; align-items: center;
        justify-content: center; page-break-inside: avoid;
      }
      .label-name { font-size: 8pt; font-weight: 700; text-align: center;
        overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
        max-width: 100%; margin-bottom: 1mm; }
      .label-barcode { max-width: 54mm; height: 14mm; }
      .label-code { font-size: 7pt; font-family: monospace; color: #555; margin-top: 1mm; }
      .label-price { font-size: 10pt; font-weight: 800; margin-top: 0.5mm; }
    </style>
  </head><body>
    <div class="labels">${labelsHTML}</div>
    <script>${barcodeScript}</script>
  </body></html>`;
}

module.exports = { setContext, buildProductsPDF, buildClientsPDF, buildSalesPDF, buildPurchasesPDF, buildBarcodeLabelsPDF, generatePDF };
