import React, { useState } from 'react';
import AuthScreen from '../components/license/AuthScreen';

// Installation neuve : rôle du poste (CONTEXT.md, docs/adr/0003).
const ROLES = [
  {
    id: 'single',
    title: 'Poste unique',
    text: 'Une boutique, un ordinateur. Toutes les données sont sur ce poste. C\'est le choix le plus courant.',
  },
  {
    id: 'principal',
    title: 'Poste principal',
    text: 'Le poste du gérant, qui garde les données de tout le magasin et auquel se relient les autres caisses. Licence Entreprise.',
  },
  {
    id: 'register',
    title: 'Caisse reliée',
    text: 'Une caisse supplémentaire qui vend en passant par le Poste principal du magasin. Aucune donnée sur ce poste.',
  },
];

export default function RolePage({ onChosen, onChooseRegister }) {
  const [choice, setChoice] = useState('single');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    if (choice === 'register') { onChooseRegister(); return; }
    setSaving(true);
    const r = await window.api.station.setRole(choice);
    setSaving(false);
    if (r.success) onChosen();
    else setError(r.error);
  }

  return (
    <AuthScreen wide title="Rôle de ce poste" subtitle="Comment cet ordinateur sera-t-il utilisé dans votre commerce ?">
      {error && <div className="lp-error"><span>⚠</span><span>{error}</span></div>}
      <div className="role-choices" role="radiogroup">
        {ROLES.map((r) => (
          <button
            key={r.id}
            type="button"
            role="radio"
            aria-checked={choice === r.id}
            className={`role-choice ${choice === r.id ? 'role-choice--active' : ''}`}
            onClick={() => setChoice(r.id)}
          >
            <span className="role-choice__title">{r.title}</span>
            <span className="role-choice__text">{r.text}</span>
          </button>
        ))}
      </div>
      <button type="button" className="lp-submit" onClick={confirm} disabled={saving}>
        {saving ? <span className="lp-submit__spinner" /> : <><span>Continuer</span><span className="lp-submit__arrow">→</span></>}
      </button>
      <p className="lp-hint">Un Poste unique pourra devenir Poste principal plus tard, sans perdre ses données.</p>
    </AuthScreen>
  );
}
