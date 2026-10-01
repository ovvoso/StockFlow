import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Modal from '../components/Modal';
import ConfirmModal from '../components/ConfirmModal';
import Pagination from '../components/Pagination';
import { useAuth } from '../context/AuthContext';
import { fCurrency, fDate } from '../utils/format';
import { useConfirm } from '../hooks/useConfirm';
import { money, currencySymbol } from '../utils/money';

const EMPTY = { name: '', type: 'percent', value: 0, scope: 'all', product_id: '', category_id: '', start_date: '', end_date: '' };
const PAGE_SIZE = 20;

export default function PromotionsPage({ showToast }) {
  const { isAdmin } = useAuth();
  const { confirm, confirmProps } = useConfirm();
  const [promotions, setPromotions] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [pr, p, c] = await Promise.all([
      window.api.promotions.getAll(),
      window.api.products.getAll(),
      window.api.categories.getAll(),
    ]);
    setPromotions(pr); setProducts(p); setCategories(c);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  function openCreate() { setEditing(null); setForm({ ...EMPTY }); setModalOpen(true); }

  function openEdit(p) {
    setEditing(p);
    setForm({
      name: p.name, type: p.type, value: p.value, scope: p.scope,
      product_id: p.product_id || '', category_id: p.category_id || '',
      start_date: p.start_date || '', end_date: p.end_date || '',
    });
    setModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) { showToast('Le nom est requis', 'error'); return; }
    if (form.value <= 0) { showToast('La valeur doit être supérieure à 0', 'error'); return; }
    if (form.type === 'percent' && form.value > 100) { showToast('Le pourcentage ne peut pas dépasser 100%', 'error'); return; }
    if (form.scope === 'product' && !form.product_id) { showToast('Sélectionnez un produit', 'error'); return; }
    if (form.scope === 'category' && !form.category_id) { showToast('Sélectionnez une catégorie', 'error'); return; }

    const data = {
      ...form,
      product_id: form.scope === 'product' ? Number(form.product_id) : null,
      category_id: form.scope === 'category' ? Number(form.category_id) : null,
      start_date: form.start_date || null,
      end_date: form.end_date || null,
    };

    if (editing) {
      const r = await window.api.promotions.update(editing.id, data);
      if (!r.success) { showToast(r.error, 'error'); return; }
      showToast('Promotion modifiée', 'success');
    } else {
      const r = await window.api.promotions.create(data);
      if (!r.success) { showToast(r.error, 'error'); return; }
      showToast('Promotion créée', 'success');
    }
    setModalOpen(false); load();
  }

  async function handleToggle(id) {
    const r = await window.api.promotions.toggle(id);
    if (r.success) {
      showToast(r.active ? 'Promotion activée' : 'Promotion désactivée', 'success');
      load();
    }
  }

  async function handleDelete(id) {
    if (!await confirm('Supprimer cette promotion ?')) return;
    await window.api.promotions.delete(id);
    showToast('Promotion supprimée', 'success'); load();
  }

  function onChange(e) {
    const { name, value, type } = e.target;
    setForm(p => ({ ...p, [name]: type === 'number' ? Number(value) : value }));
  }

  function isActive(p) {
    if (!p.active) return false;
    const now = new Date().toISOString().slice(0, 10);
    if (p.start_date && p.start_date > now) return false;
    if (p.end_date && p.end_date < now) return false;
    return true;
  }

  function getStatusBadge(p) {
    if (!p.active) return <span className="badge badge--neutral">Inactive</span>;
    const now = new Date().toISOString().slice(0, 10);
    if (p.start_date && p.start_date > now) return <span className="badge badge--info">Programmée</span>;
    if (p.end_date && p.end_date < now) return <span className="badge badge--neutral">Expirée</span>;
    return <span className="badge badge--success">Active</span>;
  }

  function getScopeLabel(p) {
    if (p.scope === 'product') return p.product_name || `Produit #${p.product_id}`;
    if (p.scope === 'category') return p.category_name || `Catégorie #${p.category_id}`;
    return 'Tous les produits';
  }

  // Preview
  let previewText = '';
  if (form.type === 'percent' && form.value > 0) previewText = `-${form.value}% sur le prix`;
  else if (form.type === 'fixed' && form.value > 0) previewText = `-${money(form.value)} sur le prix`;

  const activeCount = promotions.filter(isActive).length;

  useEffect(() => { setPage(0); }, [promotions]);

  const totalPages = Math.ceil(promotions.length / PAGE_SIZE);
  const paginated = promotions.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Promotions</h1>
          <p className="page__sub">{promotions.length} promotions — {activeCount} active{activeCount > 1 ? 's' : ''}</p>
        </div>
        <div className="page__actions">
          {isAdmin && <button className="btn btn--primary" onClick={openCreate}>+ Nouvelle promotion</button>}
        </div>
      </div>

      <div className="card card--table">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Nom</th>
                <th>Réduction</th>
                <th>Appliquée à</th>
                <th>Période</th>
                <th>Statut</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" className="table__loading">Chargement…</td></tr>
              ) : promotions.length === 0 ? (
                <tr><td colSpan="6" className="table__empty">Aucune promotion créée</td></tr>
              ) : paginated.map(p => (
                <tr key={p.id} className={!isActive(p) ? 'row--muted' : ''}>
                  <td className="td-bold">{p.name}</td>
                  <td>
                    <span className="promo-value">
                      {p.type === 'percent' ? `-${p.value}%` : `-${money(p.value)}`}
                    </span>
                  </td>
                  <td>
                    {p.scope === 'product' && (
                      <span className="badge badge--primary">{p.product_name}</span>
                    )}
                    {p.scope === 'category' && (
                      <span className="cat-badge" style={{
                        background: `${p.category_color || '#6a7394'}20`,
                        color: p.category_color || '#6a7394',
                        borderColor: `${p.category_color || '#6a7394'}40`
                      }}>
                        <span className="cat-badge__dot" style={{ background: p.category_color || '#6a7394' }} />
                        {p.category_name}
                      </span>
                    )}
                    {p.scope === 'all' && <span className="muted">Tous les produits</span>}
                  </td>
                  <td className="mono" style={{ fontSize: 13 }}>
                    {p.start_date || p.end_date ? (
                      <span>
                        {p.start_date ? fDate(p.start_date) : '…'}
                        {' → '}
                        {p.end_date ? fDate(p.end_date) : '…'}
                      </span>
                    ) : <span className="muted">Permanente</span>}
                  </td>
                  <td>{getStatusBadge(p)}</td>
                  <td className="td-actions">
                    <button className="btn-sm btn-sm--edit" onClick={() => handleToggle(p.id)}>
                      {p.active ? 'Désactiver' : 'Activer'}
                    </button>
                    {isAdmin && (
                      <>
                        <button className="btn-sm btn-sm--edit" onClick={() => openEdit(p)}>Modifier</button>
                        <button className="btn-sm btn-sm--danger" onClick={() => handleDelete(p.id)}>Supprimer</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Pagination page={page} totalPages={totalPages} total={promotions.length} pageSize={PAGE_SIZE} onPageChange={setPage} />

      <ConfirmModal {...confirmProps} />
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)}
        title={editing ? 'Modifier la promotion' : 'Nouvelle promotion'} width="560px">
        <form onSubmit={handleSubmit} className="modal-form">
          <div className="form-group">
            <label>Nom de la promotion *</label>
            <input name="name" value={form.name} onChange={onChange} autoFocus
              placeholder="Ex: Soldes de fin d'année, Promo Ciment…" />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Type de réduction</label>
              <select name="type" value={form.type} onChange={onChange}>
                <option value="percent">Pourcentage (%)</option>
                <option value="fixed">Montant fixe ({currencySymbol()})</option>
              </select>
            </div>
            <div className="form-group">
              <label>Valeur *</label>
              <input name="value" type="number" min="0" max={form.type === 'percent' ? 100 : 999999}
                value={form.value} onChange={onChange} />
            </div>
          </div>

          {previewText && <div className="promo-preview">{previewText}</div>}

          <div className="form-group">
            <label>S'applique à</label>
            <select name="scope" value={form.scope} onChange={onChange}>
              <option value="all">Tous les produits</option>
              <option value="category">Une catégorie</option>
              <option value="product">Un produit spécifique</option>
            </select>
          </div>

          {form.scope === 'product' && (
            <div className="form-group">
              <label>Produit</label>
              <select name="product_id" value={form.product_id} onChange={onChange}>
                <option value="">Sélectionner…</option>
                {products.map(p => (
                  <option key={p.id} value={p.id}>{p.name} — {money(p.price)}</option>
                ))}
              </select>
            </div>
          )}

          {form.scope === 'category' && (
            <div className="form-group">
              <label>Catégorie</label>
              <select name="category_id" value={form.category_id} onChange={onChange}>
                <option value="">Sélectionner…</option>
                {categories.map(c => (
                  <option key={c.id} value={c.id}>{c.name} ({c.product_count} produits)</option>
                ))}
              </select>
            </div>
          )}

          <div className="form-row">
            <div className="form-group">
              <label>Date de début (optionnel)</label>
              <input name="start_date" type="date" value={form.start_date} onChange={onChange} />
            </div>
            <div className="form-group">
              <label>Date de fin (optionnel)</label>
              <input name="end_date" type="date" value={form.end_date} onChange={onChange} />
            </div>
          </div>

          <div className="purchase-info-box">
            {!form.start_date && !form.end_date
              ? 'Promotion permanente — active dès la création.'
              : form.start_date && form.end_date
                ? `Du ${new Date(form.start_date).toLocaleDateString('fr-FR')} au ${new Date(form.end_date).toLocaleDateString('fr-FR')}.`
                : 'Les dates non renseignées sont ouvertes (pas de limite).'
            }
          </div>

          <div className="modal-form__actions">
            <button type="button" className="btn btn--ghost" onClick={() => setModalOpen(false)}>Annuler</button>
            <button type="submit" className="btn btn--primary">{editing ? 'Enregistrer' : 'Créer'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
