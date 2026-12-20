// ============================================================
//  StockFlow — Générateur de Tickets de Caisse
//  Format: 80mm thermique (302px @ 96dpi)
//  Modes: impression directe + export PDF
// ============================================================
const { BrowserWindow, dialog } = require('electron');
const fs = require('fs');

const { formatAmount, formatMoney } = require('../shared/currency');
const { formatTicket } = require('../shared/ticket');
const { pickPrinter, printerProblem } = require('./printing');

// Imprimante choisie sur ce poste (electron/handlers/printer.js).
let getPrinter = () => null;
function configure(opts) { getPrinter = opts.getPrinter; }

const TICKET_WIDTH = 302; // 80mm en pixels @ 96dpi
const PAY_LABELS = { cash: 'Espèces', mobile: 'Mobile Money', card: 'Carte' };

// Devise du ticket en cours (fixée au début de buildReceiptHTML).
let currency = null;
function fmt(n) { return formatAmount(n, currency); }
function money(n) { return formatMoney(n, currency); }

function esc(v) {
  return String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function fmtDate(d) {
  const dt = new Date(d);
  return dt.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
    + ' ' + dt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

// ── Construction du HTML ticket ──────────────────────────────
// ctx : { company (Profil entreprise), store (Boutique de la vente), register (Caisse du poste), tva_enabled, tva_rate }
function buildReceiptHTML(sale, items, ctx) {
  const company = ctx?.company || {};
  const branch = ctx?.store || {};
  currency = company.currency;
  // En-tête : l'entreprise, puis les coordonnées de la boutique où la vente a eu lieu.
  const store = {
    name: esc(company.name || 'StockFlow'),
    branch: branch.is_default ? '' : esc(branch.name),
    address: esc(branch.address || company.address),
    phone: esc(branch.phone || company.phone),
    taxId: esc(company.taxId),
    rccm: esc(company.rccm),
    logo: company.receiptShowLogo && company.logo ? company.logo : '',
    thanks: esc(company.receiptThanks || 'Merci de votre visite !'),
    tvaEnabled: ctx?.tva_enabled || false,
    tvaRate: ctx?.tva_rate || 0,
  };

  const itemsHTML = items.map(it => {
    const lineTotal = it.unit_price * it.quantity;
    return `
      <div class="item">
        <div class="item-name">${it.product_name}${it.tax_mode === 'exempt' ? ' <span style="font-size:9px;color:#888;">(exonéré)</span>' : ''}</div>
        <div class="item-detail">
          <span>${it.quantity} x ${fmt(it.unit_price)}</span>
          <span class="item-total">${fmt(lineTotal)}</span>
        </div>
      </div>
    `;
  }).join('');

  const totalItems = items.reduce((s, it) => s + it.quantity, 0);

  // TVA breakdown
  let tvaSectionHTML = '';
  if (store.tvaEnabled && store.tvaRate > 0) {
    const tvaRateDec = store.tvaRate / 100;
    let totalTva = 0;
    for (const it of items) {
      if (it.tax_mode !== 'exempt') {
        totalTva += it.unit_price * it.quantity * tvaRateDec / (1 + tvaRateDec);
      }
    }
    const totalHT = sale.total - totalTva;
    tvaSectionHTML = `
      <div class="total-row"><span>Total HT</span><span>${money(Math.round(totalHT))}</span></div>
      <div class="total-row"><span>TVA ${store.tvaRate}%</span><span>${money(Math.round(totalTva))}</span></div>
    `;
  }

  return `<!DOCTYPE html>
<html><head><meta charset="UTF-8"/>
<style>
  @page { size: 80mm auto; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: 'Courier New', 'Consolas', monospace;
    font-size: 12px;
    width: ${TICKET_WIDTH}px;
    color: #000;
    background: #fff;
    padding: 12px 10px;
    line-height: 1.4;
  }
  .center { text-align: center; }
  .bold { font-weight: bold; }
  .store-name { font-size: 18px; font-weight: bold; letter-spacing: 1px; margin-bottom: 2px; }
  .store-info { font-size: 10px; color: #444; margin-bottom: 2px; }
  .divider { border: none; border-top: 1px dashed #999; margin: 8px 0; }
  .divider-thick { border: none; border-top: 2px solid #000; margin: 8px 0; }
  .receipt-meta { font-size: 11px; }
  .receipt-meta div { display: flex; justify-content: space-between; margin-bottom: 1px; }
  .item { margin-bottom: 6px; }
  .item-name { font-size: 12px; font-weight: bold; }
  .item-detail { display: flex; justify-content: space-between; font-size: 11px; color: #333; }
  .item-total { font-weight: bold; }
  .total-section { margin-top: 4px; }
  .total-row { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 2px; }
  .total-row.grand { font-size: 16px; font-weight: bold; border-top: 2px solid #000; padding-top: 6px; margin-top: 4px; }
  .footer { font-size: 10px; color: #666; margin-top: 6px; }
  .thanks { font-size: 13px; font-weight: bold; margin-top: 10px; }
  .barcode { font-family: 'Libre Barcode 39', monospace; font-size: 32px; letter-spacing: 2px; margin-top: 6px; }
  .cut-line { border: none; border-top: 1px dashed #ccc; margin-top: 16px; }
</style>
</head><body>

  <!-- En-tête boutique -->
  <div class="center">
    ${store.logo ? `<img src="${store.logo}" alt="" style="display:block;max-width:140px;max-height:70px;margin:0 auto 6px;filter:grayscale(1);"/>` : ''}
    <div class="store-name">${store.name}</div>
    ${store.branch ? `<div class="store-info">${store.branch}</div>` : ''}
    ${store.address ? `<div class="store-info">${store.address}</div>` : ''}
    ${store.phone ? `<div class="store-info">Tél : ${store.phone}</div>` : ''}
    ${store.taxId ? `<div class="store-info">NIF : ${store.taxId}</div>` : ''}
    ${store.rccm ? `<div class="store-info">RCCM : ${store.rccm}</div>` : ''}
  </div>

  <hr class="divider-thick"/>

  <!-- Infos transaction -->
  <div class="receipt-meta">
    <div><span>Ticket N°</span><span class="bold">${formatTicket(sale.register_code, sale.ticket_seq ?? sale.id)}</span></div>
    ${sale.register_code ? `<div><span>Caisse</span><span>${esc(sale.register_code === ctx?.register?.code ? ctx.register.name : sale.register_code)}</span></div>` : ''}
    <div><span>Date</span><span>${fmtDate(sale.date)}</span></div>
    ${sale.client_name ? `<div><span>Client</span><span>${sale.client_name}</span></div>` : ''}
    ${sale.created_by_name ? `<div><span>Vendeur</span><span>${sale.created_by_name}</span></div>` : ''}
  </div>

  <hr class="divider"/>

  <!-- Articles -->
  ${itemsHTML}

  <hr class="divider"/>

  <!-- Totaux -->
  <div class="total-section">
    <div class="total-row">
      <span>Articles</span>
      <span>${totalItems}</span>
    </div>
    ${tvaSectionHTML}
    <div class="total-row grand">
      <span>TOTAL TTC</span>
      <span>${money(sale.total)}</span>
    </div>
    <div class="total-row"><span>Payé par</span><span>${PAY_LABELS[sale.payment_method] || 'Espèces'}${sale.payment_ref ? ` (${esc(sale.payment_ref)})` : ''}</span></div>
  </div>

  <hr class="divider"/>

  <!-- Pied de page -->
  <div class="center footer">
    <div class="thanks">${store.thanks}</div>
    <div style="margin-top:6px;">Conservez ce reçu comme preuve d'achat</div>
    <div style="margin-top:2px;">${new Date().toLocaleDateString('fr-FR')}</div>
  </div>

  <hr class="cut-line"/>

</body></html>`;
}

// ── Impression directe (imprimante thermique ou standard) ────
// Un ticket à la fois, dans l'ordre des ventes.
let queue = Promise.resolve();
function printHtml(html, opts) {
  const job = queue.then(() => printNow(html, opts)).catch((err) => ({ success: false, error: err.message }));
  queue = job;
  return job;
}

/**
 * Impression directe sur l'imprimante du poste, sans fenêtre Windows. Sans
 * imprimante utilisable : `dialog` ouvre la fenêtre Windows (impression demandée à
 * la main), sinon le motif est renvoyé et l'encaissement continue.
 */
async function printNow(html, { dialog: allowDialog = false } = {}) {
  const win = new BrowserWindow({
    show: false, width: TICKET_WIDTH + 40, height: 800,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  });
  try {
    const { printer, code, error } = pickPrinter(await win.webContents.getPrintersAsync(), getPrinter());
    if (!printer && !(allowDialog && code === 'NO_PRINTER')) return { success: false, code, error };
    const problem = printerProblem(printer);
    if (problem) return { success: false, code: 'PRINTER_ERROR', error: problem };

    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    // Longueur du papier = longueur du ticket : pas de papier blanc déroulé.
    const px = await win.webContents.executeJavaScript(
      'Promise.all([...document.images].map((i) => i.decode().catch(() => {}))).then(() => Math.ceil(document.body.getBoundingClientRect().height))');
    const height = Math.max(90000, Math.ceil((px + 24) / 96 * 25400));
    return await new Promise((resolve) => {
      win.webContents.print(
        { silent: Boolean(printer), deviceName: printer?.name, printBackground: true, pageSize: { width: 80000, height }, margins: { marginType: 'none' } },
        (success, reason) => {
          if (success) resolve({ success: true });
          else if (!printer) resolve({ success: false, error: 'Impression annulée' });
          else resolve({ success: false, code: 'PRINTER_ERROR', error: "L'imprimante ne répond pas" });
          if (reason && !success) console.error('[Impression]', reason);
        },
      );
    });
  } finally {
    win.destroy();
  }
}

function printReceipt(sale, items, storeInfo, opts) {
  return printHtml(buildReceiptHTML(sale, items, storeInfo), opts);
}

/** Petit ticket d'essai, depuis le choix de l'imprimante. */
function printTest() {
  return printHtml(`<!doctype html><meta charset="utf-8"><style>*{margin:0}body{width:${TICKET_WIDTH}px;padding:16px 10px;text-align:center;font:14px 'Courier New',monospace}b{font-size:20px}</style><b>StockFlow</b><p>Imprimante prête</p>`);
}

// ── Export PDF du ticket ──────────────────────────────────────
async function exportReceiptPDF(sale, items, storeInfo) {
  const html = buildReceiptHTML(sale, items, storeInfo);

  const win = new BrowserWindow({
    show: false,
    width: TICKET_WIDTH + 40,
    height: 800,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  });

  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  await new Promise(r => setTimeout(r, 400));

  const pdfBuffer = await win.webContents.printToPDF({
    printBackground: true,
    pageSize: { width: 80, height: 200 }, // mm
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
  });

  win.close();

  const { filePath } = await dialog.showSaveDialog({
    title: 'Enregistrer le reçu',
    defaultPath: `Recu_${String(sale.id).padStart(6, '0')}.pdf`,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });

  if (!filePath) return { success: false, error: 'Annulé' };
  fs.writeFileSync(filePath, pdfBuffer);
  return { success: true, path: filePath };
}

// ── Ticket Z (clôture d'une session de caisse) ────────────────
// Remis au caissier : fond, ventes par moyen de paiement, mouvements et espèces
// comptées. Ni attendu ni écart : le comptage se fait à l'aveugle.
const METHOD_LABELS = { cash: 'Espèces', mobile: 'Mobile Money', card: 'Carte' };

function fmtDateTime(sqlDate) {
  if (!sqlDate) return '';
  return fmtDate(sqlDate.includes('T') ? sqlDate : `${sqlDate.replace(' ', 'T')}Z`);
}

function buildZHTML(z, ctx) {
  const company = ctx?.company || {};
  currency = company.currency;
  const rows = Object.entries(z.byMethod).map(([m, v]) => `
    <div class="total-row"><span>${METHOD_LABELS[m]} (${v.count})</span><span>${money(v.total)}</span></div>`).join('');
  const salesTotal = Object.values(z.byMethod).reduce((n, v) => n + v.total, 0);
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"/><style>
  @page { size: 80mm auto; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Courier New', Consolas, monospace; font-size: 12px; width: ${TICKET_WIDTH}px; padding: 12px 10px; color: #000; background: #fff; line-height: 1.5; }
  .center { text-align: center; } .bold { font-weight: bold; }
  .title { font-size: 18px; font-weight: bold; letter-spacing: 2px; margin: 4px 0; }
  .divider { border: none; border-top: 1px dashed #000; margin: 8px 0; }
  .divider-thick { border: none; border-top: 2px solid #000; margin: 8px 0; }
  .total-row { display: flex; justify-content: space-between; }
  .grand { font-size: 15px; font-weight: bold; }
  .sign { margin-top: 26px; display: flex; justify-content: space-between; font-size: 11px; }
</style></head><body>
  <div class="center">
    <div class="bold">${esc(company.name || 'StockFlow')}</div>
    <div class="title">TICKET Z</div>
    <div>Clôture n° ${z.id}</div>
  </div>
  <hr class="divider-thick"/>
  <div class="total-row"><span>Caisse</span><span>${esc(z.registerCode)}</span></div>
  <div class="total-row"><span>Caissier</span><span>${esc(z.user || '')}</span></div>
  <div class="total-row"><span>Ouverture</span><span>${fmtDateTime(z.openedAt)}</span></div>
  <div class="total-row"><span>Clôture</span><span>${fmtDateTime(z.closedAt)}</span></div>
  <hr class="divider"/>
  <div class="total-row bold"><span>Fond de caisse</span><span>${money(z.openingFloat)}</span></div>
  <hr class="divider"/>
  ${rows}
  <div class="total-row bold"><span>Total des ventes</span><span>${money(salesTotal)}</span></div>
  <hr class="divider"/>
  <div class="total-row"><span>Entrées d'espèces</span><span>${money(z.cashIn)}</span></div>
  <div class="total-row"><span>Sorties d'espèces</span><span>${money(z.cashOut)}</span></div>
  <hr class="divider-thick"/>
  <div class="total-row grand"><span>ESPÈCES COMPTÉES</span><span>${money(z.counted)}</span></div>
  <div class="sign"><span>Caissier</span><span>Responsable</span></div>
</body></html>`;
}

function printZ(z, ctx) {
  return printHtml(buildZHTML(z, ctx), { dialog: true });
}

module.exports = { configure, printTest, buildReceiptHTML, printReceipt, exportReceiptPDF, buildZHTML, printZ };
