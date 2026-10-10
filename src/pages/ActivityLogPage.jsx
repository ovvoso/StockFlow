import React, { useState, useEffect, useCallback } from 'react';
import { Cpu, Factory, KeyRound, List, Package, Receipt, Settings, Tag, Truck, UserCog, Users } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../hooks/useConfirm';
import { useDataRefresh } from '../context/DataRefreshContext';

const CATEGORIES = [
  { value: 'all',      label: 'Tout',          icon: List },
  { value: 'auth',     label: 'Connexion',     icon: KeyRound },
  { value: 'product',  label: 'Produits',      icon: Package },
  { value: 'category', label: 'Catégories',    icon: Tag },
  { value: 'sale',     label: 'Ventes',        icon: Receipt },
  { value: 'purchase', label: 'Achats',        icon: Truck },
  { value: 'client',   label: 'Clients',       icon: Users },
  { value: 'supplier', label: 'Fournisseurs',  icon: Factory },
  { value: 'user',     label: 'Utilisateurs',  icon: UserCog },
  { value: 'settings', label: 'Paramètres',    icon: Settings },
  { value: 'system',   label: 'Système',       icon: Cpu },
];

const ACTION_STYLES = {
  create:     { color: 'var(--success)', bg: 'var(--success-bg)', label: 'Création' },
  update:     { color: 'var(--info)',    bg: 'var(--info-bg)',    label: 'Modification' },
  delete:     { color: 'var(--danger)',  bg: 'var(--danger-bg)',  label: 'Suppression' },
  login:      { color: 'var(--accent)',  bg: 'var(--accent-bg)', label: 'Connexion' },
  login_fail: { color: 'var(--danger)',  bg: 'var(--danger-bg)', label: 'Échec connexion' },
  export:     { color: 'var(--info)',    bg: 'var(--info-bg)',    label: 'Export' },
};

function getCatIcon(cat) {
  const Icon = CATEGORIES.find(c => c.value === cat)?.icon || List;
  return <Icon size={16} aria-hidden="true" />;
}

export default function ActivityLogPage({ showToast }) {
  const { isSuperAdmin } = useAuth();
  const { confirm, confirmProps } = useConfirm();
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  // Filtres
  const [filterCat, setFilterCat] = useState('all');
  const [search, setSearch] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 20;

  const load = useCallback(async () => {
    setLoading(true);
    const filters = {
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
      category: filterCat !== 'all' ? filterCat : undefined,
      search: search || undefined,
      date: filterDate || undefined,
    };
    const [logResult, statsResult] = await Promise.all([
      window.api.activity.getLog(filters),
      window.api.activity.getStats(),
    ]);
    setLogs(logResult.logs);
    setTotal(logResult.total);
    setStats(statsResult);
    setLoading(false);
  }, [filterCat, search, filterDate, page]);

  useEffect(() => { load(); }, [load]);
  useDataRefresh(load);

  // Reset page when filters change
  useEffect(() => { setPage(0); }, [filterCat, search, filterDate]);

  async function handleClear() {
    if (!await confirm('Purger le journal d\'activité ? Les entrées de plus de 30 jours seront supprimées.')) return;
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const r = await window.api.activity.clear(thirtyDaysAgo);
    if (r.success) {
      showToast('Entrées de plus de 30 jours supprimées', 'success');
      load();
    }
  }

  function formatTime(dt) {
    const d = new Date(dt);
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
      + ' ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Journal d'activité</h1>
          <p className="page__sub">{total} entrées enregistrées</p>
        </div>
        <div className="page__actions">
          {isSuperAdmin && (
            <button className="btn btn--ghost" onClick={handleClear}>Purger (+30j)</button>
          )}
        </div>
      </div>

      {/* Stats rapides */}
      {stats && (
        <div className="log-stats">
          <div className="log-stat-item">
            <span className="log-stat-item__value">{stats.todayCount}</span>
            <span className="log-stat-item__label">aujourd'hui</span>
          </div>
          <div className="log-stat-item">
            <span className="log-stat-item__value">{stats.totalCount}</span>
            <span className="log-stat-item__label">total</span>
          </div>
          {stats.byUser.slice(0, 4).map((u, i) => (
            <div key={i} className="log-stat-item">
              <span className="log-stat-item__value">{u.count}</span>
              <span className="log-stat-item__label">{u.username}</span>
            </div>
          ))}
        </div>
      )}

      {/* Filtres */}
      <div className="log-filters">
        <div className="cat-filter">
          {CATEGORIES.map(c => (
            <button key={c.value}
              className={`cat-pill ${filterCat === c.value ? 'cat-pill--active' : ''}`}
              onClick={() => setFilterCat(c.value)}>
              <span style={{ display: 'inline-flex' }}><c.icon size={14} aria-hidden="true" /></span>
              {c.label}
            </button>
          ))}
        </div>
        <div className="log-filters__row">
          <input type="text" placeholder="Rechercher dans le journal…"
            value={search} onChange={e => setSearch(e.target.value)}
            className="search-bar__input" style={{ maxWidth: 350 }} />
          <input type="date" value={filterDate} onChange={e => setFilterDate(e.target.value)}
            className="filter-input" />
          {filterDate && (
            <button className="btn btn--ghost" onClick={() => setFilterDate('')} style={{ padding: '8px 14px' }}>
              Toutes les dates
            </button>
          )}
        </div>
      </div>

      {/* Timeline */}
      <div className="card card--table">
        {loading ? (
          <div className="page-loader" style={{ height: 120 }}>Chargement…</div>
        ) : logs.length === 0 ? (
          <div className="table__empty" style={{ padding: 40 }}>Aucune entrée trouvée</div>
        ) : (
          <div className="log-timeline">
            {logs.map(entry => {
              const style = ACTION_STYLES[entry.action] || ACTION_STYLES.update;
              return (
                <div key={entry.id} className="log-entry">
                  <div className="log-entry__icon" style={{ background: style.bg, color: style.color }}>
                    {getCatIcon(entry.category)}
                  </div>
                  <div className="log-entry__body">
                    <div className="log-entry__main">
                      <span className="log-entry__details">{entry.details || entry.action}</span>
                      <span className="log-entry__badge" style={{ background: style.bg, color: style.color }}>
                        {style.label}
                      </span>
                    </div>
                    <div className="log-entry__meta">
                      <span className="log-entry__time">{formatTime(entry.created_at)}</span>
                      {entry.username && (
                        <span className="log-entry__user">par {entry.username}</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="log-pagination">
          <button className="btn btn--ghost" disabled={page === 0}
            onClick={() => setPage(p => p - 1)}>← Précédent</button>
          <span className="log-pagination__info">
            Page {page + 1} sur {totalPages}
          </span>
          <button className="btn btn--ghost" disabled={page >= totalPages - 1}
            onClick={() => setPage(p => p + 1)}>Suivant →</button>
        </div>
      )}
      <ConfirmModal {...confirmProps} />
    </div>
  );
}
