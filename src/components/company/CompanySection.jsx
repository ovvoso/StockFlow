import React, { useState, useEffect } from 'react';
import CompanyFields from './CompanyFields';
import ReceiptPreview from './ReceiptPreview';
import { setCurrency } from '../../utils/money';

// Paramètres > Profil entreprise (Super Admin et Admins).
export default function CompanySection({ showToast, stores }) {
  const [company, setCompany] = useState(null);
  const [saving, setSaving]   = useState(false);

  useEffect(() => { window.api.company.get().then(setCompany); }, []);

  if (!company) return null;
  const mainStore = stores?.find((s) => s.is_default) || stores?.[0];

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    const r = await window.api.company.save(company);
    setSaving(false);
    if (!r.success) { showToast(r.error, 'error'); return; }
    setCompany(r.company);
    setCurrency(r.company.currency);
    showToast('Profil entreprise enregistré', 'success');
  }

  return (
    <>
      <div className="settings-section" style={{ marginTop: 32 }}>
        <h2 className="settings-section__title">Profil entreprise</h2>
        <p className="settings-desc">
          Identité de l'entreprise, reprise sur les tickets de caisse et les documents PDF.
          L'adresse et le téléphone de chaque boutique se règlent dans la section Boutiques.
        </p>
      </div>

      <div className="settings-grid">
        <div className="card">
          <form onSubmit={handleSave} className="modal-form">
            <CompanyFields
              value={company}
              onChange={setCompany}
              onLogoChange={(logo) => setCompany((c) => ({ ...c, logo, receiptShowLogo: logo ? c.receiptShowLogo : false }))}
            />
            <button type="submit" className="btn btn--primary" disabled={saving} style={{ marginTop: 8 }}>
              {saving ? 'Enregistrement…' : 'Enregistrer le profil'}
            </button>
          </form>
        </div>

        <div className="card">
          <h3 className="card__title">Aperçu du ticket</h3>
          <ReceiptPreview company={company} store={mainStore} />
        </div>
      </div>
    </>
  );
}
