import React, { useState, useEffect, useCallback } from 'react';
import Modal from '../components/Modal';
import ConfirmModal from '../components/ConfirmModal';
import Pagination from '../components/Pagination';
import { useAuth } from '../context/AuthContext';
import { fCurrency } from '../utils/format';
import { useConfirm } from '../hooks/useConfirm';
import { money, currencySymbol } from '../utils/money';
import { useDataRefresh } from '../context/DataRefreshContext';

const EMPTY = { name: '', price: 0, cost_price: 0, quantity: 0, alert_threshold: 5, category_id: '', barcode: '', tax_mode: 'ttc' };
const CAT_COLORS = ['#e8a838','#42a5f5','#3dd68c','#ef5350','#f0b429','#e040fb','#26c6da','#ff7043','#ab47bc','#66bb6a'];

function generateBarcode() {
  // Génère un code EAN-13 aléatoire avec préfixe 600
  const base = '600' + Array.from({ length: 9 }, () => Math.floor(Math.random() * 10)).join('');
  // Calcul du check digit EAN-13
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += parseInt(base[i]) * (i % 2 === 0 ? 1 : 3);
  const check = (10 - (sum % 10)) % 10;
  return base + check;
}

export default function ProductsPage({ showToast }) {
  const { isAdmin } = useAuth();
  const { confirm, confirmProps } = useConfirm();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [exporting, setExporting] = useState(false);
  const [selectedForLabels, setSelectedForLabels] = useState([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const PAGE_SIZE = 20;

  // Category form
  const [catForm, setCatForm] = useState({ name: '', color: '#e8a838' });
  const [editingCat, setEditingCat] = useState(null);

  // Barcode scan
  const [scanBuffer, setScanBuffer] = useState('');
  const [scanTimeout, setScanTimeout] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [p, c] = await Promise.all([
      window.api.products.getFiltered({ search, category_id: filterCat }),
      window.api.categories.getAll(),
    ]);
    setProducts(p);
    setCategories(c);
    setLoading(false);
  }, [search, filterCat]);

  useEffect(() => { load(); }, [load]);
  useDataRefresh(load);

  // ── Barcode scan listener (USB scanners type as keyboard) ──
  useEffect(() => {
    let buffer = '';
    let timeout = null;

    function handleKeyDown(e) {
      // Ignorer si on est dans un input/textarea/select
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Enter' && buffer.length >= 4) {
        handleBarcodeScan(buffer.trim());
        buffer = '';
        return;
      }

      if (e.key.length === 1) {
        buffer += e.key;
        clearTimeout(timeout);
        timeout = setTimeout(() => { buffer = ''; }, 200);
      }
    }

    async function handleBarcodeScan(code) {
      const product = await window.api.products.getByBarcode(code);
      if (product) {
        showToast(`Produit trouvé: "${product.name}" — Stock: ${product.quantity}`, 'success');
      } else {
        showToast(`Code-barres "${code}" non reconnu`, 'error');
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => { window.removeEventListener('keydown', handleKeyDown); clearTimeout(timeout); };
  }, [showToast]);

  // ── Product handlers ──────────────────────────────────────
  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY });
    setModalOpen(true);
  }

  function openEdit(p) {
    setEditing(p);
    setForm({
      name: p.name, price: p.price, cost_price: p.cost_price || 0, quantity: p.quantity,
      alert_threshold: p.alert_threshold, category_id: p.category_id || '', barcode: p.barcode || '',
      tax_mode: p.tax_mode || 'ttc',
    });
    setModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) { showToast('Le nom est requis', 'error'); return; }
    const data = { ...form, category_id: form.category_id ? Number(form.category_id) : null };
    if (editing) {
      await window.api.products.update(editing.id, data);
      showToast('Produit modifié', 'success');
    } else {
      const r = await window.api.products.create(data);
      if (!r.success) { showToast(r.error, 'error'); return; }
      showToast('Produit ajouté', 'success');
    }
    setModalOpen(false);
    load();
  }

  async function handleDelete(id) {
    if (!await confirm('Supprimer ce produit ?')) return;
    await window.api.products.delete(id);
    showToast('Produit supprimé', 'success');
    load();
  }

  async function handleExportPDF() {
    setExporting(true);
    const r = await window.api.pdf.products();
    if (r.success) showToast('PDF exporté', 'success');
    else if (r.error !== 'Annulé') showToast(r.error, 'error');
    setExporting(false);
  }

  async function handlePrintLabels() {
    const ids = selectedForLabels.length > 0
      ? selectedForLabels
      : products.filter(p => p.barcode).map(p => p.id); // products is already server-filtered
    if (ids.length === 0) { showToast('Aucun produit avec code-barres', 'error'); return; }
    setExporting(true);
    const r = await window.api.pdf.barcodeLabels(ids);
    if (r.success) showToast(`${ids.length} étiquettes exportées`, 'success');
    else if (r.error !== 'Annulé') showToast(r.error, 'error');
    setExporting(false);
  }

  function toggleLabelSelection(id) {
    setSelectedForLabels(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  }

  function onChange(e) {
    const { name, value, type } = e.target;
    setForm(p => ({ ...p, [name]: type === 'number' ? Number(value) : value }));
  }

  // ── Category handlers ─────────────────────────────────────
  function openCatCreate() {
    setEditingCat(null);
    setCatForm({ name: '', color: CAT_COLORS[categories.length % CAT_COLORS.length] });
    setCatModalOpen(true);
  }

  function openCatEdit(c) {
    setEditingCat(c);
    setCatForm({ name: c.name, color: c.color || '#6a7394' });
    setCatModalOpen(true);
  }

  async function handleCatSubmit(e) {
    e.preventDefault();
    if (!catForm.name.trim()) { showToast('Le nom est requis', 'error'); return; }
    if (editingCat) {
      const r = await window.api.categories.update(editingCat.id, catForm);
      if (!r.success) { showToast(r.error, 'error'); return; }
      showToast('Catégorie modifiée', 'success');
    } else {
      const r = await window.api.categories.create(catForm);
      if (!r.success) { showToast(r.error, 'error'); return; }
      showToast('Catégorie créée', 'success');
    }
    setCatModalOpen(false);
    load();
  }

  async function handleCatDelete(id, name) {
    if (!await confirm(`Supprimer la catégorie "${name}" ? Les produits seront marqués comme "Non classé".`)) return;
    await window.api.categories.delete(id);
    showToast('Catégorie supprimée', 'success');
    if (filterCat === String(id)) setFilterCat('all');
    load();
  }

  useEffect(() => { setPage(0); }, [search, filterCat]);

  const totalPages = Math.ceil(products.length / PAGE_SIZE);
  const paginated = products.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);


  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Produits</h1>
          <p className="page__sub">{products.length} produit{products.length !== 1 ? 's' : ''} — {categories.length} catégories</p>
        </div>
        <div className="page__actions">
          {isAdmin && <button className="btn btn--ghost" onClick={openCatCreate}>+ Catégorie</button>}
          <button className="btn btn--ghost" onClick={handlePrintLabels} disabled={exporting}>
            {exporting ? 'Export…' : '🏷️ Étiquettes'}
          </button>
          <button className="btn btn--ghost" onClick={handleExportPDF} disabled={exporting}>📄 PDF</button>
          <button className="btn btn--primary" onClick={openCreate}>+ Produit</button>
        </div>
      </div>

      {/* Filters bar */}
      <div className="products-filters">
        <input type="text" placeholder="Rechercher par nom ou code-barres…" value={search}
          onChange={e => setSearch(e.target.value)} className="search-bar__input" />

        <div className="cat-filter">
          <button className={`cat-pill ${filterCat === 'all' ? 'cat-pill--active' : ''}`}
            onClick={() => setFilterCat('all')}>Toutes</button>
          {categories.map(c => (
            <button key={c.id}
              className={`cat-pill ${filterCat === String(c.id) ? 'cat-pill--active' : ''}`}
              onClick={() => setFilterCat(String(c.id))}
              style={filterCat === String(c.id) ? { background: c.color, borderColor: c.color, color: '#fff' } : {}}>
              <span className="cat-pill__dot" style={{ background: c.color }} />
              {c.name}
              <span className="cat-pill__count">{c.product_count}</span>
            </button>
          ))}
          <button className={`cat-pill ${filterCat === 'none' ? 'cat-pill--active' : ''}`}
            onClick={() => setFilterCat('none')}>Non classé</button>
        </div>
      </div>

      {/* Products table */}
      <div className="card card--table">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 32 }}></th>
                <th>Nom</th>
                <th>Code-barres</th>
                <th>Catégorie</th>
                <th className="num">P. Vente</th>
                <th className="num">Marge</th>
                <th className="num">Qté</th>
                <th>Statut</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="9" className="table__loading">Chargement…</td></tr>
              ) : products.length === 0 ? (
                <tr><td colSpan="9" className="table__empty">Aucun produit trouvé</td></tr>
              ) : paginated.map(p => {
                const margin = p.cost_price > 0 ? ((p.price - p.cost_price) / p.price * 100) : null;
                const marginUnit = p.price - (p.cost_price || 0);
                return (
                <tr key={p.id} className={p.quantity <= p.alert_threshold ? 'row--warning' : ''}>
                  <td>
                    {p.barcode && (
                      <input type="checkbox" checked={selectedForLabels.includes(p.id)}
                        onChange={() => toggleLabelSelection(p.id)} />
                    )}
                  </td>
                  <td className="td-bold">{p.name}</td>
                  <td className="mono barcode-cell">{p.barcode || <span className="muted">—</span>}</td>
                  <td>
                    {p.category_name ? (
                      <span className="cat-badge" style={{ background: `${p.category_color}20`, color: p.category_color, borderColor: `${p.category_color}40` }}>
                        <span className="cat-badge__dot" style={{ background: p.category_color }} />
                        {p.category_name}
                      </span>
                    ) : <span className="muted">—</span>}
                  </td>
                  <td className="num mono">{fCurrency(p.price)}</td>
                  <td className="num">
                    {margin !== null ? (
                      <span className={`margin-badge ${margin >= 20 ? 'margin--good' : margin >= 10 ? 'margin--ok' : 'margin--low'}`}>
                        {margin.toFixed(0)}%
                      </span>
                    ) : <span className="muted">—</span>}
                  </td>
                  <td className="num mono">{p.quantity}</td>
                  <td>{p.quantity <= p.alert_threshold
                    ? <span className="badge badge--danger">Faible</span>
                    : <span className="badge badge--success">OK</span>}</td>
                  <td className="td-actions">
                    <button className="btn-sm btn-sm--edit" onClick={() => openEdit(p)}>Modifier</button>
                    {isAdmin && <button className="btn-sm btn-sm--danger" onClick={() => handleDelete(p.id)}>Supprimer</button>}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pagination page={page} totalPages={totalPages} total={products.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
        {selectedForLabels.length > 0 && (
          <div className="labels-bar">
            <span>{selectedForLabels.length} sélectionné(s)</span>
            <button className="btn btn--primary btn--sm" onClick={handlePrintLabels}>
              🏷️ Imprimer les étiquettes sélectionnées
            </button>
            <button className="btn btn--ghost btn--sm" onClick={() => setSelectedForLabels([])}>
              Désélectionner
            </button>
          </div>
        )}
      </div>

      <ConfirmModal {...confirmProps} />
      {/* Product modal */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)}
        title={editing ? 'Modifier le produit' : 'Nouveau produit'}>
        <form onSubmit={handleSubmit} className="modal-form">
          <div className="form-group">
            <label>Nom *</label>
            <input name="name" value={form.name} onChange={onChange} autoFocus placeholder="Ex: Ciment Portland" />
          </div>
          <div className="form-group">
            <label>Code-barres</label>
            <div className="barcode-input-row">
              <input name="barcode" value={form.barcode} onChange={onChange}
                placeholder="Scanner ou saisir le code-barres" className="barcode-input" />
              <button type="button" className="btn btn--ghost btn--sm"
                onClick={() => setForm(p => ({ ...p, barcode: generateBarcode() }))}>
                Générer
              </button>
            </div>
          </div>
          <div className="form-group">
            <label>Catégorie</label>
            <select name="category_id" value={form.category_id} onChange={onChange}>
              <option value="">— Non classé —</option>
              {categories.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="form-row">
            <div className="form-group"><label>Prix de vente ({currencySymbol()})</label>
              <input name="price" type="number" min="0" value={form.price} onChange={onChange} /></div>
            <div className="form-group"><label>Prix d'achat ({currencySymbol()})</label>
              <input name="cost_price" type="number" min="0" value={form.cost_price} onChange={onChange} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>Quantité</label>
              <input name="quantity" type="number" min="0" value={form.quantity} onChange={onChange} /></div>
            <div className="form-group"><label>Seuil d'alerte</label>
              <input name="alert_threshold" type="number" min="0" value={form.alert_threshold} onChange={onChange} /></div>
          </div>
          <div className="form-group">
            <label>Régime de taxe</label>
            <select name="tax_mode" value={form.tax_mode} onChange={onChange}>
              <option value="ttc">TTC — Prix affiché toutes taxes comprises</option>
              <option value="ht">HT — Prix hors taxe (TVA ajoutée à la vente)</option>
              <option value="exempt">Exonéré — Pas de TVA</option>
            </select>
          </div>
          {form.price > 0 && form.cost_price > 0 && (
            <div className="margin-preview">
              <span>Marge unitaire :</span>
              <strong className={form.price - form.cost_price > 0 ? 'margin--good' : 'margin--low'}>
                {money(form.price - form.cost_price)}
                ({((form.price - form.cost_price) / form.price * 100).toFixed(1)}%)
              </strong>
            </div>
          )}
          <div className="modal-form__actions">
            <button type="button" className="btn btn--ghost" onClick={() => setModalOpen(false)}>Annuler</button>
            <button type="submit" className="btn btn--primary">{editing ? 'Enregistrer' : 'Ajouter'}</button>
          </div>
        </form>
      </Modal>

      {/* Category modal */}
      <Modal isOpen={catModalOpen} onClose={() => setCatModalOpen(false)}
        title={editingCat ? 'Modifier la catégorie' : 'Nouvelle catégorie'}>
        <form onSubmit={handleCatSubmit} className="modal-form">
          <div className="form-group">
            <label>Nom *</label>
            <input value={catForm.name} onChange={e => setCatForm(p => ({ ...p, name: e.target.value }))}
              autoFocus placeholder="Ex: Matériaux de base" />
          </div>
          <div className="form-group">
            <label>Couleur</label>
            <div className="color-picker">
              {CAT_COLORS.map(c => (
                <button key={c} type="button"
                  className={`color-swatch ${catForm.color === c ? 'color-swatch--active' : ''}`}
                  style={{ background: c }}
                  onClick={() => setCatForm(p => ({ ...p, color: c }))} />
              ))}
            </div>
          </div>
          {!editingCat && categories.length > 0 && (
            <div className="cat-list">
              <label style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.5px', color: 'var(--text-3)', marginBottom: 8, display: 'block' }}>
                Catégories existantes
              </label>
              {categories.map(c => (
                <div key={c.id} className="cat-list-item">
                  <span className="cat-badge" style={{ background: `${c.color}20`, color: c.color, borderColor: `${c.color}40` }}>
                    <span className="cat-badge__dot" style={{ background: c.color }} />
                    {c.name}
                  </span>
                  <span className="muted mono" style={{ fontSize: 13 }}>{c.product_count} produit{c.product_count > 1 ? 's' : ''}</span>
                  <div className="td-actions" style={{ gap: 6 }}>
                    <button type="button" className="btn-sm btn-sm--edit" onClick={() => { setCatModalOpen(false); setTimeout(() => openCatEdit(c), 100); }}>Modifier</button>
                    {isAdmin && <button type="button" className="btn-sm btn-sm--danger" onClick={() => handleCatDelete(c.id, c.name)}>Supprimer</button>}
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="modal-form__actions">
            <button type="button" className="btn btn--ghost" onClick={() => setCatModalOpen(false)}>Annuler</button>
            <button type="submit" className="btn btn--primary">{editingCat ? 'Enregistrer' : 'Créer la catégorie'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
