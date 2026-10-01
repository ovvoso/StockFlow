import React, { useState, useEffect, useCallback } from 'react';
import Modal from '../components/Modal';
import ConfirmModal from '../components/ConfirmModal';
import Pagination from '../components/Pagination';
import { useAuth } from '../context/AuthContext';
import { useDateFilter } from '../hooks/useDateFilter';
import { fCurrency, fDate } from '../utils/format';
import { useConfirm } from '../hooks/useConfirm';
import { money, currencySymbol } from '../utils/money';
import { useDataRefresh } from '../context/DataRefreshContext';

const PAGE_SIZE = 20;

export default function PurchasesPage({ showToast, storeId }) {
  const { user, isAdmin } = useAuth();
  const { confirm, confirmProps } = useConfirm();
  const [purchasesData, setPurchasesData] = useState({ rows: [], total: 0, totalAmount: 0 });
  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [detailModal, setDetailModal] = useState(null);
  const [detailItems, setDetailItems] = useState([]);
  const [exporting, setExporting] = useState(false);

  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);

  const { filterMode, setFilterMode, filterDate, setFilterDate, filterMonth, setFilterMonth, getFilters }
    = useDateFilter(storeId);

  const [cart, setCart] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState('');
  const [qty, setQty] = useState(1);
  const [unitCost, setUnitCost] = useState(0);
  const [supplierId, setSupplierId] = useState('');
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const [pd, prods, s] = await Promise.all([
      window.api.purchases.getPaginated({ ...getFilters(), limit: PAGE_SIZE, offset: page * PAGE_SIZE }),
      window.api.products.getAll(),
      window.api.suppliers.getAll(),
    ]);
    setPurchasesData(pd); setProducts(prods); setSuppliers(s);
    setLoading(false);
  }, [getFilters, page]);

  useEffect(() => { load(); }, [load]);
  useDataRefresh(load);

  // ── Panier d'achat ──────────────────────────────────────────
  function addToCart() {
    if (!selectedProduct) return;
    const pid = Number(selectedProduct);
    const prod = products.find(p => p.id === pid);
    if (!prod) return;
    if (qty <= 0) { showToast('Quantité invalide', 'error'); return; }

    const existing = cart.find(c => c.product_id === pid);
    if (existing) {
      setCart(cart.map(c => c.product_id === pid
        ? { ...c, quantity: c.quantity + qty, unit_cost: unitCost }
        : c
      ));
    } else {
      setCart([...cart, {
        product_id: pid,
        product_name: prod.name,
        unit_cost: unitCost,
        quantity: qty,
      }]);
    }
    setSelectedProduct(''); setQty(1); setUnitCost(0);
  }

  function removeFromCart(pid) {
    setCart(cart.filter(c => c.product_id !== pid));
  }

  const cartTotal = cart.reduce((s, c) => s + c.unit_cost * c.quantity, 0);

  // ── Pré-remplir le coût unitaire quand on choisit un produit ──
  function handleProductSelect(value) {
    setSelectedProduct(value);
    if (value) {
      const prod = products.find(p => p.id === Number(value));
      if (prod) setUnitCost(prod.price); // Pré-remplir avec le prix de vente
    }
  }

  async function handleCreatePurchase() {
    if (cart.length === 0) { showToast('Ajoutez au moins un produit', 'error'); return; }
    const r = await window.api.purchases.create({
      supplier_id: supplierId ? Number(supplierId) : null,
      items: cart.map(c => ({ product_id: c.product_id, quantity: c.quantity, unit_cost: c.unit_cost })),
      notes,
      created_by: user?.id,
      store_id: storeId || null,
    });
    if (r.success) {
      showToast(`Achat enregistré — ${money(r.total)} — Stocks mis à jour`, 'success');
      setCart([]); setSupplierId(''); setNotes(''); setModalOpen(false); load();
    } else {
      showToast(r.error, 'error');
    }
  }

  async function viewDetail(purchase) {
    setDetailItems(await window.api.purchases.getItems(purchase.id));
    setDetailModal(purchase);
  }

  async function handleDelete(id) {
    if (!await confirm('Annuler cet achat ? Les stocks seront décrémentés.')) return;
    await window.api.purchases.delete(id);
    showToast('Achat annulé, stocks décrémentés', 'success'); load();
  }

  async function handleExportPDF() {
    setExporting(true);
    const r = await window.api.pdf.purchases(getFilters());
    if (r.success) showToast('PDF exporté', 'success');
    else if (r.error !== 'Annulé') showToast(r.error, 'error');
    setExporting(false);
  }

  useEffect(() => { setPage(0); }, [filterMode, filterDate, filterMonth]);

  const { rows: paginated, total, totalAmount } = purchasesData;
  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Achats / Approvisionnement</h1>
          <p className="page__sub">{total} achats — Total : {money(totalAmount)}</p>
        </div>
        <div className="page__actions">
          <button className="btn btn--ghost" onClick={handleExportPDF} disabled={exporting}>
            {exporting ? 'Export…' : '📄 PDF'}
          </button>
          <button className="btn btn--primary" onClick={() => setModalOpen(true)}>+ Nouvel achat</button>
        </div>
      </div>

      {/* Filtres */}
      <div className="filters-bar">
        <div className="filters-bar__group">
          <button className={`filter-btn ${filterMode === 'all' ? 'filter-btn--active' : ''}`}
            onClick={() => setFilterMode('all')}>Tous</button>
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

      {/* Table */}
      <div className="card card--table">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>#</th><th>Date</th><th>Fournisseur</th><th>Enregistré par</th><th className="num">Total ({currencySymbol()})</th><th></th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" className="table__loading">Chargement…</td></tr>
              ) : total === 0 ? (
                <tr><td colSpan="6" className="table__empty">Aucun achat pour cette période</td></tr>
              ) : paginated.map(p => (
                <tr key={p.id}>
                  <td className="mono muted">#{p.id}</td>
                  <td className="mono">{fDate(p.date)}</td>
                  <td className="td-bold">{p.supplier_name || '—'}</td>
                  <td className="muted">{p.created_by_name || '—'}</td>
                  <td className="num mono td-bold">{fCurrency(p.total)}</td>
                  <td className="td-actions">
                    <button className="btn-sm btn-sm--edit" onClick={() => viewDetail(p)}>Détails</button>
                    {isAdmin && <button className="btn-sm btn-sm--danger" onClick={() => handleDelete(p.id)}>Annuler</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Pagination page={page} totalPages={totalPages} total={total} pageSize={PAGE_SIZE} onPageChange={setPage} />

      <ConfirmModal {...confirmProps} />
      {/* Modal nouvel achat */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Nouvel achat" width="700px">
        <div className="sale-form">
          <div className="form-row">
            <div className="form-group" style={{ flex: 2 }}>
              <label>Fournisseur (optionnel)</label>
              <select value={supplierId} onChange={e => setSupplierId(e.target.value)}>
                <option value="">— Sans fournisseur —</option>
                {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ flex: 3 }}>
              <label>Notes</label>
              <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Bon de commande, remarques…" />
            </div>
          </div>

          <label className="form-label-inline">Ajouter des produits au panier</label>
          <div className="barcode-scan-row" style={{ marginBottom: 8 }}>
            <input type="text" placeholder="Scanner un code-barres…" className="barcode-scan-input"
              onKeyDown={async (e) => {
                if (e.key === 'Enter' && e.target.value.trim()) {
                  const bc = e.target.value.trim();
                  const prod = await window.api.products.getByBarcode(bc);
                  if (prod) { handleProductSelect(String(prod.id)); e.target.value = ''; }
                  else { showToast(`Code "${bc}" non reconnu`, 'error'); }
                  e.target.value = '';
                }
              }} />
          </div>
          <div className="purchase-add">
            <select value={selectedProduct} onChange={e => handleProductSelect(e.target.value)} className="purchase-add__select">
              <option value="">Sélectionner un produit…</option>
              {products.map(p => (
                <option key={p.id} value={p.id}>{p.name}{p.barcode ? ` [${p.barcode}]` : ''} (stock: {p.quantity})</option>
              ))}
            </select>
            <div className="purchase-add__field">
              <small>Qté</small>
              <input type="number" min="1" value={qty} onChange={e => setQty(Math.max(1, Number(e.target.value)))} />
            </div>
            <div className="purchase-add__field">
              <small>Coût unit. ({currencySymbol()})</small>
              <input type="number" min="0" value={unitCost} onChange={e => setUnitCost(Math.max(0, Number(e.target.value)))} />
            </div>
            <button className="btn btn--primary" onClick={addToCart} type="button">+</button>
          </div>

          {cart.length > 0 && (
            <div className="cart">
              <table className="table table--compact">
                <thead>
                  <tr><th>Produit</th><th className="num">Coût unit.</th><th className="num">Qté</th><th className="num">Sous-total</th><th></th></tr>
                </thead>
                <tbody>
                  {cart.map(c => (
                    <tr key={c.product_id}>
                      <td>{c.product_name}</td>
                      <td className="num mono">{fCurrency(c.unit_cost)}</td>
                      <td className="num mono">{c.quantity}</td>
                      <td className="num mono td-bold">{fCurrency(c.unit_cost * c.quantity)}</td>
                      <td><button className="btn-icon btn-icon--danger" onClick={() => removeFromCart(c.product_id)}>✕</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="cart__total">
                <span>Total achat</span>
                <span className="cart__total-value">{money(cartTotal)}</span>
              </div>
            </div>
          )}

          <div className="purchase-info-box">
            Les stocks des produits seront automatiquement incrémentés après validation.
          </div>

          <div className="modal-form__actions">
            <button className="btn btn--ghost" onClick={() => setModalOpen(false)}>Annuler</button>
            <button className="btn btn--primary" onClick={handleCreatePurchase}>Valider l'achat</button>
          </div>
        </div>
      </Modal>

      {/* Modal détail */}
      <Modal isOpen={!!detailModal} onClose={() => setDetailModal(null)} title={detailModal ? `Achat #${detailModal.id}` : ''}>
        {detailModal && (
          <div>
            <p className="detail-row"><strong>Date :</strong> {fDate(detailModal.date)}</p>
            <p className="detail-row"><strong>Fournisseur :</strong> {detailModal.supplier_name || 'Non renseigné'}</p>
            <p className="detail-row"><strong>Enregistré par :</strong> {detailModal.created_by_name || '—'}</p>
            {detailModal.notes && <p className="detail-row"><strong>Notes :</strong> {detailModal.notes}</p>}
            <div className="table-wrap" style={{ marginTop: 16 }}>
              <table className="table table--compact">
                <thead><tr><th>Produit</th><th className="num">Coût unit.</th><th className="num">Qté</th><th className="num">Total</th></tr></thead>
                <tbody>
                  {detailItems.map(i => (
                    <tr key={i.id}>
                      <td>{i.product_name}</td>
                      <td className="num mono">{fCurrency(i.unit_cost)}</td>
                      <td className="num mono">{i.quantity}</td>
                      <td className="num mono td-bold">{fCurrency(i.unit_cost * i.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="cart__total" style={{ marginTop: 12 }}>
              <span>Total</span>
              <span className="cart__total-value">{money(detailModal.total)}</span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
