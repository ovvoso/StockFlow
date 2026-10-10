import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  AlertTriangle, Banknote, Cpu, Download, KeyRound, List, MonitorSmartphone, Package, Receipt,
  Settings, Truck, UserCog, Users, WifiOff, X,
} from 'lucide-react';
import { useDataRefresh } from '../context/DataRefreshContext';
import { useFeature } from '../context/LicenseContext';
import UpgradeModal, { TierBadge } from '../components/license/UpgradeModal';
import { money } from '../utils/money';
import { formatTicket } from '../../shared/ticket';

// Journal d'activité (licence Pro) : qui a fait quoi, quand, depuis quel poste.
// Clic sur une entrée : son détail (ticket, clôture, avant → après…).

const GROUPS = [
  { value: '',         label: 'Tout',        icon: List },
  { value: 'sale',     label: 'Ventes',      icon: Receipt },
  { value: 'cash',     label: 'Caisse',      icon: Banknote },
  { value: 'stock',    label: 'Stock',       icon: Truck },
  { value: 'product',  label: 'Produits',    icon: Package },
  { value: 'auth',     label: 'Connexions',  icon: KeyRound },
  { value: 'user',     label: 'Comptes',     icon: UserCog },
  { value: 'station',  label: 'Caisses',     icon: MonitorSmartphone },
  { value: 'contact',  label: 'Contacts',    icon: Users },
  { value: 'settings', label: 'Paramètres',  icon: Settings },
];
const ICON_OF = {
  sale: Receipt, return: Receipt, cash: Banknote, stock: Truck, purchase: Truck, product: Package, category: Package,
  promotion: Package, auth: KeyRound, user: UserCog, station: MonitorSmartphone, client: Users, supplier: Users,
  settings: Settings, store: Settings, system: Cpu,
};
const TONE = { create: 'ok', login: 'accent', update: 'info', delete: 'danger', login_fail: 'danger', export: 'info', lock: 'muted', logout: 'muted' };
const PERIODS = [
  { value: 'today', label: "Aujourd'hui" },
  { value: '7d', label: '7 jours' },
  { value: '30d', label: '30 jours' },
  { value: 'custom', label: 'Dates…' },
];
const PAGE_SIZE = 50;
const STATION_KEY = 'stockflow:journal-station'; // filtre posé depuis l'écran Caisses

const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function rangeOf(period, custom) {
  const today = new Date();
  if (period === 'custom') return custom;
  const days = { today: 0, '7d': 6, '30d': 29 }[period];
  const from = new Date(today);
  from.setDate(today.getDate() - days);
  return { from: isoDay(from), to: isoDay(today) };
}
const dayLabel = (iso) => {
  const today = isoDay(new Date());
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (iso === today) return "Aujourd'hui";
  if (iso === isoDay(y)) return 'Hier';
  return new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
};

export default function ActivityLogPage({ showToast }) {
  const exportsIncluded = useFeature('exports');
  const [period, setPeriod] = useState('today');
  const [custom, setCustom] = useState({ from: isoDay(new Date()), to: isoDay(new Date()) });
  const [station, setStation] = useState(() => {
    try { const s = sessionStorage.getItem(STATION_KEY); sessionStorage.removeItem(STATION_KEY); if (s) return s; } catch { /* rien */ }
    return '';
  });
  const [username, setUsername] = useState('');
  const [group, setGroup] = useState('');
  const [alertOnly, setAlertOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState(null);
  const [upgrade, setUpgrade] = useState(false);

  const range = rangeOf(period, custom);
  const filters = useMemo(() => ({
    from: range.from, to: range.to, station: station || undefined, username: username || undefined,
    group: group || undefined, alertOnly, search: search.trim() || undefined,
  }), [range.from, range.to, station, username, group, alertOnly, search]);

  const load = useCallback(async () => {
    const [r, s] = await Promise.all([
      window.api.activity.getLog({ ...filters, limit }),
      window.api.activity.getStats({ from: filters.from, to: filters.to }),
    ]);
    setLogs(r.logs);
    setTotal(r.total);
    setStats(s);
  }, [filters, limit]);
  useEffect(() => { load(); }, [load]);
  useDataRefresh(load);
  useEffect(() => { setLimit(PAGE_SIZE); }, [filters]);

  async function openDetail(id) {
    setSelected(await window.api.activity.detail(id));
  }

  async function exportCsv() {
    if (!exportsIncluded) { setUpgrade(true); return; }
    const r = await window.api.activity.export(filters);
    if (r.success) showToast('Journal exporté', 'success');
  }

  // Groupement par jour (heure locale).
  const byDay = useMemo(() => {
    const out = [];
    for (const l of logs) {
      const day = String(l.local_at || l.created_at).slice(0, 10);
      if (out.at(-1)?.day !== day) out.push({ day, items: [] });
      out.at(-1).items.push(l);
    }
    return out;
  }, [logs]);
  const showStations = (stats?.stations?.length || 0) > 1 || station;

  return (
    <div className="page journal">
      <div className="page__header">
        <div>
          <h1 className="page__title">Journal d'activité</h1>
          <p className="page__sub">Tout ce qui se passe sur le Poste principal et les caisses</p>
        </div>
        <button type="button" className="btn btn--ghost" onClick={exportCsv}>
          <Download size={16} aria-hidden="true" /> Exporter (CSV) {!exportsIncluded && <TierBadge featureKey="exports" />}
        </button>
      </div>

      {stats && (
        <div className="journal-kpis">
          <div className="journal-kpi"><b>{stats.total}</b><span>Événements</span></div>
          <div className="journal-kpi"><b>{stats.stations.length}</b><span>Postes actifs</span></div>
          <button type="button" className={`journal-kpi journal-kpi--alert ${alertOnly ? 'journal-kpi--on' : ''}`} onClick={() => setAlertOnly((v) => !v)}
            title="Afficher seulement les événements à surveiller">
            <b>{stats.alerts}</b><span>À surveiller</span>
          </button>
        </div>
      )}

      <div className="journal-filters">
        <div className="journal-filters__row">
          {PERIODS.map((p) => (
            <button key={p.value} type="button" className={`cat-pill ${period === p.value ? 'cat-pill--active' : ''}`} onClick={() => setPeriod(p.value)}>{p.label}</button>
          ))}
          {period === 'custom' && (
            <>
              <input type="date" className="filter-input" value={custom.from} max={custom.to} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
              <input type="date" className="filter-input" value={custom.to} min={custom.from} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
            </>
          )}
          {showStations && (
            <select className="filter-input" value={station} onChange={(e) => setStation(e.target.value)} aria-label="Poste">
              <option value="">Tous les postes</option>
              {stats?.stations.map((s) => <option key={s.code} value={s.code}>{s.name === 'Poste principal' ? `Poste principal (${s.code})` : `${s.code} — ${s.name}`}</option>)}
            </select>
          )}
          <select className="filter-input" value={username} onChange={(e) => setUsername(e.target.value)} aria-label="Utilisateur">
            <option value="">Tous les utilisateurs</option>
            {stats?.users.map((u) => <option key={u.username} value={u.username}>{u.username}</option>)}
          </select>
          <input type="search" className="filter-input journal-filters__search" placeholder="Rechercher (ticket, produit, montant…)"
            value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="journal-filters__row">
          {GROUPS.map((g) => (
            <button key={g.value} type="button" className={`cat-pill ${group === g.value ? 'cat-pill--active' : ''}`} onClick={() => setGroup(g.value)}>
              <g.icon size={14} aria-hidden="true" /> {g.label}
            </button>
          ))}
          <button type="button" className={`cat-pill journal-alert-pill ${alertOnly ? 'cat-pill--active' : ''}`} onClick={() => setAlertOnly((v) => !v)}>
            <AlertTriangle size={14} aria-hidden="true" /> À surveiller
          </button>
        </div>
      </div>

      <div className={`journal-body ${selected ? 'journal-body--detail' : ''}`}>
        <div className="journal-list">
          {byDay.length === 0 && <div className="card journal-empty">Aucun événement pour ces filtres.</div>}
          {byDay.map(({ day, items }) => (
            <section key={day}>
              <h2 className="journal-day">{dayLabel(day)}</h2>
              {items.map((l) => {
                const Icon = ICON_OF[l.category] || List;
                return (
                  <button key={l.id} type="button" onClick={() => openDetail(l.id)}
                    className={`journal-row ${l.alert ? 'journal-row--alert' : ''} ${selected?.entry.id === l.id ? 'journal-row--selected' : ''}`}>
                    <span className="journal-row__time">{String(l.local_at || l.created_at).slice(11, 16)}</span>
                    {showStations && (
                      <span className={`journal-station ${l.station_name === 'Poste principal' ? 'journal-station--main' : ''}`}>
                        {l.station_name === 'Poste principal' ? 'Principal' : l.station_code}
                      </span>
                    )}
                    <span className={`journal-row__icon journal-tone--${TONE[l.action] || 'info'}`}><Icon size={15} aria-hidden="true" /></span>
                    <span className="journal-row__text">
                      {l.username && <b>{l.username}</b>} {l.details}
                    </span>
                    {l.origin === 'offline' && <span className="journal-offline" title="Fait hors ligne, reçu au retour de la connexion"><WifiOff size={13} aria-hidden="true" /> hors ligne</span>}
                    {l.alert ? <AlertTriangle size={15} className="journal-row__alert" aria-label="À surveiller" /> : null}
                  </button>
                );
              })}
            </section>
          ))}
          {logs.length < total && (
            <button type="button" className="btn btn--ghost journal-more" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
              Voir plus ({total - logs.length} restants)
            </button>
          )}
        </div>

        {selected && <JournalDetail detail={selected} onClose={() => setSelected(null)} />}
      </div>
      {upgrade && <UpgradeModal featureKey="exports" onClose={() => setUpgrade(false)} />}
    </div>
  );
}

const PAY = { cash: 'Espèces', mobile: 'Mobile Money', card: 'Carte' };

/** Panneau de détail : l'objet concerné, ou l'avant → après d'une modification. */
function JournalDetail({ detail, onClose }) {
  const { entry, entity } = detail;
  const meta = entry.meta || {};
  const sale = entity?.sale || meta.sale;
  const items = entity?.items || meta.items;
  return (
    <aside className="card journal-detail" aria-label="Détail de l'événement">
      <div className="journal-detail__head">
        <div>
          <h3>{entry.details}</h3>
          <p>
            {entry.station_name || entry.station_code} · {entry.username || '—'} · {String(entry.local_at).slice(0, 16).replace(' ', ' à ')}
            {entry.origin === 'offline' ? ' · fait hors ligne' : ''}
          </p>
        </div>
        <button type="button" className="btn-icon" onClick={onClose} aria-label="Fermer le détail"><X size={16} aria-hidden="true" /></button>
      </div>

      {sale && (
        <>
          <h4>Ticket {formatTicket(sale.register_code, sale.ticket_seq)}{entity ? '' : ' (vente annulée)'}</h4>
          <table className="journal-detail__table">
            <tbody>
              {(items || []).map((it, i) => (
                <tr key={i}><td>{it.product_name || `Produit ${it.product_id}`} × {it.quantity}</td><td>{money(it.unit_price * it.quantity)}</td></tr>
              ))}
              {sale.discount_amount > 0 && <tr><td>Remise</td><td>−{money(sale.discount_amount)}</td></tr>}
              <tr className="journal-detail__total"><td>Total</td><td>{money(sale.total)}</td></tr>
              <tr><td>Payé par</td><td>{PAY[sale.payment_method] || PAY.cash}{sale.payment_ref ? ` · ${sale.payment_ref}` : ''}</td></tr>
              <tr><td>Client</td><td>{sale.client_name || '—'}</td></tr>
            </tbody>
          </table>
        </>
      )}

      {entry.entity_type === 'cash_session' && entity?.session && (
        <>
          <h4>Session de caisse n°{entity.session.id}</h4>
          <table className="journal-detail__table">
            <tbody>
              <tr><td>Fond de caisse</td><td>{money(entity.session.opening_float)}</td></tr>
              {Object.entries(entity.byMethod).map(([m, v]) => (
                <tr key={m}><td>{PAY[m]} ({v.count})</td><td>{money(v.total)}</td></tr>
              ))}
              <tr><td>Entrées / sorties d'espèces</td><td>+{money(entity.cashIn)} / −{money(entity.cashOut)}</td></tr>
              <tr className="journal-detail__total"><td>Espèces attendues</td><td>{money(entity.expected)}</td></tr>
              {entity.session.closed_at && (
                <>
                  <tr><td>Espèces comptées</td><td>{money(entity.session.counted_cash)}</td></tr>
                  <tr className={entity.session.difference ? 'journal-detail__gap' : ''}><td>Écart</td><td>{money(entity.session.difference)}</td></tr>
                </>
              )}
            </tbody>
          </table>
        </>
      )}

      {entry.entity_type === 'inventory' && entity?.lines && (
        <>
          <h4>Inventaire n°{entity.id} — écarts</h4>
          <table className="journal-detail__table">
            <tbody>
              {entity.lines.filter((l) => l.difference !== 0).map((l) => (
                <tr key={l.product_id}><td>{l.name}</td><td>{l.expected} → {l.counted} ({l.difference > 0 ? '+' : ''}{l.difference})</td></tr>
              ))}
              {!entity.lines.some((l) => l.difference !== 0) && <tr><td colSpan={2}>Aucun écart</td></tr>}
            </tbody>
          </table>
        </>
      )}

      {meta.changes?.length > 0 && (
        <>
          <h4>Modifications</h4>
          <table className="journal-detail__table">
            <tbody>
              {meta.changes.map((c, i) => (
                <tr key={i}><td>{c.label}</td><td><span className="journal-before">{String(c.before ?? '—')}</span> → <b>{String(c.after ?? '—')}</b></td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {entry.entity_type === 'product' && entity && (
        <p className="journal-detail__note">Aujourd'hui : {entity.name} — {money(entity.price)} — stock {entity.quantity}</p>
      )}
      {entry.entity_type && !entity && !sale && <p className="journal-detail__note">L'élément concerné n'existe plus.</p>}
    </aside>
  );
}
