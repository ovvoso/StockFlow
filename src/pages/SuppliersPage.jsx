import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Modal from '../components/Modal';
import ConfirmModal from '../components/ConfirmModal';
import Pagination from '../components/Pagination';
import { useAuth } from '../context/AuthContext';
import { fCurrency } from '../utils/format';
import { useConfirm } from '../hooks/useConfirm';
import { money, currencySymbol } from '../utils/money';

const EMPTY = { name: '', phone: '', email: '', address: '', notes: '' };
const PAGE_SIZE = 20;

export default function SuppliersPage({ showToast }) {
  const { isAdmin } = useAuth();
  const { confirm, confirmProps } = useConfirm();
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ ...EMPTY });

  const load = useCallback(async () => {
    setLoading(true);
    setSuppliers(await window.api.suppliers.getAll());
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  function openCreate() { setEditing(null); setForm({ ...EMPTY }); setModalOpen(true); }
  function openEdit(s) {
    setEditing(s);
    setForm({ name: s.name, phone: s.phone||'', email: s.email||'', address: s.address||'', notes: s.notes||'' });
    setModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) { showToast('Le nom est requis', 'error'); return; }
    if (editing) {
      const r = await window.api.suppliers.update(editing.id, form);
      if (!r.success) { showToast(r.error || 'Erreur lors de la modification', 'error'); return; }
      showToast('Fournisseur modifié', 'success');
    } else {
      const r = await window.api.suppliers.create(form);
      if (!r.success) { showToast(r.error, 'error'); return; }
      showToast('Fournisseur ajouté', 'success');
    }
    setModalOpen(false); load();
  }

  async function handleDelete(id) {
    if (!await confirm('Supprimer ce fournisseur ?')) return;
    const r = await window.api.suppliers.delete(id);
    if (!r.success) { showToast(r.error || 'Erreur lors de la suppression', 'error'); return; }
    showToast('Fournisseur supprimé', 'success'); load();
  }

  function onChange(e) {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
  }

  const filtered = useMemo(() =>
    suppliers.filter(s =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      (s.phone || '').includes(search) ||
      (s.email || '').toLowerCase().includes(search.toLowerCase())
    ),
    [suppliers, search]
  );

  useEffect(() => { setPage(0); }, [search]);

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);


  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Fournisseurs</h1>
          <p className="page__sub">{filtered.length} fournisseur{filtered.length !== 1 ? 's' : ''} {search ? 'trouvés' : 'enregistrés'}</p>
        </div>
        <div className="page__actions">
          <button className="btn btn--primary" onClick={openCreate}>+ Ajouter</button>
        </div>
      </div>

      <div className="search-bar">
        <input type="text" placeholder="Rechercher par nom, téléphone ou email…"
          value={search} onChange={e => setSearch(e.target.value)} className="search-bar__input" />
      </div>

      <div className="card card--table">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Nom</th>
                <th>Téléphone</th>
                <th>Email</th>
                <th>Adresse</th>
                <th className="num">Achats</th>
                <th className="num">Total dépensé</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="7" className="table__loading">Chargement…</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan="7" className="table__empty">Aucun fournisseur trouvé</td></tr>
              ) : paginated.map(s => (
                <tr key={s.id}>
                  <td className="td-bold">{s.name}</td>
                  <td className="mono">{s.phone || '—'}</td>
                  <td>{s.email || '—'}</td>
                  <td className="muted">{s.address || '—'}</td>
                  <td className="num mono">{s.purchase_count}</td>
                  <td className="num mono td-bold">{money(s.total_spent)}</td>
                  <td className="td-actions">
                    <button className="btn-sm btn-sm--edit" onClick={() => openEdit(s)}>Modifier</button>
                    {isAdmin && (
                      <button className="btn-sm btn-sm--danger" onClick={() => handleDelete(s.id)}>Supprimer</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Pagination page={page} totalPages={totalPages} total={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />

      <ConfirmModal {...confirmProps} />
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)}
        title={editing ? 'Modifier le fournisseur' : 'Nouveau fournisseur'} width="560px">
        <form onSubmit={handleSubmit} className="modal-form">
          <div className="form-group">
            <label>Nom du fournisseur *</label>
            <input name="name" value={form.name} onChange={onChange} autoFocus
              placeholder="Ex: SOCOCIM Industries" />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Téléphone</label>
              <input name="phone" value={form.phone} onChange={onChange} placeholder="77 123 45 67" />
            </div>
            <div className="form-group">
              <label>Email</label>
              <input name="email" type="email" value={form.email} onChange={onChange} placeholder="contact@exemple.sn" />
            </div>
          </div>
          <div className="form-group">
            <label>Adresse</label>
            <input name="address" value={form.address} onChange={onChange}
              placeholder="Ex: Zone industrielle, Rufisque" />
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea name="notes" value={form.notes} onChange={onChange} rows="2"
              placeholder="Informations complémentaires…" />
          </div>
          <div className="modal-form__actions">
            <button type="button" className="btn btn--ghost" onClick={() => setModalOpen(false)}>Annuler</button>
            <button type="submit" className="btn btn--primary">{editing ? 'Enregistrer' : 'Ajouter'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
