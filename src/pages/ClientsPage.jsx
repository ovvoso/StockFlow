import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { FileText } from 'lucide-react';
import Modal from '../components/Modal';
import ConfirmModal from '../components/ConfirmModal';
import Pagination from '../components/Pagination';
import { useAuth } from '../context/AuthContext';
import { fDate } from '../utils/format';
import { useConfirm } from '../hooks/useConfirm';
import { useDataRefresh } from '../context/DataRefreshContext';

const PAGE_SIZE = 20;

export default function ClientsPage({ showToast }) {
  const { isAdmin } = useAuth();
  const { confirm, confirmProps } = useConfirm();
  const [clients, setClients] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', phone: '' });
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setClients(await window.api.clients.getAll());
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  useDataRefresh(load);

  function openCreate() { setEditing(null); setForm({ name: '', phone: '' }); setModalOpen(true); }
  function openEdit(c) { setEditing(c); setForm({ name: c.name, phone: c.phone || '' }); setModalOpen(true); }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) { showToast('Le nom est requis', 'error'); return; }
    if (editing) {
      const r = await window.api.clients.update(editing.id, form);
      if (!r.success) { showToast(r.error || 'Erreur lors de la modification', 'error'); return; }
      showToast('Client modifié', 'success');
    } else {
      const r = await window.api.clients.create(form);
      if (!r.success) { showToast(r.error || 'Erreur lors de la création', 'error'); return; }
      showToast('Client ajouté', 'success');
    }
    setModalOpen(false); load();
  }

  async function handleDelete(id) {
    if (!await confirm('Supprimer ce client ?')) return;
    const r = await window.api.clients.delete(id);
    if (!r.success) { showToast(r.error || 'Erreur lors de la suppression', 'error'); return; }
    showToast('Client supprimé', 'success'); load();
  }

  async function handleExportPDF() {
    setExporting(true);
    const r = await window.api.pdf.clients();
    if (r.success) showToast('PDF exporté', 'success');
    else if (r.error !== 'Annulé') showToast(r.error, 'error');
    setExporting(false);
  }

  const filtered = useMemo(() =>
    clients.filter(c =>
      c.name.toLowerCase().includes(search.toLowerCase()) || (c.phone || '').includes(search)
    ),
    [clients, search]
  );

  useEffect(() => { setPage(0); }, [search]);

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Clients</h1>
          <p className="page__sub">{filtered.length} client{filtered.length !== 1 ? 's' : ''} {search ? 'trouvés' : 'enregistrés'}</p>
        </div>
        <div className="page__actions">
          <button className="btn btn--ghost" onClick={handleExportPDF} disabled={exporting}>
            {exporting ? 'Export…' : <><FileText size={16} aria-hidden="true" /> Exporter PDF</>}
          </button>
          <button className="btn btn--primary" onClick={openCreate}>+ Ajouter</button>
        </div>
      </div>

      <div className="search-bar">
        <input type="text" placeholder="Rechercher un client…" value={search}
          onChange={e => setSearch(e.target.value)} className="search-bar__input" />
      </div>

      <div className="card card--table">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Nom</th><th>Téléphone</th><th>Ajouté le</th><th></th></tr></thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="4" className="table__loading">Chargement…</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan="4" className="table__empty">Aucun client trouvé</td></tr>
              ) : paginated.map(c => (
                <tr key={c.id}>
                  <td className="td-bold">{c.name}</td>
                  <td className="mono">{c.phone || '—'}</td>
                  <td className="mono muted">{fDate(c.created_at)}</td>
                  <td className="td-actions">
                    <button className="btn-sm btn-sm--edit" onClick={() => openEdit(c)}>Modifier</button>
                    {isAdmin && <button className="btn-sm btn-sm--danger" onClick={() => handleDelete(c.id)}>Supprimer</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Pagination page={page} totalPages={totalPages} total={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />

      <ConfirmModal {...confirmProps} />
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Modifier le client' : 'Nouveau client'}>
        <form onSubmit={handleSubmit} className="modal-form">
          <div className="form-group"><label>Nom *</label>
            <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} autoFocus placeholder="Nom du client" /></div>
          <div className="form-group"><label>Téléphone</label>
            <input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="77 123 45 67" /></div>
          <div className="modal-form__actions">
            <button type="button" className="btn btn--ghost" onClick={() => setModalOpen(false)}>Annuler</button>
            <button type="submit" className="btn btn--primary">{editing ? 'Enregistrer' : 'Ajouter'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
