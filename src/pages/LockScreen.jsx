import React, { useState, useEffect } from 'react';
import AppLogo from '../components/AppLogo';

export default function LockScreen({ currentUser, onUnlock }) {
  const [step, setStep]         = useState('notice');  // 'notice' | 'password'
  const [password, setPassword] = useState('');
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [showPwd, setShowPwd]   = useState(false);

  useEffect(() => {
    if (step === 'password') {
      setTimeout(() => document.getElementById('lock-pwd')?.focus(), 100);
    }
  }, [step]);

  async function handleUnlock(e) {
    e.preventDefault();
    if (!password.trim()) return;
    setLoading(true);
    setError('');
    const r = await window.api.auth.verifyPassword(currentUser.username, password);
    if (r.success) {
      setPassword('');
      onUnlock();
    } else {
      setError('Mot de passe incorrect');
      setPassword('');
    }
    setLoading(false);
  }

  return (
    <div className="lock-overlay">

      {/* ── Étape 1 : Notice ── */}
      {step === 'notice' && (
        <div className="lock-card" role="alertdialog" aria-modal="true">
          <div className="lock-icon-circle">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none"
                 stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
            </svg>
          </div>
          <h2 className="lock-title">Session verrouillée</h2>
          <p className="lock-message">
            Votre session a été verrouillée après 20 minutes d'inactivité.
            Reconnectez-vous pour continuer.
          </p>
          <button className="lock-btn-primary" onClick={() => setStep('password')} autoFocus>
            OK
          </button>
        </div>
      )}

      {/* ── Étape 2 : Mot de passe ── */}
      {step === 'password' && (
        <div className="lock-card">
          <AppLogo size={52} className="lock-logo" />
          <div className="lock-icon-circle lock-icon-circle--sm">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none"
                 stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
            </svg>
          </div>
          <h2 className="lock-title">Déverrouiller</h2>
          <p className="lock-message">
            Connecté en tant que <strong>{currentUser?.username}</strong>
          </p>

          {error && (
            <div className="lock-error">
              <span>⚠</span><span>{error}</span>
            </div>
          )}

          <form onSubmit={handleUnlock} className="lock-form">
            <div className="lock-field">
              <input
                id="lock-pwd"
                type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Votre mot de passe"
                className="lock-input"
                disabled={loading}
              />
              <button
                type="button"
                className="lock-eye"
                onClick={() => setShowPwd(v => !v)}
                tabIndex={-1}
              >
                {showPwd ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                    <line x1="1" y1="1" x2="23" y2="23"/>
                  </svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                    <circle cx="12" cy="12" r="3"/>
                  </svg>
                )}
              </button>
            </div>
            <button type="submit" className="lock-btn-primary" disabled={loading}>
              {loading ? <span className="lock-spinner" /> : 'Déverrouiller'}
            </button>
          </form>

          <p className="lock-hint">Session verrouillée automatiquement après inactivité.</p>
        </div>
      )}

    </div>
  );
}
