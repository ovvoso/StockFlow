import React, { useState } from 'react';
import AppLogo from '../components/AppLogo';
import PasswordInput from '../components/PasswordInput';

export default function SetupPage({ onComplete }) {
  const [step, setStep] = useState(1);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleCreate(e) {
    e.preventDefault();
    if (!username.trim() || !password.trim() || !email.trim()) { setError('Tous les champs sont requis'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Adresse e-mail invalide'); return; }
    if (password.length < 6) { setError('Mot de passe min. 6 caractères'); return; }
    if (password !== confirm) { setError('Les mots de passe ne correspondent pas'); return; }
    setLoading(true);
    const r = await window.api.setup.createSuperAdmin(username.trim(), password, email.trim());
    if (r.success) {
      onComplete();
    } else {
      setError(r.error);
    }
    setLoading(false);
  }

  return (
    <div className="setup-page">
      <div className="setup-card">
        <div className="setup-card__header">
          <AppLogo size={64} className="setup-card__logo" />
          <h1>StockFlow</h1>
          <p className="setup-card__sub">Configuration initiale</p>
        </div>

        {step === 1 && (
          <div className="setup-step">
            <h2>Bienvenue dans StockFlow</h2>
            <p>C'est la première installation de l'application. Vous allez créer le compte <strong>Super Administrateur</strong> qui servira à configurer le système.</p>
            <div className="setup-roles">
              <div className="setup-role setup-role--super">
                <span className="setup-role__dot" />
                <div><strong>Super Admin</strong><br /><small>Configuration système, création des admins</small></div>
              </div>
              <div className="setup-role setup-role--admin">
                <span className="setup-role__dot" />
                <div><strong>Admin</strong><br /><small>Gestion complète, annulation de ventes</small></div>
              </div>
              <div className="setup-role setup-role--user">
                <span className="setup-role__dot" />
                <div><strong>Utilisateur</strong><br /><small>Opérations courantes uniquement</small></div>
              </div>
            </div>
            <button className="btn btn--primary btn--full" onClick={() => setStep(2)}>
              Commencer la configuration
            </button>
          </div>
        )}

        {step === 2 && (
          <form onSubmit={handleCreate} className="setup-step">
            <h2>Créer le compte Super Admin</h2>
            <p>Ce compte vous permet de configurer l'application et de créer les comptes administrateurs.</p>

            {error && <div className="form-error">{error}</div>}

            <div className="form-group">
              <label>Identifiant</label>
              <input value={username} onChange={e => setUsername(e.target.value)} placeholder="Ex: superadmin" autoFocus />
            </div>
            <div className="form-group">
              <label>Adresse e-mail</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Ex: boutique@gmail.com" />
              <small className="form-hint">En cas d'oubli du mot de passe, un code de réinitialisation y est envoyé.</small>
            </div>
            <div className="form-group">
              <label>Mot de passe</label>
              <PasswordInput value={password} onChange={e => setPassword(e.target.value)} placeholder="Minimum 6 caractères" />
            </div>
            <div className="form-group">
              <label>Confirmer le mot de passe</label>
              <PasswordInput value={confirm} onChange={e => setConfirm(e.target.value)} placeholder="Retapez le mot de passe" />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn btn--ghost" onClick={() => setStep(1)}>Retour</button>
              <button type="submit" className="btn btn--primary" style={{ flex: 1 }} disabled={loading}>
                {loading ? 'Création…' : 'Créer le Super Admin'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
