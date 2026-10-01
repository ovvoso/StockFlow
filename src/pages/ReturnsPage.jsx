import React, { useState, useEffect, useCallback } from 'react';
import Modal from '../components/Modal';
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

export default function ReturnsPage({ showToast, storeId }) {
  const { user, isAdmin } = useAuth();
  const { confirm, confirmProps } = useConfirm();
  const [returnsData, setReturnsData] = useState({ rows: [], total: 0, totalAmount: 0 });
  const [detailModal, setDetailModal] = useState(null);
  const [detailItems, setDetailItems] = useState([]);
  const [createModal, setCreateModal] = useState(false);

  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);

  const { filterMode, setFilterMode, filterDate, setFilterDate, filterMonth, setFilterMonth, getFilters }
    = useDateFilter(storeId);

  const [saleIdInput, setSaleIdInput] = useState('');
  const [saleData, setSaleData] = useState(null);
  const [saleItems, setSaleItems] = useState([]);
  const [existingReturns, setExistingReturns] = useState([]);
  const [returnItems, setReturnItems] = useState([]);
  const [reason, setReason] = useState('');
  const [loadingSale, setLoadingSale] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setReturnsData(await window.api.returns.getPaginated({ ...getFilters(), limit: PAGE_SIZE, offset: page * PAGE_SIZE }));
    setLoading(false);
  }, [getFilters, page]);

  useEffect(() => { load(); }, [load]);
  useDataRefresh(load);

  // ── Chercher une vente ────────────────────────────────────
  async function handleSearchSale() {
    if (!saleIdInput.trim()) { showToast('Entrez le numéro du ticket', 'error'); return; }

    setLoadingSale(true);
    try {
      // Numéro imprimé sur le ticket : « C1-000042 », ou « 42 » pour la caisse du poste.
      const sale = await window.api.sales.findByTicket(saleIdInput);
      if (!sale) {
        showToast(`Ticket ${saleIdInput.trim()} introuvable`, 'error');
        setLoadingSale(false);
        return;
      }
      const id = sale.id;
      const items = await window.api.sales.getItems(id);
      const prevReturns = await window.api.returns.getBySale(id);

      // Calculer les quantités déjà retournées
      let returnedMap = {};
      for (const ret of prevReturns) {
        const retItems = await window.api.returns.getItems(ret.id);
        for (const ri of retItems) {
          returnedMap[ri.product_id] = (returnedMap[ri.product_id] || 0) + ri.quantity;
        }
      }

      setSaleData(sale);
      setSaleItems(items);
      setExistingReturns(prevReturns);
      // Pré-remplir avec les articles retournables
      setReturnItems(items.map(it => ({
        product_id: it.product_id,
        product_name: it.product_name,
        unit_price: it.unit_price,
        sold_qty: it.quantity,
        already_returned: returnedMap[it.product_id] || 0,
        max_returnable: it.quantity - (returnedMap[it.product_id] || 0),
        return_qty: 0,
      })).filter(it => it.max_returnable > 0));
    } catch (err) {
      showToast('Erreur lors de la recherche', 'error');
    }
    setLoadingSale(false);
  }

  function setItemQty(productId, qty) {
    setReturnItems(prev => prev.map(it =>
      it.product_id === productId
        ? { ...it, return_qty: Math.min(Math.max(0, qty), it.max_returnable) }
        : it
    ));
  }

  const returnTotal = returnItems.reduce((s, it) => s + it.unit_price * it.return_qty, 0);
  const hasItemsToReturn = returnItems.some(it => it.return_qty > 0);

  async function handleCreateReturn() {
    const items = returnItems
      .filter(it => it.return_qty > 0)
      .map(it => ({ product_id: it.product_id, quantity: it.return_qty, unit_price: it.unit_price }));

    if (items.length === 0) { showToast('Sélectionnez au moins un article à retourner', 'error'); return; }

    const r = await window.api.returns.create({
      sale_id: saleData.id,
      items,
      reason,
      created_by: user?.id,
      store_id: storeId || null,
    });

    if (r.success) {
      showToast(`Retour créé — Avoir de ${money(r.total)} — Stocks re-crédités`, 'success');
      resetForm();
      setCreateModal(false);
      load();
    } else {
      showToast(r.error, 'error');
    }
  }

  function resetForm() {
    setSaleIdInput(''); setSaleData(null); setSaleItems([]);
    setExistingReturns([]); setReturnItems([]); setReason('');
  }

  async function viewDetail(ret) {
    setDetailItems(await window.api.returns.getItems(ret.id));
    setDetailModal(ret);
  }

  async function handleDelete(id) {
    if (!await confirm('Annuler ce retour ? Les stocks seront décrémentés et l\'avoir annulé.')) return;
    const r = await window.api.returns.delete(id);
    if (r.success) { showToast('Retour annulé', 'success'); load(); }
    else showToast(r.error, 'error');
  }

  useEffect(() => { setPage(0); }, [filterMode, filterDate, filterMonth]);

  const { rows: paginated, total, totalAmount } = returnsData;
  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Retours & Avoirs</h1>
          <p className="page__sub">{total} retours — {money(totalAmount)} d'avoirs</p>
        </div>
        <div className="page__actions">
          <button className="btn btn--primary" onClick={() => { resetForm(); setCreateModal(true); }}>
            + Nouveau retour
          </button>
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
              <tr><th>#</th><th>Date</th><th>Ticket d'origine</th><th>Client</th><th>Motif</th><th className="num">Avoir ({currencySymbol()})</th><th></th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="7" className="table__loading">Chargement…</td></tr>
              ) : total === 0 ? (
                <tr><td colSpan="7" className="table__empty">Aucun retour enregistré</td></tr>
              ) : paginated.map(r => (
                <tr key={r.id}>
                  <td className="mono muted">#{r.id}</td>
                  <td className="mono">{fDate(r.created_at)}</td>
                  <td><span className="badge badge--neutral">{r.sale_ticket_seq ? formatTicket(r.sale_register_code, r.sale_ticket_seq) : `Vente #${r.sale_id}`}</span></td>
                  <td>{r.client_name || '—'}</td>
                  <td className="muted">{r.reason || '—'}</td>
                  <td className="num mono td-bold return-amount">{fCurrency(r.total)}</td>
                  <td className="td-actions">
                    <button className="btn-sm btn-sm--edit" onClick={() => viewDetail(r)}>Détails</button>
                    {isAdmin && <button className="btn-sm btn-sm--danger" onClick={() => handleDelete(r.id)}>Annuler</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Pagination page={page} totalPages={totalPages} total={total} pageSize={PAGE_SIZE} onPageChange={setPage} />

      <ConfirmModal {...confirmProps} />
      {/* Modal nouveau retour */}
      <Modal isOpen={createModal} onClose={() => setCreateModal(false)} title="Nouveau retour" width="700px">
        <div className="sale-form">
          {/* Étape 1: Chercher la vente */}
          <div className="return-search">
            <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
              <label>Numéro du ticket</label>
              <input value={saleIdInput} onChange={e => setSaleIdInput(e.target.value)}
                placeholder="Ex : C1-000042 ou 42" autoFocus
                onKeyDown={e => e.key === 'Enter' && handleSearchSale()} />
            </div>
            <button className="btn btn--primary" onClick={handleSearchSale}
              disabled={loadingSale} style={{ alignSelf: 'flex-end' }}>
              {loadingSale ? 'Recherche…' : 'Rechercher'}
            </button>
          </div>

          {/* Infos vente trouvée */}
          {saleData && (
            <div className="return-sale-info">
              <div className="return-sale-info__header">
                <span className="badge badge--primary">Ticket {formatTicket(saleData.register_code, saleData.ticket_seq)}</span>
                <span className="mono">{fDate(saleData.date)}</span>
                <span>{saleData.client_name || 'Sans client'}</span>
                <span className="mono td-bold">{money(saleData.total)}</span>
              </div>

              {existingReturns.length > 0 && (
                <div className="return-warning">
                  {existingReturns.length} retour(s) déjà enregistré(s) sur cette vente
                </div>
              )}

              {returnItems.length === 0 ? (
                <div className="return-warning">Tous les articles de cette vente ont déjà été retournés</div>
              ) : (
                <>
                  <label className="form-label-inline" style={{ marginTop: 16 }}>Articles à retourner</label>
                  <div className="cart">
                    <table className="table table--compact">
                      <thead>
                        <tr>
                          <th>Produit</th>
                          <th className="num">Prix</th>
                          <th className="num">Vendu</th>
                          <th className="num">Déjà retourné</th>
                          <th className="num">Qté à retourner</th>
                          <th className="num">Sous-total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {returnItems.map(it => (
                          <tr key={it.product_id}>
                            <td>{it.product_name}</td>
                            <td className="num mono">{fCurrency(it.unit_price)}</td>
                            <td className="num mono">{it.sold_qty}</td>
                            <td className="num mono muted">{it.already_returned || 0}</td>
                            <td className="num">
                              <input type="number" min="0" max={it.max_returnable}
                                value={it.return_qty}
                                onChange={e => setItemQty(it.product_id, Number(e.target.value))}
                                className="return-qty-input" />
                            </td>
                            <td className="num mono td-bold">
                              {it.return_qty > 0 ? fCurrency(it.unit_price * it.return_qty) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {hasItemsToReturn && (
                      <div className="cart__total">
                        <span>Avoir total</span>
                        <span className="cart__total-value return-amount">{money(returnTotal)}</span>
                      </div>
                    )}
                  </div>

                  <div className="form-group">
                    <label>Motif du retour</label>
                    <input value={reason} onChange={e => setReason(e.target.value)}
                      placeholder="Ex: Produit défectueux, erreur de commande…" />
                  </div>

                  <div className="purchase-info-box">
                    Les stocks seront automatiquement re-crédités pour les articles retournés.
                    {saleData.client_name && ` Un avoir de ${money(returnTotal)} sera enregistré pour ${saleData.client_name}.`}
                  </div>
                </>
              )}
            </div>
          )}

          <div className="modal-form__actions">
            <button className="btn btn--ghost" onClick={() => setCreateModal(false)}>Annuler</button>
            {saleData && hasItemsToReturn && (
              <button className="btn btn--primary" onClick={handleCreateReturn}>
                Valider le retour
              </button>
            )}
          </div>
        </div>
      </Modal>

      {/* Modal détail */}
      <Modal isOpen={!!detailModal} onClose={() => setDetailModal(null)}
        title={detailModal ? `Retour #${detailModal.id}` : ''}>
        {detailModal && (
          <div>
            <p className="detail-row"><strong>Date :</strong> {fDate(detailModal.created_at)}</p>
            <p className="detail-row"><strong>Ticket d'origine :</strong> {detailModal.sale_ticket_seq ? formatTicket(detailModal.sale_register_code, detailModal.sale_ticket_seq) : `#${detailModal.sale_id}`}</p>
            <p className="detail-row"><strong>Client :</strong> {detailModal.client_name || 'Non renseigné'}</p>
            {detailModal.reason && <p className="detail-row"><strong>Motif :</strong> {detailModal.reason}</p>}
            <p className="detail-row"><strong>Enregistré par :</strong> {detailModal.created_by_name || '—'}</p>
            <div className="table-wrap" style={{ marginTop: 16 }}>
              <table className="table table--compact">
                <thead><tr><th>Produit</th><th className="num">Prix</th><th className="num">Qté</th><th className="num">Avoir</th></tr></thead>
                <tbody>
                  {detailItems.map(i => (
                    <tr key={i.id}>
                      <td>{i.product_name}</td>
                      <td className="num mono">{fCurrency(i.unit_price)}</td>
                      <td className="num mono">{i.quantity}</td>
                      <td className="num mono td-bold return-amount">{fCurrency(i.unit_price * i.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="cart__total" style={{ marginTop: 12 }}>
              <span>Avoir total</span>
              <span className="cart__total-value return-amount">{money(detailModal.total)}</span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
