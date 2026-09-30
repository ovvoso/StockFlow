import React, { useState, useEffect } from 'react';
import AuthScreen from '../components/license/AuthScreen';
import CompanyFields from '../components/company/CompanyFields';

// Installation : Profil entreprise, juste après la création du Super Admin.
// Seul le nom est exigé ; le reste se complète plus tard dans Paramètres.
export default function CompanySetupPage({ onDone }) {
  const [company, setCompany] = useState(null);
  const [error, setError]     = useState('');
  const [saving, setSaving]   = useState(false);

  useEffect(() => { window.api.company.get().then(setCompany); }, []);
  if (!company) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    const r = await window.api.company.setup(company);
    setSaving(false);
    if (r.success) onDone();
    else setError(r.error);
  }

  return (
    <AuthScreen
      wide
      title="Votre entreprise"
      subtitle="Ces informations apparaîtront sur vos tickets de caisse et vos documents"
    >
      <form className="company-setup" onSubmit={handleSubmit} noValidate>
        {error && <div className="lp-error"><span>⚠</span><span>{error}</span></div>}
        <CompanyFields
          compact
          value={company}
          onChange={setCompany}
          onLogoChange={(logo) => setCompany((c) => ({ ...c, logo }))}
        />
        <button type="submit" className="lp-submit" disabled={saving || !company.name.trim()}>
          {saving
            ? <span className="lp-submit__spinner" />
            : <><span>Continuer</span><span className="lp-submit__arrow">→</span></>}
        </button>
        <p className="lp-hint">Seul le nom est obligatoire. Vous pourrez tout compléter plus tard dans Paramètres.</p>
      </form>
    </AuthScreen>
  );
}
