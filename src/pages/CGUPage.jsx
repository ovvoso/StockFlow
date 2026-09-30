import React, { useState } from 'react';
import AuthScreen from '../components/license/AuthScreen';
import CguText from '../components/license/CguText';
import { CGU_VERSION, PUBLISHER_NAME } from '../data/cgu';

// Acceptation des CGU : à la première installation, puis à chaque nouvelle version.
export default function CGUPage({ previousVersion, onDone }) {
  const [checked, setChecked] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleAccept() {
    if (!checked) return;
    setLoading(true);
    await window.api.settings.set('cgu_accepted_at', new Date().toISOString());
    await window.api.settings.set('cgu_version', CGU_VERSION);
    onDone();
  }

  return (
    <AuthScreen
      wide
      title="Conditions d'utilisation"
      subtitle={previousVersion
        ? `Les conditions d'utilisation ont changé (version ${CGU_VERSION}). Veuillez les lire et les accepter pour continuer.`
        : 'Veuillez lire et accepter les conditions avant de continuer'}
    >
      <p className="cgu-meta">StockFlow, édité par <strong>{PUBLISHER_NAME}</strong> — version {CGU_VERSION}</p>

      <CguText />

      <label className="cgu-check">
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
        <span>J'ai lu et j'accepte les conditions d'utilisation de StockFlow, éditées par {PUBLISHER_NAME}.</span>
      </label>

      <button className="lp-submit" onClick={handleAccept} disabled={!checked || loading}>
        {loading
          ? <span className="lp-submit__spinner" />
          : <><span>Accepter et continuer</span><span className="lp-submit__arrow">→</span></>}
      </button>
    </AuthScreen>
  );
}
