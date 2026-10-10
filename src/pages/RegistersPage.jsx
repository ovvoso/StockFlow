import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useFeature, useLicense } from '../context/LicenseContext';
import { useDataRefresh } from '../context/DataRefreshContext';
import Modal from '../components/Modal';
import ConfirmModal from '../components/ConfirmModal';
import { useConfirm } from '../hooks/useConfirm';
import UpgradeModal, { TierBadge } from '../components/license/UpgradeModal';
import { money } from '../utils/money';
import { formatTicket } from '../../shared/ticket';

// Caisses : état des caisses du magasin et ventes en direct (docs/adr/0003).
// Lecture pour les Admins ; ajout, révocation et réactivation pour le Super Admin.

const Icon = {
  user: <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" />,
  receipt: <path d="M4 2v20l3-2 3 2 3-2 3 2 3-2 1 .7V2l-3 2-3-2-3 2-3-2-3 2zM8 8h8M8 12h8M8 16h5" />,
  clock: <path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2" />,
  more: <path d="M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM19 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM5 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z" />,
  monitor: <path d="M2 4h20v12H2zM8 20h8M12 16v4" />,
};
function Svg({ name, size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {Icon[name]}
    </svg>
  );
}

/** « à l'instant », « il y a 5 min », « 14:32 » */
function since(sqlDate) {
  if (!sqlDate) return '—';
  const d = new Date(sqlDate.includes('T') ? sqlDate : `${sqlDate.replace(' ', 'T')}Z`);
  const min = Math.round((Date.now() - d.getTime()) / 60000);
  if (min < 1) return 'à l\'instant';
  if (min < 60) return `il y a ${min} min`;
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function RegisterCard({ code, name, status, user, sales, revenue, lastSale, actions }) {
  const [menu, setMenu] = useState(false);
  const label = { online: 'En ligne', offline: 'Hors ligne', revoked: 'Révoquée', self: 'Ce poste' }[status];
  return (
    <div className={`reg-card reg-card--${status}`}>
      <div className="reg-card__head">
        <span className={`reg-dot reg-dot--${status}`} title={label} aria-label={label} />
        <span className="reg-card__code">{code}</span>
        <span className="reg-card__name" title={name}>{name}</span>
        {actions?.length > 0 && (
          <div className="reg-menu">
            <button type="button" className="reg-menu__btn" onClick={() => setMenu(!menu)} aria-label="Actions"><Svg name="more" /></button>
            {menu && (
              <div className="reg-menu__list" onMouseLeave={() => setMenu(false)}>
                {actions.map((a) => (
                  <button key={a.label} type="button" className={a.danger ? 'reg-menu__danger' : ''} onClick={() => { setMenu(false); a.run(); }}>{a.label}</button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="reg-card__stats">
        <span title="Caissier connecté"><Svg name="user" /> {user || '—'}</span>
        <span title="Ventes du jour"><Svg name="receipt" /> {sales}</span>
        <span title="Dernière vente"><Svg name="clock" /> {since(lastSale)}</span>
      </div>
      <div className="reg-card__revenue">{money(revenue)}</div>
    </div>
  );
}

// Journal filtré sur une caisse (lu par l'écran Journal à son ouverture).
function openJournal(code) {
  try { sessionStorage.setItem('stockflow:journal-station', code); } catch { /* rien */ }
  window.dispatchEvent(new CustomEvent('stockflow:navigate', { detail: 'activity' }));
}

export default function RegistersPage({ showToast }) {
  const { isSuperAdmin, user } = useAuth();
  const included = useFeature('linkedRegisters');
  const maxRegisters = useLicense().status?.license?.maxLinkedRegisters || 0;
  const { confirm, confirmProps } = useConfirm();
  const [data, setData] = useState(null);
  const [pairing, setPairing] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [upgrade, setUpgrade] = useState(false);
  const [renaming, setRenaming] = useState(null);

  const [pkg, setPkg] = useState(null);
  // Fil des ventes du jour : 30 par 30 (« Voir plus »).
  const FEED_PAGE = 30;
  const [feedLimit, setFeedLimit] = useState(FEED_PAGE);
  const load = useCallback(async () => setData(await window.api.station.overview({ feedLimit })), [feedLimit]);
  useEffect(() => { if (isSuperAdmin) window.api.station.updatePackage().then(setPkg); }, [isSuperAdmin]);

  async function publishUpdate() {
    const r = await window.api.station.publishUpdate();
    if (r.canceled) return;
    if (!r.success) { showToast(r.error, 'error'); return; }
    setPkg((p) => ({ ...p, update: r.update }));
    showToast(`Les caisses peuvent se mettre à jour en ${r.update.version}`, 'success');
  }
  useEffect(() => { load(); }, [load]);
  useDataRefresh(load);
  // L'état « en ligne » dépend du temps : rafraîchi régulièrement même sans vente.
  useEffect(() => { const id = setInterval(load, 10000); return () => clearInterval(id); }, [load]);
  useEffect(() => {
    if (!pairing) return undefined;
    const id = setInterval(() => { setNow(Date.now()); load(); }, 1000);
    return () => clearInterval(id);
  }, [pairing, load]);

  // Caisse appairée pendant que le code est affiché : on ferme et on l'annonce.
  useEffect(() => {
    if (pairing && data?.lastPaired && data.lastPaired.at >= pairing.startedAt) {
      showToast(`${data.lastPaired.code} « ${data.lastPaired.name} » est reliée`, 'success');
      setPairing(null);
    }
  }, [data, pairing, showToast]);

  if (!data) return null;

  async function becomePrincipal() {
    if (!included) { setUpgrade(true); return; }
    const ok = await confirm('Ce poste deviendra le Poste principal du magasin. Windows peut demander d\'autoriser StockFlow sur le réseau : acceptez. Continuer ?');
    if (!ok) return;
    const r = await window.api.station.setRole('principal');
    if (r.success) { showToast('Ce poste est le Poste principal', 'success'); load(); } else showToast(r.error, 'error');
  }

  async function addRegister() {
    const r = await window.api.station.startPairing();
    if (r.success) { setNow(Date.now()); setPairing({ ...r, startedAt: Date.now() }); } else if (String(r.error).includes('FEATURE_REQUIRED')) setUpgrade(true); else showToast(r.error, 'error');
  }

  async function revoke(reg) {
    if (!(await confirm(`Révoquer ${reg.code} « ${reg.name} » ? Elle ne pourra plus vendre jusqu'à sa réactivation.`))) return;
    await window.api.station.revokeRegister(reg.code);
    showToast(`${reg.code} révoquée`, 'success');
    load();
  }

  async function reactivate(reg) {
    const r = await window.api.station.reactivateRegister(reg.code);
    if (!r.success) { showToast(r.error, 'error'); return; }
    showToast(`${reg.code} réactivée`, 'success');
    load();
  }

  async function saveName(e) {
    e.preventDefault();
    const r = await window.api.station.renameRegister(renaming.code, renaming.name);
    if (!r.success) { showToast(r.error, 'error'); return; }
    setRenaming(null);
    load();
  }

  // ── Poste unique : un seul appel à l'action ─────────────────
  if (data.role !== 'principal') {
    return (
      <div className="page">
        <div className="page__header"><div><h1 className="page__title">Caisses</h1></div></div>
        <div className="card reg-empty">
          <div className="reg-empty__icon"><Svg name="monitor" size={40} /></div>
          <h2>Plusieurs caisses dans votre magasin ?</h2>
          <p>Faites de ce poste le Poste principal : les autres ordinateurs s'y relient et encaissent, vous suivez tout ici.</p>
          {isSuperAdmin && (
            <button type="button" className="btn btn--primary" onClick={becomePrincipal}>
              Activer le Poste principal {!included && <TierBadge featureKey="linkedRegisters" />}
            </button>
          )}
        </div>
        {upgrade && <UpgradeModal featureKey="linkedRegisters" onClose={() => setUpgrade(false)} />}
        <ConfirmModal {...confirmProps} />
      </div>
    );
  }

  const active = data.registers.filter((r) => !r.revoked_at);
  const online = active.filter((r) => r.online).length;
  const salesToday = data.self.sales_today + active.reduce((n, r) => n + r.sales_today, 0);
  const revenueToday = data.self.revenue_today + active.reduce((n, r) => n + r.revenue_today, 0);
  const remaining = pairing ? Math.max(0, Math.round((pairing.expiresAt - now) / 1000)) : 0;
  const knownCodes = new Set([data.self.code, ...data.registers.map((r) => r.code)]);

  return (
    <div className="page">
      <div className="page__header">
        <div><h1 className="page__title">Caisses</h1></div>
        <div className="reg-actions">
          <span className="reg-quota" title="Caisses reliées actives / maximum de la licence">{active.length}/{maxRegisters}</span>
          {isSuperAdmin && (
            <button
              type="button"
              className="btn btn--primary"
              onClick={addRegister}
              disabled={active.length >= maxRegisters}
              title={active.length >= maxRegisters ? `Votre licence permet ${maxRegisters} caisse(s) reliée(s)` : undefined}
            >
              + Ajouter une caisse
            </button>
          )}
        </div>
      </div>

      <div className="reg-kpis">
        <div className="reg-kpi"><span className="reg-kpi__value">{online}<small>/{active.length}</small></span><span className="reg-kpi__label">caisses en ligne</span></div>
        <div className="reg-kpi"><span className="reg-kpi__value">{salesToday}</span><span className="reg-kpi__label">ventes aujourd'hui</span></div>
        <div className="reg-kpi"><span className="reg-kpi__value">{money(revenueToday)}</span><span className="reg-kpi__label">chiffre du jour</span></div>
      </div>

      <div className="reg-layout">
        <div className="reg-grid">
          <RegisterCard
            code={data.self.code} name={data.self.name} status="self" user={user?.username}
            sales={data.self.sales_today} revenue={data.self.revenue_today} lastSale={data.self.last_sale_at}
          />
          {data.registers.map((r) => (
            <RegisterCard
              key={r.code}
              code={r.code} name={r.name}
              status={r.revoked_at ? 'revoked' : r.online ? 'online' : 'offline'}
              user={r.online ? r.last_user : null}
              sales={r.sales_today} revenue={r.revenue_today} lastSale={r.last_sale_at}
              actions={isSuperAdmin ? [
                { label: "Voir l'activité", run: () => openJournal(r.code) },
                { label: 'Renommer', run: () => setRenaming({ code: r.code, name: r.name }) },
                r.revoked_at
                  ? { label: 'Réactiver', run: () => reactivate(r) }
                  : { label: 'Révoquer', danger: true, run: () => revoke(r) },
              ] : []}
            />
          ))}
        </div>

        <div className="card reg-feed">
          <h3 className="card__title reg-feed__title">
            <span><span className="reg-dot reg-dot--online reg-dot--pulse" /> Ventes en direct</span>
            <small>Aujourd'hui · {data.feedTotal}</small>
          </h3>
          {data.feed.length === 0 && <p className="muted">Aucune vente aujourd'hui.</p>}
          <ul className="reg-feed__list">
            {data.feed.map((s) => (
              <li key={s.id}>
                <span className={`reg-badge ${knownCodes.has(s.register_code) ? '' : 'reg-badge--muted'}`}>{s.register_code}</span>
                <span className="reg-feed__main">
                  <span className="mono">{formatTicket(s.register_code, s.ticket_seq)}</span>
                  <small>{s.seller || '—'} · {s.items} art.</small>
                </span>
                <span className="reg-feed__right">
                  <strong>{money(s.total)}</strong>
                  <small>{since(s.date)}</small>
                </span>
              </li>
            ))}
            {data.feed.length < data.feedTotal && (
              <li className="reg-feed__more">
                <button type="button" className="btn btn--ghost" onClick={() => setFeedLimit((n) => n + FEED_PAGE)}>
                  Voir plus ({data.feedTotal - data.feed.length})
                </button>
              </li>
            )}
          </ul>
        </div>
        {isSuperAdmin && pkg && (
          <div className="card reg-update">
            {pkg.update?.version === pkg.appVersion ? (
              <span className="reg-update__ok">✓ Mise à jour {pkg.appVersion} prête pour les caisses</span>
            ) : (
              <>
                <span>Mise à jour des caisses : déposez l'installateur <strong>{pkg.appVersion}</strong></span>
                <button type="button" className="btn btn--ghost" onClick={publishUpdate}>Choisir…</button>
              </>
            )}
          </div>
        )}
      </div>

      {pairing && (
        <Modal title="Ajouter une caisse" isOpen onClose={() => { window.api.station.cancelPairing(); setPairing(null); }} width={460}>
          {remaining > 0 ? (
            <div className="pairing-code">
              <p>Sur le nouvel ordinateur : <strong>Caisse reliée</strong>, puis ce code.</p>
              <div className="pairing-code__value">{pairing.code}</div>
              <p className="form-hint">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</p>
              {pairing.addresses?.length > 0 && (
                <details className="pairing-code__manual">
                  <summary>Adresse de ce poste</summary>
                  <p className="mono">{pairing.addresses.join('  ·  ')}</p>
                </details>
              )}
            </div>
          ) : (
            <div className="pairing-code">
              <p>Code expiré.</p>
              <button type="button" className="btn btn--primary" onClick={addRegister}>Nouveau code</button>
            </div>
          )}
        </Modal>
      )}

      {renaming && (
        <Modal title={`Renommer ${renaming.code}`} isOpen onClose={() => setRenaming(null)} width={420}>
          <form onSubmit={saveName} className="modal-form">
            <div className="form-group">
              <label>Nom</label>
              <input value={renaming.name} onChange={(e) => setRenaming({ ...renaming, name: e.target.value })} maxLength={60} autoFocus />
            </div>
            <div className="modal-form__actions">
              <button type="button" className="btn btn--ghost" onClick={() => setRenaming(null)}>Annuler</button>
              <button type="submit" className="btn btn--primary">Enregistrer</button>
            </div>
          </form>
        </Modal>
      )}

      {upgrade && <UpgradeModal featureKey="linkedRegisters" onClose={() => setUpgrade(false)} />}
      <ConfirmModal {...confirmProps} />
    </div>
  );
}
