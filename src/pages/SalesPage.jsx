import React, { useState, useEffect, useCallback } from 'react';
import { FileText, Printer } from 'lucide-react';
import Modal from '../components/Modal';
import ScanInput from '../components/ScanInput';
import ConfirmModal from '../components/ConfirmModal';
import Pagination from '../components/Pagination';
import { useAuth } from '../context/AuthContext';
import { useDateFilter } from '../hooks/useDateFilter';
import { fCurrency, fDate } from '../utils/format';
import { useConfirm } from '../hooks/useConfirm';
import { money, currencySymbol } from '../utils/money';
import { formatTicket } from '../../shared/ticket';
import { useDataRefresh } from '../context/DataRefreshContext';

const PAGE_SIZE = 20;

export default function SalesPage({ showToast, storeId }) {
  const { user, isAdmin } = useAuth();
  const { confirm, confirmProps } = useConfirm();
  const [salesData, setSalesData] = useState({ rows: [], total: 0, totalAmount: 0, totalDiscounts: 0 });
  const [products, setProducts] = useState([]);
  const [clients, setClients] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [detailModal, setDetailModal] = useState(null);
  const [detailItems, setDetailItems] = useState([]);
  const [exporting, setExporting] = useState(false);
  const [receiptModal, setReceiptModal] = useState(null);
  const [printing, setPrinting] = useState(false);

  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);

  const { filterMode, setFilterMode, filterDate, setFilterDate, filterMonth, setFilterMonth, getFilters }
    = useDateFilter(storeId);

  // Panier
  const [cart, setCart] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState('');
  const [qty, setQty] = useState(1);
  const [clientId, setClientId] = useState('');

  // Remise
  const [discountType, setDiscountType] = useState('none');
  const [discountValue, setDiscountValue] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    const [sd, p, c] = await Promise.all([
      window.api.sales.getPaginated({ ...getFilters(), limit: PAGE_SIZE, offset: page * PAGE_SIZE }),
      window.api.products.getAll(),
      window.api.clients.getAll(),
    ]);
    setSalesData(sd); setProducts(p); setClients(c);
    setLoading(false);
  }, [getFilters, page]);

  useEffect(() => { load(); }, [load]);
  useDataRefresh(load);

  // ── Panier ─────────────────────────────────────────────────
  async function addToCart(pid = Number(selectedProduct), addQty = qty) {
    if (!pid) return;
    const prod = products.find(p => p.id === pid);
    if (!prod) return;
    const existing = cart.find(c => c.product_id === pid);
    const cur = existing ? existing.quantity : 0;
    if (cur + addQty > prod.quantity) {
      showToast(`Stock insuffisant pour "${prod.name}" (dispo: ${prod.quantity})`, 'error');
      return;
    }
    // Vérifier promotion active
    const promo = await window.api.promotions.getForProduct(pid);
    const finalPrice = promo ? promo.discounted_price : prod.price;

    if (existing) {
      setCart(cart.map(c => c.product_id === pid ? { ...c, quantity: c.quantity + addQty } : c));
    } else {
      setCart([...cart, {
        product_id: pid, product_name: prod.name,
        unit_price: finalPrice, original_price: prod.price,
        has_promo: !!promo, promo_name: promo ? promo.name : '',
        quantity: addQty,
      }]);
    }
    setSelectedProduct(''); setQty(1);
  }

  function removeFromCart(pid) { setCart(cart.filter(c => c.product_id !== pid)); }

  // ── Calculs panier + remise ────────────────────────────────
  const subtotal = cart.reduce((s, c) => s + c.unit_price * c.quantity, 0);

  let discountAmount = 0;
  if (discountType === 'percent' && discountValue > 0 && discountValue <= 100) {
    discountAmount = Math.round(subtotal * discountValue / 100);
  } else if (discountType === 'fixed' && discountValue > 0) {
    discountAmount = Math.min(discountValue, subtotal);
  }
  const finalTotal = subtotal - discountAmount;

  async function handleCreateSale() {
    if (cart.length === 0) { showToast('Ajoutez au moins un produit', 'error'); return; }
    const r = await window.api.sales.create({
      client_id: clientId ? Number(clientId) : null,
      items: cart.map(c => ({ product_id: c.product_id, quantity: c.quantity })),
      created_by: user?.id,
      discount_type: discountType !== 'none' ? discountType : null,
      discount_value: discountType !== 'none' ? discountValue : 0,
      store_id: storeId || null,
    });
    if (r.success) {
      const msg = r.discountAmount > 0
        ? `Ticket ${formatTicket(r.register_code, r.ticket_seq)} — ${money(r.total)} (remise : ${money(r.discountAmount)})`
        : `Ticket ${formatTicket(r.register_code, r.ticket_seq)} — ${money(r.total)}`;
      showToast(msg, 'success');
      setCart([]); setClientId(''); setDiscountType('none'); setDiscountValue(0);
      setModalOpen(false);
      setReceiptModal(r.id);
      load();
    } else showToast(r.error, 'error');
  }

  async function viewDetail(sale) {
    setDetailItems(await window.api.sales.getItems(sale.id));
    setDetailModal(sale);
  }

  async function handleDelete(id) {
    if (!await confirm('Annuler cette vente ? Les stocks seront restaurés.')) return;
    await window.api.sales.delete(id);
    showToast('Vente annulée, stocks restaurés', 'success'); load();
  }

  async function handleExportPDF() {
    setExporting(true);
    const r = await window.api.pdf.sales(getFilters());
    if (r.success) showToast('PDF exporté', 'success');
    else if (r.error !== 'Annulé') showToast(r.error, 'error');
    setExporting(false);
  }

  // ── Ticket de caisse ───────────────────────────────────────
  async function handlePrintReceipt(saleId) {
    setPrinting(true);
    showToast("Cette application ne prend pas en charge l'apercu avant impression", 'info');
    const r = await window.api.receipt.print(saleId);
    if (r.success) showToast('Ticket envoyé à l\'imprimante', 'success');
    else if (r.error !== 'Impression annulée') showToast(r.error, 'error');
    setPrinting(false);
  }

  async function handleReceiptPDF(saleId) {
    setPrinting(true);
    const r = await window.api.receipt.pdf(saleId);
    if (r.success) showToast('Reçu PDF enregistré', 'success');
    else if (r.error !== 'Annulé') showToast(r.error, 'error');
    setPrinting(false);
  }

  useEffect(() => { setPage(0); }, [filterMode, filterDate, filterMonth]);

  const { rows: paginated, total, totalAmount, totalDiscounts } = salesData;
  const totalPages = Math.ceil(total / PAGE_SIZE);

  function discountLabel(sale) {
    if (!sale.discount_type || !sale.discount_amount) return null;
    if (sale.discount_type === 'percent') return `-${sale.discount_value}%`;
    return `-${money(sale.discount_amount)}`;
  }

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Ventes</h1>
          <p className="page__sub">
            {total} ventes — Total : {money(totalAmount)}
            {totalDiscounts > 0 && <span className="muted"> (remises : {money(totalDiscounts)})</span>}
          </p>
        </div>
        <div className="page__actions">
          <button className="btn btn--ghost" onClick={handleExportPDF} disabled={exporting}>
            {exporting ? 'Export…' : <><FileText size={16} aria-hidden="true" /> Exporter PDF</>}
          </button>
          <button className="btn btn--primary" onClick={() => setModalOpen(true)}>+ Nouvelle vente</button>
        </div>
      </div>

      {/* Filtres */}
      <div className="filters-bar">
        <div className="filters-bar__group">
          <button className={`filter-btn ${filterMode === 'all' ? 'filter-btn--active' : ''}`}
            onClick={() => setFilterMode('all')}>Toutes</button>
          <button className={`filter-btn ${filterMode === 'day' ? 'filter-btn--active' : ''}`}
            onClick={() => setFilterMode('day')}>Par jour</button>
          <button className={`filter-btn ${filterMode === 'month' ? 'filter-btn--active' : ''}`}
            onClick={() => setFilterMode('month')}>Par mois</button>
        </div>
        {filterMode === 'day' && (
          <input type="date" value={filterDate} onChange={e => setFilterDate(e.target.value)} className="filter-input" />
        )}
        {filterMode === 'month' && (
          <input type="month" value={filterMonth} onChange={e => setFilterMonth(e.target.value)} className="filter-input" />
        )}
      </div>

      {/* Table des ventes */}
      <div className="card card--table">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Ticket</th><th>Date</th><th>Client</th><th>Vendeur</th><th className="num">Remise</th><th className="num">Total ({currencySymbol()})</th><th></th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="7" className="table__loading">Chargement…</td></tr>
              ) : total === 0 ? (
                <tr><td colSpan="7" className="table__empty">Aucune vente pour cette période</td></tr>
              ) : paginated.map(s => (
                <tr key={s.id}>
                  <td className="mono muted">{formatTicket(s.register_code, s.ticket_seq)}</td>
                  <td className="mono">{fDate(s.date)}</td>
                  <td>{s.client_name || '—'}</td>
                  <td className="muted">{s.created_by_name || '—'}</td>
                  <td className="num">
                    {discountLabel(s)
                      ? <span className="badge badge--discount">{discountLabel(s)}</span>
                      : <span className="muted">—</span>}
                  </td>
                  <td className="num mono td-bold">{fCurrency(s.total)}</td>
                  <td className="td-actions">
                    <button className="btn-sm btn-sm--receipt" onClick={() => handlePrintReceipt(s.id)} disabled={printing} title="Imprimer le reçu" aria-label="Imprimer le reçu"><Printer size={15} aria-hidden="true" /></button>
                    <button className="btn-sm btn-sm--edit" onClick={() => viewDetail(s)}>Détails</button>
                    {isAdmin && <button className="btn-sm btn-sm--danger" onClick={() => handleDelete(s.id)}>Annuler</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Pagination page={page} totalPages={totalPages} total={total} pageSize={PAGE_SIZE} onPageChange={setPage} />

      <ConfirmModal {...confirmProps} />
      {/* Modal nouvelle vente */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Nouvelle vente" width="720px">
        <div className="sale-form">
          <div className="form-group">
            <label>Client (optionnel)</label>
            <select value={clientId} onChange={e => setClientId(e.target.value)}>
              <option value="">— Sans client —</option>
              {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="barcode-scan-row" style={{ marginBottom: 8 }}>
            <ScanInput onScan={async (code) => {
              const prod = await window.api.products.getByBarcode(code);
              if (!prod) showToast(`Code "${code}" non reconnu`, 'error');
              else if (prod.quantity <= 0) showToast(`Stock épuisé pour "${prod.name}"`, 'error');
              else addToCart(prod.id, 1);
            }} />
          </div>
          <div className="sale-form__add">
            <select value={selectedProduct} onChange={e => setSelectedProduct(e.target.value)} className="sale-form__select">
              <option value="">Sélectionner un produit…</option>
              {products.filter(p => p.quantity > 0).map(p => (
                <option key={p.id} value={p.id}>{p.name}{p.barcode ? ` [${p.barcode}]` : ''} — {money(p.price)} (stock: {p.quantity})</option>
              ))}
            </select>
            <input type="number" min="1" value={qty} onChange={e => setQty(Math.max(1, Number(e.target.value)))} className="sale-form__qty" />
            <button className="btn btn--primary" onClick={() => addToCart()} type="button">Ajouter</button>
          </div>

          {cart.length > 0 && (
            <>
              <div className="cart">
                <table className="table table--compact">
                  <thead><tr><th>Produit</th><th className="num">Prix</th><th className="num">Qté</th><th className="num">Sous-total</th><th></th></tr></thead>
                  <tbody>
                    {cart.map(c => (
                      <tr key={c.product_id}>
                        <td>
                          {c.product_name}
                          {c.has_promo && <span className="promo-tag">★ {c.promo_name}</span>}
                        </td>
                        <td className="num mono">
                          {c.has_promo && c.original_price !== c.unit_price && (
                            <span className="price-original">{fCurrency(c.original_price)}</span>
                          )}
                          <span className={c.has_promo ? 'promo-price' : ''}>{fCurrency(c.unit_price)}</span>
                        </td>
                        <td className="num mono">{c.quantity}</td>
                        <td className="num mono td-bold">{fCurrency(c.unit_price * c.quantity)}</td>
                        <td><button className="btn-icon btn-icon--danger" onClick={() => removeFromCart(c.product_id)}>✕</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Section remise */}
                <div className="discount-section">
                  <div className="discount-section__header">
                    <span className="discount-section__label">Remise</span>
                    <div className="discount-toggle">
                      <button className={`discount-toggle__btn ${discountType === 'none' ? 'discount-toggle__btn--active' : ''}`}
                        onClick={() => { setDiscountType('none'); setDiscountValue(0); }}>Aucune</button>
                      <button className={`discount-toggle__btn ${discountType === 'percent' ? 'discount-toggle__btn--active' : ''}`}
                        onClick={() => setDiscountType('percent')}>%</button>
                      <button className={`discount-toggle__btn ${discountType === 'fixed' ? 'discount-toggle__btn--active' : ''}`}
                        onClick={() => setDiscountType('fixed')}>Montant fixe</button>
                    </div>
                  </div>
                  {discountType !== 'none' && (
                    <div className="discount-section__input">
                      <input
                        type="number"
                        min="0"
                        max={discountType === 'percent' ? 100 : subtotal}
                        value={discountValue}
                        onChange={e => setDiscountValue(Math.max(0, Number(e.target.value)))}
                        placeholder={discountType === 'percent' ? 'Ex: 10' : 'Ex: 5000'}
                      />
                      <span className="discount-section__unit">
                        {discountType === 'percent' ? '%' : 'F'}
                      </span>
                      {discountAmount > 0 && (
                        <span className="discount-section__preview">
                          = -{money(discountAmount)}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Totaux */}
                <div className="cart__totals">
                  {(() => {
                    const promoSavings = cart.reduce((s, c) => s + (c.has_promo ? (c.original_price - c.unit_price) * c.quantity : 0), 0);
                    return promoSavings > 0 ? (
                      <div className="cart__total-line cart__total-line--promo">
                        <span>★ Économies promotions</span>
                        <span className="mono">-{money(promoSavings)}</span>
                      </div>
                    ) : null;
                  })()}
                  {discountAmount > 0 && (
                    <>
                      <div className="cart__total-line">
                        <span>Sous-total</span>
                        <span className="mono">{money(subtotal)}</span>
                      </div>
                      <div className="cart__total-line cart__total-line--discount">
                        <span>Remise {discountType === 'percent' ? `(${discountValue}%)` : ''}</span>
                        <span className="mono">-{money(discountAmount)}</span>
                      </div>
                    </>
                  )}
                  <div className="cart__total">
                    <span>Total à payer</span>
                    <span className="cart__total-value">{money(finalTotal)}</span>
                  </div>
                </div>
              </div>
            </>
          )}

          <div className="modal-form__actions">
            <button className="btn btn--ghost" onClick={() => setModalOpen(false)}>Annuler</button>
            <button className="btn btn--primary" onClick={handleCreateSale}>Valider la vente</button>
          </div>
        </div>
      </Modal>

      {/* Modal détail */}
      <Modal isOpen={!!detailModal} onClose={() => setDetailModal(null)} title={detailModal ? `Ticket ${formatTicket(detailModal.register_code, detailModal.ticket_seq)}` : ''}>
        {detailModal && (
          <div>
            <p className="detail-row"><strong>Date :</strong> {fDate(detailModal.date)}</p>
            <p className="detail-row"><strong>Client :</strong> {detailModal.client_name || 'Non renseigné'}</p>
            <p className="detail-row"><strong>Vendeur :</strong> {detailModal.created_by_name || '—'}</p>
            {detailModal.discount_amount > 0 && (
              <p className="detail-row">
                <strong>Remise :</strong>{' '}
                <span className="badge badge--discount">
                  {detailModal.discount_type === 'percent'
                    ? `${detailModal.discount_value}% (-${money(detailModal.discount_amount)})`
                    : `-${money(detailModal.discount_amount)}`}
                </span>
              </p>
            )}
            <div className="table-wrap" style={{ marginTop: 16 }}>
              <table className="table table--compact">
                <thead><tr><th>Produit</th><th className="num">Prix</th><th className="num">Qté</th><th className="num">Total</th></tr></thead>
                <tbody>
                  {detailItems.map(i => (
                    <tr key={i.id}>
                      <td>{i.product_name}</td>
                      <td className="num mono">{fCurrency(i.unit_price)}</td>
                      <td className="num mono">{i.quantity}</td>
                      <td className="num mono td-bold">{fCurrency(i.unit_price * i.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="cart__totals" style={{ marginTop: 12 }}>
              {detailModal.discount_amount > 0 && (
                <>
                  <div className="cart__total-line">
                    <span>Sous-total</span>
                    <span className="mono">{money(detailModal.subtotal || (detailModal.total + detailModal.discount_amount))}</span>
                  </div>
                  <div className="cart__total-line cart__total-line--discount">
                    <span>Remise</span>
                    <span className="mono">-{money(detailModal.discount_amount)}</span>
                  </div>
                </>
              )}
              <div className="cart__total">
                <span>Total</span>
                <span className="cart__total-value">{money(detailModal.total)}</span>
              </div>
            </div>

            {/* Boutons ticket de caisse */}
            <div className="receipt-actions">
              <button className="btn btn--ghost" onClick={() => handlePrintReceipt(detailModal.id)} disabled={printing}>
                <Printer size={16} aria-hidden="true" /> {printing ? 'Impression…' : 'Imprimer le reçu'}
              </button>
              <button className="btn btn--ghost" onClick={() => handleReceiptPDF(detailModal.id)} disabled={printing}>
                <FileText size={16} aria-hidden="true" /> {printing ? 'Export…' : 'Reçu PDF'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal ticket de caisse après vente */}
      <Modal isOpen={!!receiptModal} onClose={() => setReceiptModal(null)} title="Vente enregistrée">
        <div className="receipt-confirm">
          <div className="receipt-confirm__icon">✓</div>
          <p className="receipt-confirm__text">La vente a été enregistrée avec succès.</p>
          <p className="receipt-confirm__sub">Souhaitez-vous générer un ticket de caisse ?</p>
          <div className="receipt-confirm__actions">
            <button className="btn btn--primary" onClick={() => { handlePrintReceipt(receiptModal); setReceiptModal(null); }} disabled={printing}>
              <Printer size={16} aria-hidden="true" /> Imprimer le ticket
            </button>
            <button className="btn btn--ghost" onClick={() => { handleReceiptPDF(receiptModal); setReceiptModal(null); }} disabled={printing}>
              <FileText size={16} aria-hidden="true" /> Enregistrer en PDF
            </button>
            <button className="btn btn--ghost" onClick={() => setReceiptModal(null)}>
              Passer
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
