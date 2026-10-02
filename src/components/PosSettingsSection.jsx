import React, { useState, useEffect } from 'react';
import Switch from './Switch';
import { useStation } from '../context/StationContext';
import { useFeature } from '../context/LicenseContext';
import UpgradeModal, { TierBadge } from './license/UpgradeModal';

// Paramètres › Mode Caisse : choix qui changent la façon d'encaisser.
const DEFAULTS = { pos_ask_client: '1', register_ask_client: '0', sell_beyond_stock: '1' };

export default function PosSettingsSection({ showToast }) {
  const { role } = useStation();
  const cashSessions = useFeature('cashSessions');
  const [upgrade, setUpgrade] = useState(false);
  const [values, setValues] = useState(null);
  const [threshold, setThreshold] = useState('');
  useEffect(() => { window.api.settings.get('cash_diff_threshold').then((v) => setThreshold(v || '1000')); }, []);

  async function saveThreshold() {
    const n = Number(threshold);
    if (!Number.isFinite(n) || n < 0) { showToast('Seuil invalide', 'error'); return; }
    await window.api.settings.set('cash_diff_threshold', String(n));
    showToast('Réglage enregistré', 'success');
  }

  useEffect(() => {
    Promise.all(Object.keys(DEFAULTS).map((k) => window.api.settings.get(k)))
      .then((vals) => setValues(Object.fromEntries(Object.keys(DEFAULTS).map((k, i) => [k, (vals[i] ?? DEFAULTS[k]) === '1']))));
  }, []);

  if (!values) return null;

  async function set(key, on) {
    setValues((v) => ({ ...v, [key]: on }));
    await window.api.settings.set(key, on ? '1' : '0');
    showToast('Réglage enregistré', 'success');
  }

  return (
    <>
      <div className="settings-section" style={{ marginTop: 32 }}>
        <h2 className="settings-section__title">Mode Caisse</h2>
      </div>
      <div className="card settings-section switch-list">
        <Switch
          label="Client à chaque vente"
          hint="Choisir le client en caisse (crédit, fidélité)."
          checked={values.pos_ask_client}
          onChange={(on) => set('pos_ask_client', on)}
        />
        {role === 'principal' && (
          <Switch
            label="Client sur les caisses reliées"
            hint="Souvent inutile en grande surface."
            checked={values.register_ask_client}
            onChange={(on) => set('register_ask_client', on)}
          />
        )}
        <Switch
          label="Vendre même si le stock affiché est épuisé"
          hint="Le client a l'article en main : la vente passe et une alerte « stock incohérent » signale l'écart."
          checked={values.sell_beyond_stock}
          onChange={(on) => set('sell_beyond_stock', on)}
        />
        {cashSessions && (
          <label className="switch-row">
            <span className="switch-row__text">
              <span className="switch-row__label">Alerte d'écart de caisse à partir de</span>
              <span className="switch-row__hint">À la clôture, le gérant est prévenu si l'écart dépasse ce montant.</span>
            </span>
            <input
              type="number" min="0" className="threshold-input" value={threshold}
              onChange={(e) => setThreshold(e.target.value)} onBlur={saveThreshold}
            />
          </label>
        )}
        {!cashSessions && (
          <button type="button" className="switch-row switch-row--locked" onClick={() => setUpgrade(true)}>
            <span className="switch-row__text">
              <span className="switch-row__label">Fond de caisse, espèces et clôture</span>
              <span className="switch-row__hint">Ouverture, entrées / sorties d'espèces, clôture et ticket Z par caissier.</span>
            </span>
            <TierBadge featureKey="cashSessions" />
          </button>
        )}
      </div>
      {upgrade && <UpgradeModal featureKey="cashSessions" onClose={() => setUpgrade(false)} />}
    </>
  );
}
