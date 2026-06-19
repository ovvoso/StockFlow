import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export default function LoginPage() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!username.trim() || !password.trim()) { setError('Remplissez tous les champs'); return; }
    setLoading(true); setError('');
    const r = await login(username.trim(), password);
    if (!r.success) setError(r.error);
    setLoading(false);
  }

  return (
    <div className="login-page">
      <button className="login-theme-btn" onClick={toggleTheme}>{theme === 'dark' ? '☀' : '☾'}</button>
      <div className="login-card">
        <div className="login-card__header">
          <span className="login-card__logo">◈</span>
          <h1 className="login-card__title">StockFlow</h1>
          <p className="login-card__sub">Gestion de stock intelligente</p>
        </div>
        <form onSubmit={handleSubmit} className="login-card__form">
          {error && <div className="form-error">{error}</div>}
          <div className="form-group">
            <label>Identifiant</label>
            <input value={username} onChange={e => setUsername(e.target.value)} autoFocus placeholder="Votre identifiant" />
          </div>
          <div className="form-group">
            <label>Mot de passe</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" />
          </div>
          <button type="submit" className="btn btn--primary btn--full" disabled={loading}>
            {loading ? 'Connexion…' : 'Se connecter'}
          </button>
        </form>
      </div>
    </div>
  );
}
