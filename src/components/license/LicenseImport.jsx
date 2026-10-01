import React, { useState } from 'react';

/**
 * Import d'une licence : fichier (cas normal) ou contenu collé (licence reçue par
 * e-mail ou WhatsApp). Sert à l'activation comme au renouvellement.
 */
export default function LicenseImport({ onActivated, submitLabel = 'Importer le fichier de licence' }) {
  const [pasteMode, setPasteMode] = useState(false);
  const [text, setText]           = useState('');
  const [error, setError]         = useState('');
  const [loading, setLoading]     = useState(false);

  async function run(action) {
    setLoading(true);
    setError('');
    const r = await action();
    setLoading(false);
    if (r.success) { onActivated(r.status); return; }
    if (!r.canceled) setError(r.error || 'Licence refusée.');
  }

  return (
    <div className="lic-import">
      {error && <div className="lp-error"><span>⚠</span><span>{error}</span></div>}

      {pasteMode ? (
        <>
          <textarea
            className="lic-import__paste"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder='Collez ici le contenu complet de la licence, commençant par {'
            rows={6}
            autoFocus
            disabled={loading}
          />
          <button
            type="button"
            className="lp-submit"
            disabled={loading || !text.trim()}
            onClick={() => run(() => window.api.license.activateText(text))}
          >
            {loading ? <span className="lp-submit__spinner" /> : <span>Activer StockFlow</span>}
          </button>
        </>
      ) : (
        <button
          type="button"
          className="lp-submit"
          disabled={loading}
          onClick={() => run(() => window.api.license.importFile())}
        >
          {loading ? <span className="lp-submit__spinner" /> : <><span>{submitLabel}</span><span className="lp-submit__arrow">→</span></>}
        </button>
      )}

      <button
        type="button"
        className="lic-import__switch"
        onClick={() => { setPasteMode(!pasteMode); setError(''); }}
        disabled={loading}
      >
        {pasteMode ? 'Importer un fichier à la place' : 'J\'ai reçu la licence sous forme de texte'}
      </button>
    </div>
  );
}
