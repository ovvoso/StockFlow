import React, { useEffect, useState } from 'react';
import { MailCheck, MailWarning } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

/**
 * Paramètres › Sécurité (Super Admin) : adresse où recevoir le code en cas de
 * mot de passe oublié, et sa vérification par un code envoyé.
 */
export default function RecoveryEmailCard({ showToast }) {
  const { user } = useAuth();
  const [saved, setSaved] = useState(null);
  const [email, setEmail] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const r = await window.api.auth.getEmail(user.id);
    setSaved(r);
    setEmail(r?.email || '');
  }
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(e) {
    e.preventDefault();
    setError('');
    const r = await window.api.auth.setEmail(user.id, email);
    if (!r.success) { setError(r.error); return; }
    showToast('Adresse enregistrée', 'success');
    setVerifying(false);
    load();
  }

  async function sendCode() {
    setBusy(true); setError('');
    const r = await window.api.auth.verifyEmailStart(user.id);
    setBusy(false);
    if (!r.success) { setError(r.error); return; }
    setVerifying(true);
    showToast(`Code envoyé à ${r.maskedEmail}`, 'success');
  }

  async function confirm(e) {
    e.preventDefault();
    const r = await window.api.auth.verifyEmailFinish(user.id, code);
    if (!r.success) { setError(r.error); return; }
    showToast('Adresse vérifiée', 'success');
    setVerifying(false); setCode('');
    load();
  }

  if (!saved) return null;
  const changed = email.trim().toLowerCase() !== (saved.email || '');

  return (
    <div className="card settings-section" id="settings-recovery-email">
      <h3 className="card__title">E-mail de récupération</h3>
      <p className="settings-desc" style={{ marginTop: 0 }}>
        Mot de passe oublié : un code de réinitialisation est envoyé à cette adresse.
      </p>
      <form className="recovery-email" onSubmit={save}>
        <input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setError(''); }} placeholder="boutique@gmail.com" />
        <button type="submit" className="btn btn--primary" disabled={!changed}>Enregistrer</button>
      </form>
      {saved.email && !changed && (
        saved.verified ? (
          <p className="recovery-email__state recovery-email__state--ok"><MailCheck size={16} aria-hidden="true" /> Adresse vérifiée</p>
        ) : (
          <div className="recovery-email__state recovery-email__state--warn">
            <MailWarning size={16} aria-hidden="true" /> Adresse non vérifiée
            {!verifying && <button type="button" className="btn btn--ghost btn--sm" onClick={sendCode} disabled={busy}>{busy ? 'Envoi…' : 'Vérifier'}</button>}
          </div>
        )
      )}
      {verifying && (
        <form className="recovery-email" onSubmit={confirm}>
          <input className="recovery__code" inputMode="numeric" maxLength={6} value={code} autoFocus placeholder="000000"
            onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setError(''); }} />
          <button type="submit" className="btn btn--primary" disabled={code.length !== 6}>Confirmer</button>
        </form>
      )}
      {error && <p className="form-hint form-hint--error">{error}</p>}
    </div>
  );
}
