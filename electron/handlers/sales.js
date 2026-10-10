const { formatMoney } = require('../../shared/currency');
const { formatTicket } = require('../../shared/ticket');

const PAYMENT_LABELS = { cash: 'Espèces', mobile: 'Mobile Money', card: 'Carte' };

module.exports = function register(ipcMain, db, log) {
  // Promotions appliquées à l'enregistrement seulement si la licence les inclut.
  const promotionsIncluded = () => (typeof ipcMain.hasFeature === 'function' ? ipcMain.hasFeature('promotions') : false);
  const money = (v) => formatMoney(v, db.getCompany().currency);

  // Journal : ticket, montant, moyen de paiement ; vendu au-delà du stock affiché : à surveiller.
  function logSale(r, d) {
    const n = d.items?.length || 0;
    const short = r.beyondStock?.length ? ` — vendu au-delà du stock : ${r.beyondStock.join(', ')}` : '';
    log('create', 'sale',
      `Vente ${formatTicket(r.register_code, r.ticket_seq)} — ${n} produit(s) — ${money(r.total)} — ${PAYMENT_LABELS[d.payment_method] || PAYMENT_LABELS.cash}${short}`,
      d.created_by, null, { entityType: 'sale', entityId: r.id, alert: Boolean(r.beyondStock?.length) });
  }

  ipcMain.handle('sales:getAll', (_e, f) => db.getSales(f));
  ipcMain.handle('sales:getPaginated', (_e, f) => db.getSalesPaginated(f));
  ipcMain.handle('sales:getById', (_e, id) => db.getSaleById(id));
  ipcMain.handle('sales:getItems', (_e, id) => db.getSaleItems(id));
  ipcMain.handle('sales:create', (e, d) => {
    // e.stationRegister : renseigné par le Poste principal pour une vente d'une Caisse reliée.
    const r = db.createSale(d, { registerCode: e?.stationRegister?.code, applyPromotions: promotionsIncluded() });
    if (r.success) {
      logSale(r, d);
      db.checkLowStock();
    }
    return r;
  });
  // Vente faite hors ligne par une Caisse reliée, envoyée au retour de la connexion.
  ipcMain.handle('sales:createOffline', (e, d) => {
    if (!e?.stationRegister) return { success: false, error: 'Réservé aux caisses reliées' };
    const r = db.createSale(d, { registerCode: e.stationRegister.code, offline: { uid: d.uid, ticketSeq: d.ticket_seq, date: d.date }, applyPromotions: promotionsIncluded() });
    if (r.success && !r.duplicate) {
      logSale(r, d);
      db.checkLowStock();
    } else if (!r.success) {
      log('create', 'sale', `Vente hors ligne refusée (ticket ${formatTicket(e.stationRegister.code, d.ticket_seq)}) : ${r.error}`,
        d.created_by, null, { alert: true, meta: { payload: d } });
    }
    return r;
  });
  ipcMain.handle('sales:delete', (_e, id) => {
    // Gardée au Journal telle qu'elle était : la vente n'existe plus après l'annulation.
    const sale = db.getSaleById(id);
    const items = sale ? db.getSaleItems(id) : [];
    const r = db.deleteSale(id);
    if (r.success) {
      log('delete', 'sale', `Vente ${sale ? formatTicket(sale.register_code, sale.ticket_seq) : `#${id}`} annulée — ${sale ? money(sale.total) : ''} — stocks restaurés`,
        null, null, { alert: true, meta: { sale, items } });
    }
    return r;
  });
};
