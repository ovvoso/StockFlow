import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Mail } from 'lucide-react';
import Modal from './Modal';
import PasswordInput from './PasswordInput';

/**
 * Mot de passe oublié (page de connexion) : le Super Admin reçoit un code par
 * e-mail et choisit lui-même un nouveau mot de passe. Admins et Utilisateurs :
 * le Super Admin change leur mot de passe (Utilisateurs).
 */
export default function RecoveryDialog({ initialUsername = '', onClose, onDone }) {
  const [identifier, setIdentifier] = useState(initialUsername);
  const [sentTo, setSentTo] = useState(null);
  const [code, setCode] = useState('');
  const [pwd, setPwd] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  async function sendCode(e) {
    e?.preventDefault();
    if (!identifier.trim()) { setError('Saisissez votre identifiant ou votre adresse e-mail.'); return; }
    setBusy(true); setError(''); setInfo('');
    const r = await window.api.recovery.start(identifier.trim());
    setBusy(false);
    if (!r.success) { setError(r.error); return; }
    setSentTo(r.maskedEmail);
    if (e === undefined) setInfo('Nouveau code envoyé.');
  }

  async function save(e) {
    e.preventDefault();
    if (pwd !== pwd2) { setError('Les deux mots de passe ne correspondent pas.'); return; }
    setBusy(true); setError('');
    const r = await window.api.recovery.finish(code, pwd);
    setBusy(false);
    if (!r.success) { setError(r.error); return; }
    onDone(r.username);
  }

  // Hors de la carte de connexion, qui contraint la largeur des éléments qu'elle contient.
  return createPortal(
    <Modal title="Mot de passe oublié" isOpen onClose={onClose} width={460}>
      {!sentTo ? (
        <form className="recovery" onSubmit={sendCode}>
          <p className="recovery__lead">
            Super Admin : un code vous est envoyé par e-mail pour choisir un nouveau mot de passe.
          </p>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="recovery-id">Identifiant ou adresse e-mail</label>
            <input id="recovery-id" value={identifier} autoFocus
              onChange={(e) => { setIdentifier(e.target.value); setError(''); }} />
          </div>
          {error && <p className="form-hint form-hint--error">{error}</p>}
          <button type="submit" className="btn btn--primary btn--full" disabled={busy}>
            <Mail size={16} aria-hidden="true" /> {busy ? 'Envoi…' : 'Recevoir un code par e-mail'}
          </button>
          <p className="recovery__note">Admin ou Utilisateur : demandez au Super Admin de changer votre mot de passe.</p>
        </form>
      ) : (
        <form className="recovery" onSubmit={save}>
          <p className="recovery__lead">Code envoyé à <strong>{sentTo}</strong>. Il est valable 15 minutes.</p>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label htmlFor="recovery-code">Code reçu</label>
            <input id="recovery-code" className="recovery__code" inputMode="numeric" maxLength={6} autoFocus
              value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setError(''); }} placeholder="000000" />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Nouveau mot de passe</label>
            <PasswordInput value={pwd} onChange={(e) => { setPwd(e.target.value); setError(''); }} placeholder="Minimum 6 caractères" />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Confirmer</label>
            <PasswordInput value={pwd2} onChange={(e) => { setPwd2(e.target.value); setError(''); }} />
          </div>
          {error && <p className="form-hint form-hint--error">{error}</p>}
          {info && <p className="form-hint">{info}</p>}
          <button type="submit" className="btn btn--primary btn--full" disabled={busy || code.length !== 6}>
            Enregistrer le mot de passe
          </button>
          <button type="button" className="lp-forgot" onClick={() => sendCode()} disabled={busy}>
            Pas reçu ? Vérifiez les courriers indésirables, ou renvoyez le code
          </button>
        </form>
      )}
    </Modal>,
    document.body,
  );
}
