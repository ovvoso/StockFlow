import React, { useState } from 'react';
import { CURRENCIES } from '../../../shared/currency';

/**
 * Champs du Profil entreprise, partagés entre l'installation et les Paramètres.
 * `value` suit la forme renvoyée par window.api.company.get().
 */
export default function CompanyFields({ value, onChange, onLogoChange, compact = false }) {
  const [logoError, setLogoError] = useState('');
  const set = (field) => (e) => onChange({ ...value, [field]: e.target.value });

  async function pickLogo() {
    setLogoError('');
    const r = await window.api.company.pickLogo();
    if (r.success) onLogoChange(r.company.logo);
    else if (!r.canceled) setLogoError(r.error);
  }

  async function removeLogo() {
    const r = await window.api.company.removeLogo();
    if (r.success) onLogoChange('');
  }

  return (
    <div className={`company-fields ${compact ? 'company-fields--compact' : ''}`}>
      <div className="form-group company-fields__full">
        <label>Nom de l'entreprise <span className="req">*</span></label>
        <input value={value.name} onChange={set('name')} placeholder="Ex : Quincaillerie Centrale" autoFocus={compact} />
      </div>

      <div className="form-group">
        <label>Téléphone</label>
        <input value={value.phone} onChange={set('phone')} placeholder="Ex : 77 123 45 67" />
      </div>
      <div className="form-group">
        <label>E-mail</label>
        <input value={value.email} onChange={set('email')} placeholder="Ex : contact@entreprise.com" />
      </div>
      <div className="form-group company-fields__full">
        <label>Adresse</label>
        <input value={value.address} onChange={set('address')} placeholder="Ex : Avenue Cheikh Anta Diop, Dakar" />
      </div>

      <div className="form-group">
        <label>N° d'identification fiscale</label>
        <input value={value.taxId} onChange={set('taxId')} placeholder="NINEA, NIF…" />
      </div>
      <div className="form-group">
        <label>RCCM</label>
        <input value={value.rccm} onChange={set('rccm')} placeholder="Ex : SN-DKR-2024-B-12345" />
      </div>

      <div className="form-group company-fields__full">
        <label>Devise</label>
        <select
          value={value.currency}
          onChange={set('currency')}
          disabled={value.currencyLocked}
        >
          {Object.entries(CURRENCIES).map(([code, c]) => (
            <option key={code} value={code}>{c.symbol} — {c.label}</option>
          ))}
        </select>
        <small className="form-hint">
          {value.currencyLocked
            ? 'La devise ne peut plus être changée : des ventes sont déjà enregistrées.'
            : 'Elle ne pourra plus être changée après la première vente.'}
        </small>
      </div>

      <div className="form-group company-fields__full">
        <label>Logo</label>
        <div className="company-logo">
          {value.logo
            ? <img src={value.logo} alt="Logo de l'entreprise" className="company-logo__img" />
            : <div className="company-logo__empty">Aucun logo</div>}
          <div className="company-logo__actions">
            <button type="button" className="btn btn--ghost" onClick={pickLogo}>
              {value.logo ? 'Changer' : 'Choisir une image'}
            </button>
            {value.logo && (
              <button type="button" className="btn btn--ghost" onClick={removeLogo}>Retirer</button>
            )}
          </div>
        </div>
        {logoError && <small className="form-hint form-hint--error">{logoError}</small>}
      </div>

      {!compact && (
        <>
          <label className="company-fields__check company-fields__full">
            <input
              type="checkbox"
              checked={value.receiptShowLogo}
              onChange={(e) => onChange({ ...value, receiptShowLogo: e.target.checked })}
              disabled={!value.logo}
            />
            <span>Imprimer le logo sur les tickets de caisse <small>(certaines imprimantes thermiques le rendent mal)</small></span>
          </label>
          <div className="form-group company-fields__full">
            <label>Message de remerciement (tickets)</label>
            <input value={value.receiptThanks} onChange={set('receiptThanks')} placeholder="Ex : Merci de votre visite !" />
          </div>
        </>
      )}
    </div>
  );
}
