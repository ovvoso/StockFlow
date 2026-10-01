import React, { useState, useEffect, useCallback } from 'react';
import { useStation } from '../context/StationContext';
import { useFeature } from '../context/LicenseContext';
import UpgradeModal, { TierBadge } from './license/UpgradeModal';
import ConfirmModal from './ConfirmModal';
import { useConfirm } from '../hooks/useConfirm';
import { money } from '../utils/money';

// Paramètres › Caisses reliées (Super Admin) — docs/adr/0003.
export default function LinkedRegistersSection({ showToast }) {
  const station = useStation();
  const included = useFeature('linkedRegisters');
  const { confirm, confirmProps } = useConfirm();
  const [role, setRole] = useState(station.role);
  const [registers, setRegisters] = useState([]);
  const [pairing, setPairing] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [upgrade, setUpgrade] = useState(false);

  const load = useCallback(async () => {
    if (role === 'principal') setRegisters(await window.api.station.listRegisters());
  }, [role]);

  useEffect(() => { load(); }, [load]);

  // Compte à rebours du code, et liste rafraîchie pour voir la caisse apparaître.
  useEffect(() => {
    if (!pairing) return undefined;
    const id = setInterval(() => { setNow(Date.now()); load(); }, 2000);
    return () => clearInterval(id);
  }, [pairing, load]);

  async function becomePrincipal() {
    if (!included) { setUpgrade(true); return; }
    const ok = await confirm('Ce poste deviendra le Poste principal : il gardera les données du magasin et les caisses reliées s\'y connecteront. Windows peut demander d\'autoriser StockFlow sur le réseau : acceptez. Continuer ?');
    if (!ok) return;
    const r = await window.api.station.setRole('principal');
    if (r.success) { setRole('principal'); showToast('Ce poste est maintenant le Poste principal', 'success'); }
    else showToast(r.error, 'error');
  }

  async function addRegister() {
    const r = await window.api.station.startPairing();
    if (r.success) { setNow(Date.now()); setPairing(r); }
    else if (String(r.error).includes('FEATURE_REQUIRED')) setUpgrade(true);
    else showToast(r.error, 'error');
  }

  async function revoke(reg) {
    const ok = await confirm(`Révoquer ${reg.code} « ${reg.name} » ? Cette caisse ne pourra plus vendre tant qu'elle n'est pas reliée à nouveau.`);
    if (!ok) return;
    await window.api.station.revokeRegister(reg.code);
    showToast(`Caisse ${reg.code} révoquée`, 'success');
    load();
  }

  const remaining = pairing ? Math.max(0, Math.round((pairing.expiresAt - now) / 1000)) : 0;
  const fmtSeen = (d) => (d ? new Date(`${d}Z`).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'jamais');

  return (
    <>
      <div className="settings-section" style={{ marginTop: 32 }}>
        <h2 className="settings-section__title">Caisses reliées {!included && <TierBadge featureKey="linkedRegisters" />}</h2>
        <p className="settings-desc">
          Plusieurs caisses dans le même magasin : ce poste garde les données, les autres ordinateurs
          s'y relient par le réseau local et ne servent qu'à encaisser.
        </p>
      </div>

      <div className="card settings-section">
        {role !== 'principal' ? (
          <div className="locked-card" style={{ marginBottom: 0 }}>
            <p>Ce poste est un <strong>Poste unique</strong>. Pour y relier d'autres caisses, faites-en le Poste principal du magasin.</p>
            <button type="button" className="btn btn--primary" onClick={becomePrincipal}>Faire de ce poste le Poste principal</button>
          </div>
        ) : (
          <>
            {pairing && remaining > 0 ? (
              <div className="pairing-code">
                <p>Sur la nouvelle caisse : installez StockFlow, choisissez <strong>« Caisse reliée »</strong>, puis saisissez :</p>
                <div className="pairing-code__value">{pairing.code}</div>
                <p className="form-hint">
                  Valable encore {Math.floor(remaining / 60)} min {String(remaining % 60).padStart(2, '0')} s
                  {pairing.addresses?.length ? ` · adresse de ce poste : ${pairing.addresses.join(' ou ')}` : ''}
                </p>
                <button type="button" className="btn btn--ghost" onClick={() => { window.api.station.cancelPairing(); setPairing(null); }}>Terminer</button>
              </div>
            ) : (
              <button type="button" className="btn btn--primary" onClick={addRegister}>+ Ajouter une caisse</button>
            )}

            <div className="table-wrap" style={{ marginTop: 16 }}>
              <table className="table">
                <thead>
                  <tr><th>Caisse</th><th>Nom</th><th>Dernière activité</th><th className="num">Ventes du jour</th><th className="num">Chiffre du jour</th><th></th></tr>
                </thead>
                <tbody>
                  {registers.length === 0 && (
                    <tr><td colSpan={6} className="muted">Aucune caisse reliée pour l'instant.</td></tr>
                  )}
                  {registers.map((reg) => (
                    <tr key={reg.code} className={reg.revoked_at ? 'row--muted' : ''}>
                      <td className="mono td-bold">{reg.code}</td>
                      <td>{reg.name}{reg.revoked_at && <span className="badge badge--neutral" style={{ marginLeft: 8 }}>Révoquée</span>}</td>
                      <td className="muted">{fmtSeen(reg.last_seen_at)}</td>
                      <td className="num mono">{reg.sales_today}</td>
                      <td className="num mono">{money(reg.revenue_today)}</td>
                      <td className="td-actions">
                        {!reg.revoked_at && <button className="btn-sm btn-sm--danger" onClick={() => revoke(reg)}>Révoquer</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {upgrade && <UpgradeModal featureKey="linkedRegisters" onClose={() => setUpgrade(false)} />}
      <ConfirmModal {...confirmProps} />
    </>
  );
}
