import React, { useState, useEffect } from 'react';
import Switch from './Switch';
import { useStation } from '../context/StationContext';

// Paramètres › Mode Caisse : choix qui changent la façon d'encaisser.
const DEFAULTS = { pos_ask_client: '1', register_ask_client: '0', sell_beyond_stock: '1' };

export default function PosSettingsSection({ showToast }) {
  const { role } = useStation();
  const [values, setValues] = useState(null);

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
      </div>
    </>
  );
}
