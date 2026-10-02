import React, { useState, useEffect } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import AppLogo from '../components/AppLogo';
import RecoveryDialog from '../components/RecoveryDialog';
import { useStation } from '../context/StationContext';

export default function LoginPage() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [storeName, setStoreName] = useState('');
  const [ready, setReady] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [notice, setNotice] = useState('');
  // Caisse reliée : les comptes sont sur le Poste principal, c'est là qu'on débloque.
  const isLinkedRegister = useStation().role === 'register';

  useEffect(() => {
    window.api.company.get().then(c => {
      if (c?.name) setStoreName(c.name);
    }).catch(() => {}).finally(() => setReady(true));
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!username.trim() || !password.trim()) { setError('Remplissez tous les champs'); return; }
    setLoading(true); setError('');
    try {
      const r = await login(username.trim(), password);
      if (!r.success) { setError(r.error || 'Identifiants incorrects'); setLoading(false); }
    } catch (err) {
      // Caisse reliée : erreur de liaison avec le Poste principal (le chargement ne doit
      // jamais tourner sans fin). Version, révocation, licence : écran dédié.
      const msg = String(err?.message);
      setLoading(false);
      if (msg.includes('PRINCIPAL_UNREACHABLE')) {
        setError('Poste principal injoignable. Vérifiez le réseau, puis réessayez.');
        return;
      }
      window.dispatchEvent(new CustomEvent('stockflow:link-error', { detail: msg }));
      setError(`Connexion impossible (${msg.replace(/^.*Error: /, '')}).`);
    }
  }

  return (
    <div className={`lp-root ${ready ? 'lp-root--ready' : ''}`}>

      {/* Fond animé */}
      <div className="lp-bg">
        <div className="lp-blob lp-blob-1" />
        <div className="lp-blob lp-blob-2" />
        <div className="lp-blob lp-blob-3" />
        <div className="lp-rays" />
        <div className="lp-grid" />
        <div className="lp-meteors">
          <div className="lp-meteor lp-meteor-1" />
          <div className="lp-meteor lp-meteor-2" />
          <div className="lp-meteor lp-meteor-3" />
          <div className="lp-meteor lp-meteor-4" />
          <div className="lp-meteor lp-meteor-5" />
          <div className="lp-meteor lp-meteor-6" />
        </div>
      </div>

      {/* Bouton thème */}
      <button className="lp-theme-btn" onClick={toggleTheme} title="Thème">
        {theme === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
      </button>

      {/* Carte centrale */}
      <div className="lp-card">
        {/* Logo */}
        <div className="lp-logo">
          <div className="lp-logo__ring lp-logo__ring-1" />
          <div className="lp-logo__ring lp-logo__ring-2" />
          <AppLogo size={48} className="lp-logo__icon" />
        </div>

        <h1 className="lp-title">StockFlow</h1>
        {storeName && <p className="lp-store">{storeName}</p>}
        <p className="lp-sub">Connectez-vous à votre espace</p>

        <form onSubmit={handleSubmit} className="lp-form" noValidate>
          {error && (
            <div className="lp-error" key={error}>
              <span>⚠</span>
              <span>{error}</span>
            </div>
          )}

          <div className="lp-field">
            <label className="lp-field__label" htmlFor="lp-username">Identifiant</label>
            <div className="lp-field__wrap">
              <input
                id="lp-username"
                type="text"
                className="lp-field__input"
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="Votre identifiant"
                autoFocus
                autoComplete="username"
                disabled={loading}
              />
            </div>
          </div>

          <div className="lp-field">
            <label className="lp-field__label" htmlFor="lp-password">Mot de passe</label>
            <div className="lp-field__wrap">
              <input
                id="lp-password"
                type={showPwd ? 'text' : 'password'}
                className="lp-field__input"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                disabled={loading}
              />
              <button
                type="button"
                className="lp-field__eye"
                onClick={() => setShowPwd(v => !v)}
                tabIndex={-1}
                title={showPwd ? 'Masquer' : 'Afficher'}
              >
                {showPwd ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                    <line x1="1" y1="1" x2="23" y2="23"/>
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                    <circle cx="12" cy="12" r="3"/>
                  </svg>
                )}
              </button>
            </div>
          </div>

          <button type="submit" className="lp-submit" disabled={loading}>
            {loading
              ? <span className="lp-submit__spinner" />
              : <><span>Se connecter</span><span className="lp-submit__arrow">→</span></>
            }
          </button>
          {notice && <p className="lp-notice">{notice}</p>}
          {!isLinkedRegister && (
            <button type="button" className="lp-forgot" onClick={() => setRecovering(true)}>Mot de passe oublié ?</button>
          )}
        </form>
        {recovering && (
          <RecoveryDialog
            initialUsername={username.trim()}
            onClose={() => setRecovering(false)}
            onDone={(name) => { setRecovering(false); setUsername(name); setPassword(''); setError(''); setNotice('Mot de passe enregistré. Connectez-vous avec le nouveau mot de passe.'); }}
          />
        )}

      </div>
    </div>
  );
}
