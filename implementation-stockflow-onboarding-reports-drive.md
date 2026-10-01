# StockFlow — Implémentation : Onboarding, Login, Rapports de Ventes, Sauvegarde Drive

> Pour Claude Code (terminal).
> Lis entièrement avant de commencer. Architecture Electron + React + Node.js + SQLite.
> Ne casse RIEN de l'existant. Construire sur ce qui existe déjà.
> StockFlow = gestion de stock (pas facturation). Adapter la terminologie en conséquence.

---

## COULEURS & IDENTITE VISUELLE STOCKFLOW

StockFlow utilise une identité **teal/cyan** — différente du violet FacturePro.

```css
/* Variables CSS — à ajouter dans index.css */

```

**Palette blobs animés (pages onboarding) :**
- Blob 1 : `#14b8a6` → `#06b6d4` (teal → cyan)
- Blob 2 : `#0ea5e9` → `#6366f1` (sky → indigo pour contraste)
- Blob 3 : `#2dd4bf` → `#14b8a6` (teal clair)

---

## ARCHITECTURE GLOBALE DU FLUX

```
Installation
     ↓
SplashScreen (1.5s)
     ↓
LicenseActivationPage  ← si aucune licence active
     ↓
CGUPage                ← si CGU jamais acceptées
     ↓
SetupPage              ← si aucun profil entreprise configuré
     ↓
CreateAdminPage        ← si aucun utilisateur créé
     ↓
LoginPage              ← toujours (multi-comptes possible)
     ↓
Dashboard (app principale)
```

Contrôle dans `frontend/src/App.js` :

```jsx
// États à gérer dans App.js
const [appState, setAppState] = useState('loading');
// Valeurs : loading | license | cgu | setup | create_admin | login | app

useEffect(() => {
  initApp();
}, []);

const initApp = async () => {
  // 1. Vérifier licence
  const licenseRes = await window.api.getLicenseStatus();
  if (!licenseRes.valid) {
    setAppState('license');
    return;
  }

  // 2. Vérifier CGU
  const cguRes = await window.api.getCGUStatus();
  if (!cguRes.accepted) {
    setAppState('cgu');
    return;
  }

  // 3. Vérifier profil entreprise
  const profileRes = await window.api.getProfile();
  if (!profileRes.data || !profileRes.data.company_name) {
    setAppState('setup');
    return;
  }

  // 4. Vérifier si au moins un utilisateur existe
  const usersRes = await window.api.getUsers();
  if (!usersRes.users || usersRes.users.length === 0) {
    setAppState('create_admin');
    return;
  }

  // 5. Tout OK → login
  setAppState('login');
};

// Render principal
const renderScreen = () => {
  switch (appState) {
    case 'loading':       return <SplashScreen />;
    case 'license':       return <LicenseActivationPage onActivated={initApp} />;
    case 'cgu':           return <CGUPage onAccepted={initApp} />;
    case 'setup':         return <SetupPage onDone={initApp} />;
    case 'create_admin':  return <CreateAdminPage onDone={initApp} />;
    case 'login':         return <LoginPage onLogin={() => setAppState('app')} />;
    case 'app':           return <MainApp />;
    default:              return <SplashScreen />;
  }
};
```

---

# PARTIE 1 — SPLASH SCREEN

## Fichier : `frontend/src/pages/SplashScreen.js`

```jsx
import React, { useEffect } from 'react';
import './SplashScreen.css';

export default function SplashScreen() {
  return (
    <div className="splash-screen">
      <div className="splash-bg-shapes">
        <div className="splash-blob splash-blob-1"></div>
        <div className="splash-blob splash-blob-2"></div>
        <div className="splash-blob splash-blob-3"></div>
      </div>
      <div className="splash-content">
        <div className="splash-logo">
          <div className="splash-logo-icon">S</div>
        </div>
        <h1 className="splash-title">StockFlow</h1>
        <p className="splash-subtitle">Gestion de stock professionnelle</p>
        <div className="splash-loader">
          <div className="splash-loader-bar"></div>
        </div>
      </div>
    </div>
  );
}
```

## Fichier : `frontend/src/pages/SplashScreen.css`

```css
.splash-screen {
  position: relative;
  width: 100vw;
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-primary);
  overflow: hidden;
}

.splash-bg-shapes {
  position: absolute;
  inset: 0;
  overflow: hidden;
  z-index: 0;
}

.splash-blob {
  position: absolute;
  border-radius: 50%;
  filter: blur(80px);
  opacity: 0.3;
  will-change: transform;
}

.splash-blob-1 {
  width: 500px; height: 500px;
  background: linear-gradient(135deg, #14b8a6, #06b6d4);
  top: -15%; left: -10%;
  animation: sfloat1 20s ease-in-out infinite;
}

.splash-blob-2 {
  width: 400px; height: 400px;
  background: linear-gradient(135deg, #0ea5e9, #6366f1);
  bottom: -15%; right: -8%;
  animation: sfloat2 25s ease-in-out infinite;
}

.splash-blob-3 {
  width: 300px; height: 300px;
  background: linear-gradient(135deg, #2dd4bf, #14b8a6);
  top: 50%; right: 20%;
  opacity: 0.2;
  animation: sfloat3 30s ease-in-out infinite;
}

[data-theme="dark"] .splash-blob { opacity: 0.15; }

@keyframes sfloat1 {
  0%, 100% { transform: translate(0, 0) scale(1); }
  33%       { transform: translate(50px, 70px) scale(1.1); }
  66%       { transform: translate(-30px, 30px) scale(0.95); }
}
@keyframes sfloat2 {
  0%, 100% { transform: translate(0, 0) scale(1); }
  50%       { transform: translate(-60px, -50px) scale(1.12); }
}
@keyframes sfloat3 {
  0%, 100% { transform: translate(0, 0) scale(1); }
  50%       { transform: translate(40px, -60px) scale(1.06); }
}

.splash-content {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  animation: splashEntrance 0.8s cubic-bezier(0.16, 1, 0.3, 1) both;
}

@keyframes splashEntrance {
  from { opacity: 0; transform: translateY(30px) scale(0.96); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}

.splash-logo-icon {
  width: 80px;
  height: 80px;
  border-radius: 22px;
  background: linear-gradient(135deg, #14b8a6, #0ea5e9);
  color: white;
  font-size: 38px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 8px 32px rgba(20, 184, 166, 0.35);
  animation: logoBreath 3s ease-in-out infinite;
  animation-delay: 0.8s;
}

@keyframes logoBreath {
  0%, 100% { transform: scale(1); box-shadow: 0 8px 32px rgba(20, 184, 166, 0.35); }
  50%       { transform: scale(1.05); box-shadow: 0 12px 40px rgba(20, 184, 166, 0.5); }
}

.splash-title {
  font-size: 32px;
  font-weight: 800;
  color: var(--text-primary);
  letter-spacing: -0.5px;
  margin: 0;
}

.splash-subtitle {
  font-size: 15px;
  color: var(--text-tertiary);
  margin: 0;
}

.splash-loader {
  width: 160px;
  height: 3px;
  background: var(--border-color);
  border-radius: 99px;
  overflow: hidden;
  margin-top: 20px;
}

.splash-loader-bar {
  height: 100%;
  width: 40%;
  background: linear-gradient(90deg, #14b8a6, #0ea5e9);
  border-radius: 99px;
  animation: loaderSlide 1.4s ease-in-out infinite;
}

@keyframes loaderSlide {
  0%   { transform: translateX(-100%); }
  100% { transform: translateX(400%); }
}

@media (prefers-reduced-motion: reduce) {
  .splash-blob, .splash-loader-bar, .splash-logo-icon { animation: none; }
}
```

---

# PARTIE 2 — PAGE ACTIVATION LICENCE

## Fichier : `frontend/src/pages/LicenseActivationPage.js`

Design : même layout animé que SplashScreen (blobs en fond), carte centrale.

```jsx
import React, { useState } from 'react';
import './AuthLayout.css'; // Layout partagé (blobs + carte)
import './LicenseActivationPage.css';

export default function LicenseActivationPage({ onActivated }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleImport = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await window.api.importLicense();
      if (res.success) {
        setSuccess(true);
        setTimeout(onActivated, 1200);
      } else {
        setError(res.message || 'Licence invalide ou déjà utilisée.');
      }
    } catch {
      setError('Erreur lors de l\'importation.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-bg-shapes">
        <div className="auth-blob auth-blob-1"></div>
        <div className="auth-blob auth-blob-2"></div>
        <div className="auth-blob auth-blob-3"></div>
      </div>
      <div className="auth-card license-card">
        <div className="auth-logo">
          <div className="auth-logo-icon">S</div>
        </div>
        <h1 className="auth-title">Activer StockFlow</h1>
        <p className="auth-subtitle">
          Importez votre fichier de licence pour démarrer.
        </p>

        {error && <div className="auth-error">{error}</div>}
        {success && <div className="auth-success">Licence activee avec succes !</div>}

        <button
          className="btn btn-primary btn-full"
          onClick={handleImport}
          disabled={loading || success}
        >
          {loading ? 'Vérification...' : 'Importer ma licence (.json)'}
        </button>

        <div className="license-info-box">
          <p>Vous n'avez pas encore de licence ?</p>
          <p>Contactez-nous : <strong>support@votredomaine.com</strong></p>
        </div>

        <div className="license-trial-note">
          Une licence d'essai vous permet d'évaluer StockFlow gratuitement pendant 7 jours.
          Vos données sont conservées lors du passage à une licence complète.
        </div>
      </div>
    </div>
  );
}
```

---

# PARTIE 3 — PAGE CGU

## Fichier : `frontend/src/pages/CGUPage.js`

```jsx
import React, { useState } from 'react';
import './AuthLayout.css';

const CGU_TEXT = `CONDITIONS GÉNÉRALES D'UTILISATION — STOCKFLOW

1. OBJET
StockFlow est un logiciel de gestion de stock à usage professionnel...
[Insérer le texte complet des CGU]

2. LICENCE D'UTILISATION
La licence est mono-poste. Toute redistribution est interdite.

3. DONNÉES
Vos données restent sur votre machine. StockFlow ne collecte aucune donnée.

4. LIMITATION DE RESPONSABILITÉ
L'éditeur n'est pas responsable des erreurs de saisie.

5. LOI APPLICABLE
Le présent contrat est soumis au droit applicable dans votre pays.`;

export default function CGUPage({ onAccepted }) {
  const [checked, setChecked] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleAccept = async () => {
    if (!checked) return;
    setLoading(true);
    await window.api.acceptCGU();
    onAccepted();
  };

  return (
    <div className="auth-page">
      <div className="auth-bg-shapes">
        <div className="auth-blob auth-blob-1"></div>
        <div className="auth-blob auth-blob-2"></div>
        <div className="auth-blob auth-blob-3"></div>
      </div>
      <div className="auth-card cgu-card">
        <div className="auth-logo">
          <div className="auth-logo-icon">S</div>
        </div>
        <h1 className="auth-title">Conditions d'utilisation</h1>
        <p className="auth-subtitle">Veuillez lire et accepter avant de continuer.</p>

        <div className="cgu-scroll-box">
          <pre className="cgu-text">{CGU_TEXT}</pre>
        </div>

        <label className="cgu-checkbox-label">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
          />
          <span>J'ai lu et j'accepte les conditions d'utilisation de StockFlow</span>
        </label>

        <button
          className="btn btn-primary btn-full"
          onClick={handleAccept}
          disabled={!checked || loading}
        >
          {loading ? 'Chargement...' : 'Accepter et continuer'}
        </button>
      </div>
    </div>
  );
}
```

---

# PARTIE 4 — PAGE SETUP (PROFIL ENTREPRISE)

## Fichier : `frontend/src/pages/SetupPage.js`

Étapes : 3 étapes avec progression visuelle.

```
Étape 1/3 : Informations entreprise
  - Nom de l'entreprise *
  - Secteur d'activité (Commerce, Restaurant, Pharmacie, Autre)
  - Téléphone
  - Email
  - Adresse

Étape 2/3 : Préférences
  - Devise (FCFA, EUR, USD, XOF, MAD...)
  - Pays
  - Logo (optionnel — import image)

Étape 3/3 : Récapitulatif
  - Afficher les infos saisies
  - Bouton "Terminer la configuration"
```

```jsx
import React, { useState } from 'react';
import './AuthLayout.css';
import './SetupPage.css';

const STEPS = ['Votre entreprise', 'Préférences', 'Confirmation'];

const CURRENCIES = [
  { code: 'FCFA', label: 'FCFA — Franc CFA' },
  { code: 'EUR',  label: 'EUR — Euro' },
  { code: 'USD',  label: 'USD — Dollar américain' },
  { code: 'MAD',  label: 'MAD — Dirham marocain' },
  { code: 'XOF',  label: 'XOF — Franc CFA UEMOA' },
];

const SECTORS = ['Commerce', 'Restauration', 'Pharmacie', 'Informatique', 'BTP', 'Autre'];

export default function SetupPage({ onDone }) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    company_name: '',
    sector: 'Commerce',
    phone: '',
    email: '',
    address: '',
    currency: 'FCFA',
    country: '',
    logo: null,
  });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const set = (key, val) => setForm(f => ({ ...f, [key]: val }));

  const validateStep0 = () => {
    const e = {};
    if (!form.company_name.trim()) e.company_name = 'Le nom est requis';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleNext = () => {
    if (step === 0 && !validateStep0()) return;
    setStep(s => s + 1);
  };

  const handleFinish = async () => {
    setLoading(true);
    await window.api.saveProfile(form);
    onDone();
  };

  return (
    <div className="auth-page">
      <div className="auth-bg-shapes">
        <div className="auth-blob auth-blob-1"></div>
        <div className="auth-blob auth-blob-2"></div>
      </div>
      <div className="auth-card setup-card">
        <div className="auth-logo">
          <div className="auth-logo-icon">S</div>
        </div>

        {/* Stepper */}
        <div className="setup-stepper">
          {STEPS.map((label, i) => (
            <div key={i} className={`setup-step ${i <= step ? 'active' : ''} ${i < step ? 'done' : ''}`}>
              <div className="setup-step-dot">{i < step ? '✓' : i + 1}</div>
              <span className="setup-step-label">{label}</span>
              {i < STEPS.length - 1 && <div className="setup-step-line"></div>}
            </div>
          ))}
        </div>

        {/* Étape 0 */}
        {step === 0 && (
          <div className="setup-fields">
            <h2 className="setup-step-title">Informations de votre entreprise</h2>
            <div className="form-group">
              <label>Nom de l'entreprise *</label>
              <input
                type="text"
                value={form.company_name}
                onChange={e => set('company_name', e.target.value)}
                placeholder="Ex: Diallo & Fils SARL"
                className={errors.company_name ? 'input-error' : ''}
              />
              {errors.company_name && <span className="field-error">{errors.company_name}</span>}
            </div>
            <div className="form-group">
              <label>Secteur d'activité</label>
              <select value={form.sector} onChange={e => set('sector', e.target.value)}>
                {SECTORS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Téléphone</label>
                <input type="text" value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="+221 XX XXX XX XX" />
              </div>
              <div className="form-group">
                <label>Email</label>
                <input type="email" value={form.email} onChange={e => set('email', e.target.value)} placeholder="contact@entreprise.com" />
              </div>
            </div>
            <div className="form-group">
              <label>Adresse</label>
              <input type="text" value={form.address} onChange={e => set('address', e.target.value)} placeholder="Rue, Ville" />
            </div>
          </div>
        )}

        {/* Étape 1 */}
        {step === 1 && (
          <div className="setup-fields">
            <h2 className="setup-step-title">Préférences</h2>
            <div className="form-group">
              <label>Devise</label>
              <select value={form.currency} onChange={e => set('currency', e.target.value)}>
                {CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.label}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Pays</label>
              <input type="text" value={form.country} onChange={e => set('country', e.target.value)} placeholder="Sénégal, France, Maroc..." />
            </div>
            <div className="form-group">
              <label>Logo de l'entreprise (optionnel)</label>
              <div className="logo-upload-zone" onClick={() => document.getElementById('logo-input').click()}>
                {form.logo
                  ? <img src={form.logo} alt="Logo" style={{ height: 60 }} />
                  : <span>Cliquer pour importer un logo (PNG, JPG)</span>
                }
              </div>
              <input
                id="logo-input"
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = (ev) => set('logo', ev.target.result);
                  reader.readAsDataURL(file);
                }}
              />
            </div>
          </div>
        )}

        {/* Étape 2 — Récapitulatif */}
        {step === 2 && (
          <div className="setup-fields">
            <h2 className="setup-step-title">Tout est prêt !</h2>
            <div className="setup-recap">
              {form.logo && <img src={form.logo} alt="Logo" className="recap-logo" />}
              <div className="recap-line"><span>Entreprise</span><strong>{form.company_name}</strong></div>
              <div className="recap-line"><span>Secteur</span><strong>{form.sector}</strong></div>
              <div className="recap-line"><span>Téléphone</span><strong>{form.phone || '—'}</strong></div>
              <div className="recap-line"><span>Email</span><strong>{form.email || '—'}</strong></div>
              <div className="recap-line"><span>Devise</span><strong>{form.currency}</strong></div>
              <div className="recap-line"><span>Pays</span><strong>{form.country || '—'}</strong></div>
            </div>
          </div>
        )}

        {/* Navigation */}
        <div className="setup-nav">
          {step > 0 && (
            <button className="btn btn-secondary" onClick={() => setStep(s => s - 1)}>
              Retour
            </button>
          )}
          {step < 2 && (
            <button className="btn btn-primary" onClick={handleNext}>
              Continuer
            </button>
          )}
          {step === 2 && (
            <button className="btn btn-primary" onClick={handleFinish} disabled={loading}>
              {loading ? 'Enregistrement...' : 'Lancer StockFlow'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
```

---

# PARTIE 5 — CRÉATION DU PREMIER COMPTE ADMIN

## Fichier : `frontend/src/pages/CreateAdminPage.js`

Cette page apparaît uniquement si aucun utilisateur n'existe encore dans la BDD.

```jsx
import React, { useState } from 'react';
import './AuthLayout.css';

export default function CreateAdminPage({ onDone }) {
  const [form, setForm] = useState({ name: '', username: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const validate = () => {
    const e = {};
    if (!form.name.trim())     e.name     = 'Le prénom est requis';
    if (!form.username.trim()) e.username  = 'Le nom d\'utilisateur est requis';
    if (form.password.length < 6) e.password = 'Minimum 6 caractères';
    if (form.password !== form.confirm) e.confirm = 'Les mots de passe ne correspondent pas';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleCreate = async () => {
    if (!validate()) return;
    setLoading(true);
    const res = await window.api.createUser({
      name: form.name,
      username: form.username,
      password: form.password,
      role: 'admin',
    });
    if (res.success) {
      onDone();
    } else {
      setErrors({ username: res.message || 'Nom d\'utilisateur déjà utilisé' });
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-bg-shapes">
        <div className="auth-blob auth-blob-1"></div>
        <div className="auth-blob auth-blob-2"></div>
        <div className="auth-blob auth-blob-3"></div>
      </div>
      <div className="auth-card">
        <div className="auth-logo">
          <div className="auth-logo-icon">S</div>
        </div>
        <h1 className="auth-title">Créer votre compte</h1>
        <p className="auth-subtitle">
          Créez le compte administrateur principal. Vous pourrez ajouter d'autres utilisateurs ensuite.
        </p>

        <div className="form-group">
          <label>Prénom / Nom</label>
          <input
            type="text"
            value={form.name}
            onChange={e => set('name', e.target.value)}
            placeholder="Ex: Mamadou Diallo"
            className={errors.name ? 'input-error' : ''}
          />
          {errors.name && <span className="field-error">{errors.name}</span>}
        </div>

        <div className="form-group">
          <label>Nom d'utilisateur</label>
          <input
            type="text"
            value={form.username}
            onChange={e => set('username', e.target.value)}
            placeholder="Ex: admin ou mamadou"
            className={errors.username ? 'input-error' : ''}
          />
          {errors.username && <span className="field-error">{errors.username}</span>}
        </div>

        <div className="form-group">
          <label>Mot de passe</label>
          <input
            type="password"
            value={form.password}
            onChange={e => set('password', e.target.value)}
            placeholder="Minimum 6 caractères"
            className={errors.password ? 'input-error' : ''}
          />
          {errors.password && <span className="field-error">{errors.password}</span>}
        </div>

        <div className="form-group">
          <label>Confirmer le mot de passe</label>
          <input
            type="password"
            value={form.confirm}
            onChange={e => set('confirm', e.target.value)}
            placeholder="Répéter le mot de passe"
            className={errors.confirm ? 'input-error' : ''}
          />
          {errors.confirm && <span className="field-error">{errors.confirm}</span>}
        </div>

        <button className="btn btn-primary btn-full" onClick={handleCreate} disabled={loading}>
          {loading ? 'Création en cours...' : 'Créer mon compte administrateur'}
        </button>

        <div className="create-admin-note">
          Ce compte aura accès à toutes les fonctionnalités. Vous pourrez créer des comptes
          caissiers/employés depuis les Paramètres.
        </div>
      </div>
    </div>
  );
}
```

---

# PARTIE 6 — PAGE DE CONNEXION (LOGIN)

## Fichier : `frontend/src/pages/LoginPage.js`

```jsx
import React, { useState, useEffect } from 'react';
import './AuthLayout.css';
import './LoginPage.css';

export default function LoginPage({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    window.api.getProfile().then(r => { if (r.data) setProfile(r.data); });
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError('Identifiants requis');
      return;
    }
    setLoading(true);
    setError('');
    const res = await window.api.login({ username, password });
    if (res.success) {
      onLogin(res.user);
    } else {
      setError(res.message || 'Identifiants incorrects');
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-bg-shapes">
        <div className="auth-blob auth-blob-1"></div>
        <div className="auth-blob auth-blob-2"></div>
        <div className="auth-blob auth-blob-3"></div>
      </div>
      <div className="auth-card login-card">
        <div className="auth-logo">
          <div className="auth-logo-icon login-logo-icon">S</div>
        </div>

        {profile?.company_name && (
          <div className="login-company-name">{profile.company_name}</div>
        )}

        <h1 className="auth-title">Connexion</h1>
        <p className="auth-subtitle">Entrez vos identifiants pour accéder à StockFlow.</p>

        {error && <div className="auth-error">{error}</div>}

        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <label>Nom d'utilisateur</label>
            <input
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="Votre identifiant"
              autoComplete="username"
              autoFocus
            />
          </div>
          <div className="form-group">
            <label>Mot de passe</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Votre mot de passe"
              autoComplete="current-password"
            />
          </div>
          <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
            {loading ? 'Connexion...' : 'Se connecter'}
          </button>
        </form>

        <div className="login-version">StockFlow v1.0.0</div>
      </div>
    </div>
  );
}
```

## Fichier : `frontend/src/pages/AuthLayout.css`

CSS partagé par toutes les pages onboarding (blobs + carte) :

```css
/* ============================================================
   AUTH LAYOUT — Partagé par toutes les pages onboarding
   ============================================================ */

.auth-page {
  position: relative;
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-primary);
  overflow: hidden;
}

/* ── Blobs animés ── */
.auth-bg-shapes {
  position: absolute;
  inset: 0;
  overflow: hidden;
  z-index: 0;
}

.auth-blob {
  position: absolute;
  border-radius: 50%;
  filter: blur(70px);
  opacity: 0.3;
  will-change: transform;
}

.auth-blob-1 {
  width: 450px; height: 450px;
  background: linear-gradient(135deg, #14b8a6, #06b6d4);
  top: -12%; left: -8%;
  animation: ablob1 20s ease-in-out infinite;
}

.auth-blob-2 {
  width: 380px; height: 380px;
  background: linear-gradient(135deg, #0ea5e9, #6366f1);
  bottom: -14%; right: -6%;
  animation: ablob2 24s ease-in-out infinite;
}

.auth-blob-3 {
  width: 260px; height: 260px;
  background: linear-gradient(135deg, #2dd4bf, #14b8a6);
  top: 42%; right: 14%;
  opacity: 0.18;
  animation: ablob3 28s ease-in-out infinite;
}

[data-theme="dark"] .auth-blob { opacity: 0.14; }

@keyframes ablob1 {
  0%, 100% { transform: translate(0, 0) scale(1); }
  33%       { transform: translate(45px, 65px) scale(1.1); }
  66%       { transform: translate(-25px, 28px) scale(0.95); }
}
@keyframes ablob2 {
  0%, 100% { transform: translate(0, 0) scale(1); }
  50%       { transform: translate(-55px, -45px) scale(1.14); }
}
@keyframes ablob3 {
  0%, 100% { transform: translate(0, 0) scale(1); }
  50%       { transform: translate(35px, -55px) scale(1.06); }
}

@media (prefers-reduced-motion: reduce) { .auth-blob { animation: none; } }

/* ── Carte centrale ── */
.auth-card {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 440px;
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: 20px;
  padding: 36px 40px;
  box-shadow: 0 8px 40px rgba(0,0,0,0.10);
  display: flex;
  flex-direction: column;
  gap: 16px;
  animation: cardIn 0.6s cubic-bezier(0.16, 1, 0.3, 1) both;
}

/* Carte setup plus large */
.setup-card { max-width: 520px; }
.cgu-card   { max-width: 580px; }

@keyframes cardIn {
  from { opacity: 0; transform: translateY(22px) scale(0.97); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}

/* ── Logo ── */
.auth-logo { display: flex; justify-content: center; }

.auth-logo-icon {
  width: 60px;
  height: 60px;
  border-radius: 16px;
  background: linear-gradient(135deg, #14b8a6, #0ea5e9);
  color: white;
  font-size: 28px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 20px rgba(20, 184, 166, 0.3);
}

.login-logo-icon {
  animation: logoBreath 4s ease-in-out infinite;
  animation-delay: 0.6s;
}

@keyframes logoBreath {
  0%, 100% { transform: scale(1); }
  50%       { transform: scale(1.05); }
}

/* ── Titres ── */
.auth-title {
  font-size: 22px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
  text-align: center;
}

.auth-subtitle {
  font-size: 14px;
  color: var(--text-tertiary);
  margin: 0;
  text-align: center;
  line-height: 1.5;
}

/* ── Messages ── */
.auth-error {
  background: #fee2e2;
  color: #991b1b;
  border-radius: 10px;
  padding: 10px 14px;
  font-size: 13px;
  border: 1px solid #fecaca;
}

.auth-success {
  background: #d1fae5;
  color: #065f46;
  border-radius: 10px;
  padding: 10px 14px;
  font-size: 13px;
  border: 1px solid #a7f3d0;
}

/* ── Boutons ── */
.btn-full { width: 100%; }

.btn-primary {
  background: linear-gradient(135deg, #14b8a6, #0ea5e9);
  color: white;
  border: none;
  border-radius: 10px;
  padding: 12px 20px;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.15s ease, box-shadow 0.2s ease, opacity 0.2s ease;
}

.btn-primary:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 4px 20px rgba(20, 184, 166, 0.35);
}

.btn-primary:active:not(:disabled) {
  transform: translateY(0) scale(0.98);
}

.btn-primary:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

/* ── Inputs ── */
.form-group { display: flex; flex-direction: column; gap: 6px; }
.form-group label { font-size: 13px; font-weight: 600; color: var(--text-secondary); }
.form-group input,
.form-group select {
  padding: 10px 14px;
  border: 1.5px solid var(--border-color);
  border-radius: 9px;
  font-size: 14px;
  background: var(--input-bg);
  color: var(--text-primary);
  transition: border-color 0.2s, box-shadow 0.2s, transform 0.15s;
}

.form-group input:focus,
.form-group select:focus {
  outline: none;
  border-color: #14b8a6;
  box-shadow: 0 0 0 3px rgba(20, 184, 166, 0.12);
  transform: translateY(-1px);
}

.input-error { border-color: #ef4444 !important; }
.field-error { font-size: 12px; color: #ef4444; }
.form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
```

---

# PARTIE 7 — BACKEND IPC : Authentification & Profil

## Fichier : `backend/ipc/authHandlers.js` (créer)

```javascript
const bcrypt = require('bcryptjs');

module.exports = function registerAuthHandlers(ipcMain, db) {

  // Créer un utilisateur
  ipcMain.handle('auth:createUser', async (event, { name, username, password, role }) => {
    try {
      const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
      if (existing) return { success: false, message: 'Nom d\'utilisateur déjà pris' };

      const hash = bcrypt.hashSync(password, 10);
      db.prepare(`
        INSERT INTO users (name, username, password_hash, role, created_at)
        VALUES (?, ?, ?, ?, datetime('now'))
      `).run(name, username, hash, role || 'employee');

      return { success: true };
    } catch (err) {
      return { success: false, message: err.message };
    }
  });

  // Login
  ipcMain.handle('auth:login', async (event, { username, password }) => {
    try {
      const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
      if (!user) return { success: false, message: 'Utilisateur introuvable' };

      const valid = bcrypt.compareSync(password, user.password_hash);
      if (!valid) return { success: false, message: 'Mot de passe incorrect' };

      return {
        success: true,
        user: { id: user.id, name: user.name, username: user.username, role: user.role },
      };
    } catch (err) {
      return { success: false, message: err.message };
    }
  });

  // Lister les utilisateurs (pour admin)
  ipcMain.handle('auth:getUsers', async () => {
    try {
      const users = db.prepare('SELECT id, name, username, role, created_at FROM users ORDER BY created_at').all();
      return { success: true, users };
    } catch (err) {
      return { success: false, users: [] };
    }
  });

  // CGU : accepter
  ipcMain.handle('cgu:accept', async () => {
    try {
      db.prepare(`INSERT OR REPLACE INTO app_config (key, value) VALUES ('cgu_accepted', 'true')`).run();
      return { success: true };
    } catch (err) {
      return { success: false };
    }
  });

  // CGU : statut
  ipcMain.handle('cgu:getStatus', async () => {
    try {
      const row = db.prepare(`SELECT value FROM app_config WHERE key = 'cgu_accepted'`).get();
      return { accepted: row?.value === 'true' };
    } catch {
      return { accepted: false };
    }
  });
};
```

## Table SQL users (dans `backend/database/init.js`)

```sql
-- Table utilisateurs
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'employee',  -- admin | manager | employee
  created_at    TEXT NOT NULL,
  last_login_at TEXT
);

-- Table config app
CREATE TABLE IF NOT EXISTS app_config (
  key   TEXT PRIMARY KEY,
  value TEXT
);
```

## Preload — ajouter ces channels dans `backend/preload.js`

```javascript
// Auth
login:        (data) => ipcRenderer.invoke('auth:login', data),
createUser:   (data) => ipcRenderer.invoke('auth:createUser', data),
getUsers:     ()     => ipcRenderer.invoke('auth:getUsers'),

// CGU
acceptCGU:    ()     => ipcRenderer.invoke('cgu:accept'),
getCGUStatus: ()     => ipcRenderer.invoke('cgu:getStatus'),

// Profile
getProfile:   ()     => ipcRenderer.invoke('profile:get'),
saveProfile:  (data) => ipcRenderer.invoke('profile:save', data),
```

---

# PARTIE 8 — RAPPORT DE VENTES DU JOUR

## Widget Dashboard : "Ventes du jour"

```
╔══════════════════════════════════════════════╗
║  Ventes du jour                              ║
║  lundi 22 juin                               ║
╠══════════════════════════════════════════════╣
║  Ventes    │  CA du jour   │  Encaissé       ║
║    12      │  145 000 FCFA │  120 000 FCFA   ║
╠══════════════════════════════════════════════╣
║               [Voir le rapport]              ║
╚══════════════════════════════════════════════╝
```

### Backend : `backend/ipc/reportsHandlers.js`

```javascript
module.exports = function registerReportsHandlers(ipcMain, db) {

  // Ventes du jour
  ipcMain.handle('reports:today', async () => {
    try {
      const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD

      const summary = db.prepare(`
        SELECT
          COUNT(*)                          AS total_sales,
          COALESCE(SUM(total_amount), 0)    AS ca_day,
          COALESCE(SUM(paid_amount), 0)     AS paid_day,
          COALESCE(SUM(total_amount) - SUM(paid_amount), 0) AS pending_day
        FROM sales
        WHERE DATE(created_at) = ?
          AND status != 'annulee'
      `).get(today);

      const topItems = db.prepare(`
        SELECT
          p.name,
          SUM(si.quantity) AS qty_sold,
          SUM(si.line_total) AS revenue
        FROM sale_items si
        JOIN products p ON si.product_id = p.id
        JOIN sales s ON si.sale_id = s.id
        WHERE DATE(s.created_at) = ? AND s.status != 'annulee'
        GROUP BY si.product_id
        ORDER BY qty_sold DESC
        LIMIT 5
      `).all(today);

      const recentSales = db.prepare(`
        SELECT s.id, s.reference, s.total_amount, s.paid_amount, s.status,
               s.created_at, c.name AS client_name
        FROM sales s
        LEFT JOIN clients c ON s.client_id = c.id
        WHERE DATE(s.created_at) = ?
        ORDER BY s.created_at DESC
        LIMIT 10
      `).all(today);

      return { success: true, today, summary, topItems, recentSales };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // Rapport journalier (date au choix)
  ipcMain.handle('reports:daily', async (event, { date }) => {
    try {
      const summary = db.prepare(`
        SELECT
          COUNT(*) AS total_sales,
          COALESCE(SUM(total_amount), 0) AS ca,
          COALESCE(SUM(paid_amount), 0) AS paid,
          COALESCE(SUM(total_amount) - SUM(paid_amount), 0) AS pending
        FROM sales
        WHERE DATE(created_at) = ? AND status != 'annulee'
      `).get(date);

      const hourly = db.prepare(`
        SELECT
          CAST(strftime('%H', created_at) AS INTEGER) AS hour,
          COUNT(*) AS count,
          COALESCE(SUM(total_amount), 0) AS revenue
        FROM sales
        WHERE DATE(created_at) = ? AND status != 'annulee'
        GROUP BY hour
        ORDER BY hour
      `).all(date);

      const topProducts = db.prepare(`
        SELECT
          p.name,
          p.reference,
          SUM(si.quantity) AS qty_sold,
          SUM(si.line_total) AS revenue
        FROM sale_items si
        JOIN products p ON si.product_id = p.id
        JOIN sales s ON si.sale_id = s.id
        WHERE DATE(s.created_at) = ? AND s.status != 'annulee'
        GROUP BY si.product_id
        ORDER BY qty_sold DESC
        LIMIT 10
      `).all(date);

      return { success: true, date, summary, hourly, topProducts };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // Rapport mensuel
  ipcMain.handle('reports:monthly', async (event, { year, month }) => {
    try {
      const monthStr = `${year}-${String(month).padStart(2, '0')}`;

      const summary = db.prepare(`
        SELECT
          COUNT(*) AS total_sales,
          COALESCE(SUM(total_amount), 0) AS ca,
          COALESCE(SUM(paid_amount), 0) AS paid
        FROM sales
        WHERE strftime('%Y-%m', created_at) = ? AND status != 'annulee'
      `).get(monthStr);

      const daily = db.prepare(`
        SELECT
          CAST(strftime('%d', created_at) AS INTEGER) AS day,
          COUNT(*) AS count,
          COALESCE(SUM(total_amount), 0) AS revenue
        FROM sales
        WHERE strftime('%Y-%m', created_at) = ? AND status != 'annulee'
        GROUP BY day
        ORDER BY day
      `).all(monthStr);

      const topProducts = db.prepare(`
        SELECT
          p.name,
          SUM(si.quantity) AS qty_sold,
          SUM(si.line_total) AS revenue
        FROM sale_items si
        JOIN products p ON si.product_id = p.id
        JOIN sales s ON si.sale_id = s.id
        WHERE strftime('%Y-%m', s.created_at) = ? AND s.status != 'annulee'
        GROUP BY si.product_id
        ORDER BY revenue DESC
        LIMIT 10
      `).all(monthStr);

      const topClients = db.prepare(`
        SELECT
          COALESCE(c.name, 'Client comptoir') AS name,
          COUNT(s.id) AS total_sales,
          COALESCE(SUM(s.total_amount), 0) AS total_amount
        FROM sales s
        LEFT JOIN clients c ON s.client_id = c.id
        WHERE strftime('%Y-%m', s.created_at) = ? AND s.status != 'annulee'
        GROUP BY s.client_id
        ORDER BY total_amount DESC
        LIMIT 5
      `).all(monthStr);

      return { success: true, year, month, summary, daily, topProducts, topClients };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // Rapport annuel
  ipcMain.handle('reports:annual', async (event, { year }) => {
    try {
      const summary = db.prepare(`
        SELECT
          COUNT(*) AS total_sales,
          COALESCE(SUM(total_amount), 0) AS ca,
          COALESCE(SUM(paid_amount), 0) AS paid
        FROM sales
        WHERE strftime('%Y', created_at) = ? AND status != 'annulee'
      `).get(String(year));

      const monthly = db.prepare(`
        SELECT
          CAST(strftime('%m', created_at) AS INTEGER) AS month,
          COUNT(*) AS count,
          COALESCE(SUM(total_amount), 0) AS revenue
        FROM sales
        WHERE strftime('%Y', created_at) = ? AND status != 'annulee'
        GROUP BY month
        ORDER BY month
      `).all(String(year));

      const topProducts = db.prepare(`
        SELECT
          p.name,
          SUM(si.quantity) AS qty_sold,
          SUM(si.line_total) AS revenue
        FROM sale_items si
        JOIN products p ON si.product_id = p.id
        JOIN sales s ON si.sale_id = s.id
        WHERE strftime('%Y', s.created_at) = ? AND s.status != 'annulee'
        GROUP BY si.product_id
        ORDER BY revenue DESC
        LIMIT 10
      `).all(String(year));

      return { success: true, year, summary, monthly, topProducts };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });
};
```

### Preload — channels rapports

```javascript
// Reports
getTodayReport:   ()           => ipcRenderer.invoke('reports:today'),
getDailyReport:   (params)     => ipcRenderer.invoke('reports:daily', params),
getMonthlyReport: (params)     => ipcRenderer.invoke('reports:monthly', params),
getAnnualReport:  (params)     => ipcRenderer.invoke('reports:annual', params),
```

---

# PARTIE 9 — PAGE RAPPORTS DE VENTES

## Fichier : `frontend/src/pages/ReportsPage.js`

Structure identique à FacturePro avec 3 onglets : Journalier / Mensuel / Annuel.

```jsx
import React, { useState, useEffect, useCallback } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
         LineChart, Line, PieChart, Pie, Cell } from 'recharts';
import './ReportsPage.css';

const TABS = ['Journalier', 'Mensuel', 'Annuel'];

const MONTHS = ['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Aoû','Sep','Oct','Nov','Déc'];
const MONTHS_FULL = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
const DAYS_FR = ['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];

function formatCurrency(v, currency = 'FCFA') {
  if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M ${currency}`;
  if (v >= 1000)    return `${(v / 1000).toFixed(0)}k ${currency}`;
  return `${v} ${currency}`;
}

export default function ReportsPage() {
  const [tab, setTab] = useState(0);
  const [currency, setCurrency] = useState('FCFA');
  const [loading, setLoading] = useState(false);

  // Journalier
  const today = new Date();
  const [selectedDate, setSelectedDate] = useState(today.toISOString().split('T')[0]);
  const [dailyData, setDailyData] = useState(null);

  // Mensuel
  const [selectedYear,  setSelectedYear]  = useState(today.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(today.getMonth() + 1);
  const [monthlyData,   setMonthlyData]   = useState(null);

  // Annuel
  const [annualYear, setAnnualYear] = useState(today.getFullYear());
  const [annualData, setAnnualData] = useState(null);

  useEffect(() => {
    window.api.getProfile().then(r => { if (r.data?.currency) setCurrency(r.data.currency); });
  }, []);

  // Chargement selon onglet
  useEffect(() => {
    if (tab === 0) loadDaily();
    if (tab === 1) loadMonthly();
    if (tab === 2) loadAnnual();
  }, [tab, selectedDate, selectedYear, selectedMonth, annualYear]);

  const loadDaily = async () => {
    setLoading(true);
    const res = await window.api.getDailyReport({ date: selectedDate });
    if (res.success) setDailyData(res);
    setLoading(false);
  };

  const loadMonthly = async () => {
    setLoading(true);
    const res = await window.api.getMonthlyReport({ year: selectedYear, month: selectedMonth });
    if (res.success) setMonthlyData(res);
    setLoading(false);
  };

  const loadAnnual = async () => {
    setLoading(true);
    const res = await window.api.getAnnualReport({ year: annualYear });
    if (res.success) setAnnualData(res);
    setLoading(false);
  };

  // Formatter pour axes
  const axisFormatter = (v) =>
    v >= 1000000 ? `${(v/1000000).toFixed(1)}M`
    : v >= 1000 ? `${(v/1000).toFixed(0)}k` : v;

  const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    return (
      <div className="chart-tooltip">
        <div className="chart-tooltip-label">{label}</div>
        <div className="chart-tooltip-value">{formatCurrency(payload[0].value, currency)}</div>
      </div>
    );
  };

  return (
    <div className="page-container">
      {/* En-tête */}
      <div className="page-header">
        <h1 className="page-title">Rapports de ventes</h1>
      </div>

      {/* Onglets */}
      <div className="reports-tabs">
        {TABS.map((t, i) => (
          <button
            key={i}
            className={`reports-tab ${tab === i ? 'active' : ''}`}
            onClick={() => setTab(i)}
          >
            {t}
          </button>
        ))}
      </div>

      {loading && <div className="loading-bar"></div>}

      {/* ═══ JOURNALIER ═══ */}
      {tab === 0 && (
        <div className="reports-content">
          {/* Sélecteur de date */}
          <div className="reports-controls">
            <input
              type="date"
              value={selectedDate}
              max={today.toISOString().split('T')[0]}
              onChange={e => setSelectedDate(e.target.value)}
              className="date-picker"
            />
            <span className="reports-date-label">
              {DAYS_FR[new Date(selectedDate + 'T12:00:00').getDay()]}{' '}
              {new Date(selectedDate + 'T12:00:00').toLocaleDateString('fr-FR', {
                day: 'numeric', month: 'long', year: 'numeric'
              })}
            </span>
          </div>

          {dailyData && (
            <>
              {/* KPI cards */}
              <div className="kpi-grid">
                <div className="kpi-card">
                  <div className="kpi-label">Ventes</div>
                  <div className="kpi-value">{dailyData.summary.total_sales}</div>
                </div>
                <div className="kpi-card kpi-accent">
                  <div className="kpi-label">CA du jour</div>
                  <div className="kpi-value">{formatCurrency(dailyData.summary.ca, currency)}</div>
                </div>
                <div className="kpi-card kpi-success">
                  <div className="kpi-label">Encaisse</div>
                  <div className="kpi-value">{formatCurrency(dailyData.summary.paid, currency)}</div>
                </div>
                <div className="kpi-card kpi-warning">
                  <div className="kpi-label">En attente</div>
                  <div className="kpi-value">{formatCurrency(dailyData.summary.pending, currency)}</div>
                </div>
              </div>

              {/* Graphique par heure */}
              {dailyData.hourly?.length > 0 && (
                <div className="card chart-card">
                  <h3 className="chart-title">Ventes par heure</h3>
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={dailyData.hourly} margin={{ top: 4, right: 8, left: 8, bottom: 4 }}>
                      <XAxis
                        dataKey="hour"
                        tickFormatter={h => `${h}h`}
                        tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }}
                        axisLine={false} tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }}
                        axisLine={false} tickLine={false}
                        tickFormatter={axisFormatter}
                      />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="revenue" fill="var(--accent)" radius={[6,6,0,0]} maxBarSize={40} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Top produits */}
              {dailyData.topProducts?.length > 0 && (
                <div className="card">
                  <h3 className="chart-title">Produits les plus vendus</h3>
                  <table className="report-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Produit</th>
                        <th>Quantité</th>
                        <th>CA</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dailyData.topProducts.map((p, i) => (
                        <tr key={i}>
                          <td className="rank">#{i + 1}</td>
                          <td>{p.name}</td>
                          <td className="qty">{p.qty_sold}</td>
                          <td className="amount">{formatCurrency(p.revenue, currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ═══ MENSUEL ═══ */}
      {tab === 1 && (
        <div className="reports-content">
          {/* Sélecteurs */}
          <div className="reports-controls">
            <select value={selectedMonth} onChange={e => setSelectedMonth(Number(e.target.value))}>
              {MONTHS_FULL.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
            </select>
            <select value={selectedYear} onChange={e => setSelectedYear(Number(e.target.value))}>
              {[today.getFullYear(), today.getFullYear() - 1, today.getFullYear() - 2].map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          {monthlyData && (
            <>
              <div className="kpi-grid">
                <div className="kpi-card">
                  <div className="kpi-label">Total ventes</div>
                  <div className="kpi-value">{monthlyData.summary.total_sales}</div>
                </div>
                <div className="kpi-card kpi-accent">
                  <div className="kpi-label">CA du mois</div>
                  <div className="kpi-value">{formatCurrency(monthlyData.summary.ca, currency)}</div>
                </div>
                <div className="kpi-card kpi-success">
                  <div className="kpi-label">Encaisse</div>
                  <div className="kpi-value">{formatCurrency(monthlyData.summary.paid, currency)}</div>
                </div>
              </div>

              {/* Graphique CA journalier dans le mois */}
              <div className="card chart-card">
                <h3 className="chart-title">CA par jour — {MONTHS_FULL[selectedMonth - 1]} {selectedYear}</h3>
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={monthlyData.daily} margin={{ top: 4, right: 12, left: 8, bottom: 4 }}>
                    <XAxis
                      dataKey="day"
                      tickFormatter={d => `${d}`}
                      tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }}
                      axisLine={false} tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }}
                      axisLine={false} tickLine={false}
                      tickFormatter={axisFormatter}
                    />
                    <Tooltip content={<CustomTooltip />} />
                    <Line
                      type="monotone"
                      dataKey="revenue"
                      stroke="var(--accent)"
                      strokeWidth={2.5}
                      dot={{ fill: 'var(--accent)', r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              {/* Top produits + Top clients */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
                <div className="card">
                  <h3 className="chart-title">Top produits</h3>
                  <table className="report-table">
                    <thead><tr><th>Produit</th><th>Qté</th><th>CA</th></tr></thead>
                    <tbody>
                      {monthlyData.topProducts?.map((p, i) => (
                        <tr key={i}>
                          <td>{p.name}</td>
                          <td className="qty">{p.qty_sold}</td>
                          <td className="amount">{formatCurrency(p.revenue, currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="card">
                  <h3 className="chart-title">Top clients</h3>
                  <table className="report-table">
                    <thead><tr><th>Client</th><th>Ventes</th><th>Total</th></tr></thead>
                    <tbody>
                      {monthlyData.topClients?.map((c, i) => (
                        <tr key={i}>
                          <td>{c.name}</td>
                          <td className="qty">{c.total_sales}</td>
                          <td className="amount">{formatCurrency(c.total_amount, currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══ ANNUEL ═══ */}
      {tab === 2 && (
        <div className="reports-content">
          <div className="reports-controls">
            <select value={annualYear} onChange={e => setAnnualYear(Number(e.target.value))}>
              {[today.getFullYear(), today.getFullYear() - 1, today.getFullYear() - 2].map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          {annualData && (
            <>
              <div className="kpi-grid">
                <div className="kpi-card">
                  <div className="kpi-label">Total ventes</div>
                  <div className="kpi-value">{annualData.summary.total_sales}</div>
                </div>
                <div className="kpi-card kpi-accent">
                  <div className="kpi-label">CA annuel</div>
                  <div className="kpi-value">{formatCurrency(annualData.summary.ca, currency)}</div>
                </div>
                <div className="kpi-card kpi-success">
                  <div className="kpi-label">Total encaisse</div>
                  <div className="kpi-value">{formatCurrency(annualData.summary.paid, currency)}</div>
                </div>
              </div>

              {/* Graphique CA mensuel */}
              <div className="card chart-card">
                <h3 className="chart-title">CA mensuel — {annualYear}</h3>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart
                    data={MONTHS.map((m, i) => {
                      const found = annualData.monthly?.find(x => x.month === i + 1);
                      return { month: m, revenue: found?.revenue || 0, count: found?.count || 0 };
                    })}
                    margin={{ top: 4, right: 8, left: 8, bottom: 4 }}
                  >
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: 'var(--text-tertiary)' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }} axisLine={false} tickLine={false} tickFormatter={axisFormatter} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="revenue" fill="var(--accent)" radius={[6,6,0,0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Top produits annuel */}
              <div className="card">
                <h3 className="chart-title">Meilleurs produits de l'annee</h3>
                <table className="report-table">
                  <thead><tr><th>#</th><th>Produit</th><th>Quantite vendue</th><th>CA</th></tr></thead>
                  <tbody>
                    {annualData.topProducts?.map((p, i) => (
                      <tr key={i}>
                        <td className="rank">#{i + 1}</td>
                        <td>{p.name}</td>
                        <td className="qty">{p.qty_sold}</td>
                        <td className="amount">{formatCurrency(p.revenue, currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
```

## CSS : `frontend/src/pages/ReportsPage.css`

```css
.reports-tabs {
  display: flex;
  gap: 4px;
  background: var(--bg-secondary);
  border-radius: 12px;
  padding: 4px;
  width: fit-content;
  margin-bottom: 24px;
}

.reports-tab {
  padding: 8px 20px;
  border-radius: 9px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.reports-tab.active {
  background: var(--card-bg);
  color: var(--accent);
  font-weight: 700;
  box-shadow: 0 2px 8px rgba(0,0,0,0.08);
}

.reports-controls {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 20px;
}

.date-picker,
.reports-controls select {
  padding: 8px 14px;
  border: 1.5px solid var(--border-color);
  border-radius: 9px;
  font-size: 14px;
  background: var(--input-bg);
  color: var(--text-primary);
}

.reports-date-label {
  font-size: 15px;
  font-weight: 600;
  color: var(--text-primary);
  text-transform: capitalize;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 16px;
  margin-bottom: 24px;
}

.kpi-card {
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: 14px;
  padding: 20px;
}

.kpi-label {
  font-size: 12px;
  color: var(--text-tertiary);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin-bottom: 8px;
}

.kpi-value {
  font-size: 22px;
  font-weight: 800;
  color: var(--text-primary);
}

.kpi-accent .kpi-value { color: var(--accent); }
.kpi-success .kpi-value { color: #10b981; }
.kpi-warning .kpi-value { color: #f59e0b; }

.chart-card { margin-bottom: 24px; }
.chart-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0 0 16px;
}

.chart-tooltip {
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: 10px;
  padding: 8px 14px;
  font-size: 13px;
}
.chart-tooltip-label { font-weight: 600; color: var(--text-primary); margin-bottom: 2px; }
.chart-tooltip-value { color: var(--accent); font-weight: 700; }

.report-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.report-table th {
  text-align: left;
  padding: 8px 12px;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--text-tertiary);
  border-bottom: 1px solid var(--border-color);
}
.report-table td {
  padding: 10px 12px;
  border-bottom: 1px solid var(--border-color);
  color: var(--text-primary);
}
.report-table tr:last-child td { border-bottom: none; }
.report-table tr:hover td { background: var(--bg-secondary); }

.rank { font-weight: 700; color: var(--accent); width: 40px; }
.qty  { font-weight: 600; text-align: center; }
.amount { font-weight: 700; text-align: right; color: var(--accent); }

.loading-bar {
  height: 2px;
  background: linear-gradient(90deg, var(--accent), var(--accent2));
  border-radius: 99px;
  animation: loadingSlide 1.2s ease-in-out infinite;
  margin-bottom: 16px;
}
@keyframes loadingSlide {
  0%   { transform: translateX(-100%) scaleX(0.3); }
  50%  { transform: translateX(0%) scaleX(1); }
  100% { transform: translateX(100%) scaleX(0.3); }
}
```

### Installation recharts (dans le dossier frontend/)

```bash
cd frontend
npm install recharts
```

---

# PARTIE 10 — SAUVEGARDE GOOGLE DRIVE

> Les credentials Google ne sont pas encore créés. L'implémentation est complète mais
> le bouton Drive sera grisé jusqu'à la configuration. Les credentials seront ajoutés
> plus tard dans les Paramètres > Sauvegarde > Google Drive.

## Package à installer

```bash
# Dans le dossier racine du projet (là où est package.json Electron)
npm install googleapis
```

## Fichier : `backend/services/driveService.js` (créer)

```javascript
const { google } = require('googleapis');
const fs = require('fs');
const path = require('path');

// Ces valeurs seront remplies quand les credentials Google seront créés
// Dans Google Console : créer un projet → API Drive → OAuth2 → Desktop App
const CREDENTIALS_PATH = path.join(process.cwd(), 'drive-credentials.json');
const TOKEN_PATH        = path.join(process.cwd(), 'drive-token.json');

const SCOPES = ['https://www.googleapis.com/auth/drive.file'];

function loadCredentials() {
  if (!fs.existsSync(CREDENTIALS_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf8'));
  } catch {
    return null;
  }
}

function loadToken() {
  if (!fs.existsSync(TOKEN_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(TOKEN_PATH, 'utf8'));
  } catch {
    return null;
  }
}

function saveToken(token) {
  fs.writeFileSync(TOKEN_PATH, JSON.stringify(token));
}

function createOAuthClient(credentials) {
  const { client_id, client_secret, redirect_uris } = credentials.installed || credentials.web;
  return new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);
}

async function getAuthUrl() {
  const credentials = loadCredentials();
  if (!credentials) throw new Error('Credentials Google Drive non configurés');

  const auth = createOAuthClient(credentials);
  return auth.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
  });
}

async function exchangeCode(code) {
  const credentials = loadCredentials();
  if (!credentials) throw new Error('Credentials non configurés');

  const auth = createOAuthClient(credentials);
  const { tokens } = await auth.getToken(code);
  auth.setCredentials(tokens);
  saveToken(tokens);
  return tokens;
}

async function getAuthorizedClient() {
  const credentials = loadCredentials();
  if (!credentials) throw new Error('Credentials non configurés');

  const token = loadToken();
  if (!token) throw new Error('Drive non connecté. Veuillez vous authentifier d\'abord.');

  const auth = createOAuthClient(credentials);
  auth.setCredentials(token);

  // Rafraîchir le token si expiré
  if (token.expiry_date && Date.now() > token.expiry_date - 60000) {
    const { credentials: newCreds } = await auth.refreshAccessToken();
    auth.setCredentials(newCreds);
    saveToken(newCreds);
  }

  return auth;
}

async function uploadBackup(filePath, fileName) {
  const auth = await getAuthorizedClient();
  const drive = google.drive({ version: 'v3', auth });

  // Créer ou trouver le dossier StockFlow sur Drive
  let folderId = await findOrCreateFolder(drive, 'StockFlow Backups');

  // Chercher si le fichier existe déjà (pour mise à jour)
  const existingFile = await drive.files.list({
    q: `name='${fileName}' and '${folderId}' in parents and trashed=false`,
    fields: 'files(id)',
  });

  const fileMetadata = { name: fileName, parents: [folderId] };
  const media = {
    mimeType: 'application/octet-stream',
    body: fs.createReadStream(filePath),
  };

  let response;
  if (existingFile.data.files.length > 0) {
    // Mettre à jour le fichier existant
    const fileId = existingFile.data.files[0].id;
    response = await drive.files.update({
      fileId,
      media,
      fields: 'id, name, size, modifiedTime',
    });
  } else {
    // Créer un nouveau fichier
    response = await drive.files.create({
      requestBody: fileMetadata,
      media,
      fields: 'id, name, size, modifiedTime',
    });
  }

  return response.data;
}

async function findOrCreateFolder(drive, folderName) {
  const res = await drive.files.list({
    q: `name='${folderName}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    fields: 'files(id)',
  });

  if (res.data.files.length > 0) return res.data.files[0].id;

  const folder = await drive.files.create({
    requestBody: {
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
    },
    fields: 'id',
  });
  return folder.data.id;
}

async function listBackupsOnDrive() {
  const auth = await getAuthorizedClient();
  const drive = google.drive({ version: 'v3', auth });

  const folderId = await findOrCreateFolder(drive, 'StockFlow Backups');

  const res = await drive.files.list({
    q: `'${folderId}' in parents and trashed=false`,
    fields: 'files(id, name, size, modifiedTime)',
    orderBy: 'modifiedTime desc',
    pageSize: 20,
  });

  return res.data.files;
}

async function downloadBackup(fileId, destPath) {
  const auth = await getAuthorizedClient();
  const drive = google.drive({ version: 'v3', auth });

  const res = await drive.files.get(
    { fileId, alt: 'media' },
    { responseType: 'stream' }
  );

  return new Promise((resolve, reject) => {
    const dest = fs.createWriteStream(destPath);
    res.data.pipe(dest);
    dest.on('finish', resolve);
    dest.on('error', reject);
  });
}

function isDriveConfigured() {
  return fs.existsSync(CREDENTIALS_PATH);
}

function isDriveConnected() {
  return isDriveConfigured() && fs.existsSync(TOKEN_PATH);
}

module.exports = {
  isDriveConfigured,
  isDriveConnected,
  getAuthUrl,
  exchangeCode,
  uploadBackup,
  listBackupsOnDrive,
  downloadBackup,
  CREDENTIALS_PATH,
};
```

## Fichier : `backend/ipc/backupHandlers.js` (créer ou modifier)

```javascript
const path   = require('path');
const fs     = require('fs');
const { app, shell } = require('electron');
const driveService = require('../services/driveService');

module.exports = function registerBackupHandlers(ipcMain, db, dbPath) {

  const backupDir = path.join(app.getPath('userData'), 'backups');
  if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });

  // ── SAUVEGARDE LOCALE ──────────────────────────────

  ipcMain.handle('backup:create', async () => {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const fileName  = `stockflow-backup-${timestamp}.db`;
      const destPath  = path.join(backupDir, fileName);

      fs.copyFileSync(dbPath, destPath);

      // Log dans la BDD
      db.prepare(`
        INSERT INTO backup_history (filename, size_bytes, type, created_at)
        VALUES (?, ?, 'local', datetime('now'))
      `).run(fileName, fs.statSync(destPath).size);

      return { success: true, fileName, path: destPath };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('backup:list', async () => {
    try {
      const history = db.prepare(`
        SELECT * FROM backup_history ORDER BY created_at DESC LIMIT 20
      `).all();
      return { success: true, backups: history };
    } catch (err) {
      return { success: false, backups: [] };
    }
  });

  ipcMain.handle('backup:restore', async (event, { fileName }) => {
    try {
      const srcPath = path.join(backupDir, fileName);
      if (!fs.existsSync(srcPath)) return { success: false, error: 'Fichier introuvable' };

      // Fermer la BDD, copier, rouvrir
      fs.copyFileSync(srcPath, dbPath);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('backup:openFolder', async () => {
    shell.openPath(backupDir);
    return { success: true };
  });

  // ── GOOGLE DRIVE ───────────────────────────────────

  ipcMain.handle('drive:getStatus', async () => {
    return {
      success:     true,
      configured:  driveService.isDriveConfigured(),
      connected:   driveService.isDriveConnected(),
    };
  });

  ipcMain.handle('drive:getAuthUrl', async () => {
    try {
      const url = await driveService.getAuthUrl();
      return { success: true, url };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('drive:exchangeCode', async (event, { code }) => {
    try {
      await driveService.exchangeCode(code);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('drive:backup', async () => {
    try {
      // 1. Créer la sauvegarde locale d'abord
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const fileName  = `stockflow-backup-${timestamp}.db`;
      const localPath = path.join(backupDir, fileName);
      fs.copyFileSync(dbPath, localPath);

      // 2. Uploader sur Drive
      const driveFile = await driveService.uploadBackup(localPath, fileName);

      // 3. Logger
      db.prepare(`
        INSERT INTO backup_history (filename, size_bytes, type, drive_file_id, created_at)
        VALUES (?, ?, 'drive', ?, datetime('now'))
      `).run(fileName, fs.statSync(localPath).size, driveFile.id);

      return { success: true, driveFile };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('drive:listBackups', async () => {
    try {
      const files = await driveService.listBackupsOnDrive();
      return { success: true, files };
    } catch (err) {
      return { success: false, error: err.message, files: [] };
    }
  });

  ipcMain.handle('drive:importCredentials', async () => {
    try {
      const { dialog } = require('electron');
      const result = await dialog.showOpenDialog({
        title: 'Importer le fichier credentials Google',
        filters: [{ name: 'JSON', extensions: ['json'] }],
        properties: ['openFile'],
      });

      if (result.canceled) return { success: false, canceled: true };

      const srcPath = result.filePaths[0];
      fs.copyFileSync(srcPath, driveService.CREDENTIALS_PATH);

      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });
};
```

## Table SQL backup_history

```sql
CREATE TABLE IF NOT EXISTS backup_history (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  filename      TEXT NOT NULL,
  size_bytes    INTEGER,
  type          TEXT NOT NULL DEFAULT 'local',  -- local | drive
  drive_file_id TEXT,
  created_at    TEXT NOT NULL
);
```

## Preload — channels backup

```javascript
// Backup local
createBackup:     ()     => ipcRenderer.invoke('backup:create'),
listBackups:      ()     => ipcRenderer.invoke('backup:list'),
restoreBackup:    (data) => ipcRenderer.invoke('backup:restore', data),
openBackupFolder: ()     => ipcRenderer.invoke('backup:openFolder'),

// Google Drive
getDriveStatus:        ()     => ipcRenderer.invoke('drive:getStatus'),
getDriveAuthUrl:       ()     => ipcRenderer.invoke('drive:getAuthUrl'),
driveExchangeCode:     (data) => ipcRenderer.invoke('drive:exchangeCode', data),
driveBackup:           ()     => ipcRenderer.invoke('drive:backup'),
listDriveBackups:      ()     => ipcRenderer.invoke('drive:listBackups'),
importDriveCredentials:()     => ipcRenderer.invoke('drive:importCredentials'),
```

## Frontend : Section Drive dans SettingsPage

```jsx
// Ajouter dans la page Paramètres > onglet Sauvegarde

function DriveSection() {
  const [status, setStatus]     = useState({ configured: false, connected: false });
  const [loading, setLoading]   = useState(false);
  const [driveFiles, setDriveFiles] = useState([]);
  const [codeInput, setCodeInput]   = useState('');
  const [step, setStep]             = useState('idle');
  // step : idle | auth | code | done

  useEffect(() => { loadStatus(); }, []);

  const loadStatus = async () => {
    const res = await window.api.getDriveStatus();
    setStatus(res);
    if (res.connected) loadDriveFiles();
  };

  const loadDriveFiles = async () => {
    const res = await window.api.listDriveBackups();
    if (res.success) setDriveFiles(res.files);
  };

  const handleImportCredentials = async () => {
    const res = await window.api.importDriveCredentials();
    if (res.success) {
      toast.success('Credentials importés avec succès');
      loadStatus();
    } else if (!res.canceled) {
      toast.error('Fichier credentials invalide');
    }
  };

  const handleConnect = async () => {
    setLoading(true);
    const res = await window.api.getDriveAuthUrl();
    if (res.success) {
      await window.api.openExternal(res.url);
      setStep('code');
    } else {
      toast.error(res.error || 'Erreur connexion Drive');
    }
    setLoading(false);
  };

  const handleExchangeCode = async () => {
    if (!codeInput.trim()) return;
    setLoading(true);
    const res = await window.api.driveExchangeCode({ code: codeInput.trim() });
    if (res.success) {
      toast.success('Google Drive connecté !');
      setStep('done');
      loadStatus();
    } else {
      toast.error('Code invalide ou expiré');
    }
    setLoading(false);
  };

  const handleDriveBackup = async () => {
    setLoading(true);
    const res = await window.api.driveBackup();
    if (res.success) {
      toast.success('Sauvegarde uploadée sur Google Drive !');
      loadDriveFiles();
    } else {
      toast.error(res.error || 'Erreur lors de l\'upload');
    }
    setLoading(false);
  };

  return (
    <div className="settings-section">
      <h3 className="settings-section-title">Google Drive</h3>

      {/* Etape 1 : Credentials pas configurés */}
      {!status.configured && (
        <div className="drive-setup-box">
          <div className="drive-status-badge drive-not-configured">
            Non configures
          </div>
          <p className="drive-help-text">
            Pour activer la sauvegarde Google Drive, vous devez d'abord importer
            le fichier credentials obtenu depuis Google Cloud Console.
          </p>
          <div className="drive-steps-list">
            <div className="drive-step">
              <span className="drive-step-num">1</span>
              <span>Aller sur <strong>console.cloud.google.com</strong></span>
            </div>
            <div className="drive-step">
              <span className="drive-step-num">2</span>
              <span>Créer un projet → Activer l'API Google Drive</span>
            </div>
            <div className="drive-step">
              <span className="drive-step-num">3</span>
              <span>Identifiants → OAuth 2.0 → Application de bureau</span>
            </div>
            <div className="drive-step">
              <span className="drive-step-num">4</span>
              <span>Télécharger le fichier JSON et l'importer ici</span>
            </div>
          </div>
          <button className="btn btn-secondary" onClick={handleImportCredentials}>
            Importer credentials.json
          </button>
        </div>
      )}

      {/* Etape 2 : Credentials OK, pas encore connecté */}
      {status.configured && !status.connected && (
        <div className="drive-setup-box">
          <div className="drive-status-badge drive-configured">
            Credentials importes
          </div>
          {step === 'idle' && (
            <>
              <p className="drive-help-text">
                Cliquez sur "Connecter" pour autoriser StockFlow à accéder à votre Google Drive.
                Un navigateur va s'ouvrir pour la connexion.
              </p>
              <button className="btn btn-primary" onClick={handleConnect} disabled={loading}>
                {loading ? 'Chargement...' : 'Connecter Google Drive'}
              </button>
            </>
          )}
          {step === 'code' && (
            <>
              <p className="drive-help-text">
                Une page s'est ouverte dans votre navigateur. Après autorisation,
                copiez le code affiché et collez-le ici :
              </p>
              <input
                type="text"
                value={codeInput}
                onChange={e => setCodeInput(e.target.value)}
                placeholder="Collez le code d'autorisation ici"
                className="drive-code-input"
              />
              <button className="btn btn-primary" onClick={handleExchangeCode} disabled={loading || !codeInput.trim()}>
                {loading ? 'Vérification...' : 'Valider le code'}
              </button>
            </>
          )}
        </div>
      )}

      {/* Etape 3 : Connecté — Actions disponibles */}
      {status.connected && (
        <div className="drive-connected-box">
          <div className="drive-status-badge drive-connected">
            Google Drive connecte
          </div>

          <button className="btn btn-primary" onClick={handleDriveBackup} disabled={loading}>
            {loading ? 'Sauvegarde en cours...' : 'Sauvegarder maintenant sur Drive'}
          </button>

          {driveFiles.length > 0 && (
            <div className="drive-files-list">
              <h4>Sauvegardes sur Drive ({driveFiles.length})</h4>
              {driveFiles.map(f => (
                <div key={f.id} className="drive-file-item">
                  <span className="drive-file-name">{f.name}</span>
                  <span className="drive-file-date">
                    {new Date(f.modifiedTime).toLocaleString('fr-FR')}
                  </span>
                  <span className="drive-file-size">
                    {Math.round(f.size / 1024)} Ko
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
```

---

# FICHIERS A CREER (résumé)

```
frontend/src/pages/SplashScreen.js           ← Écran de démarrage animé
frontend/src/pages/SplashScreen.css          ← CSS splash
frontend/src/pages/AuthLayout.css            ← CSS partagé (blobs + carte)
frontend/src/pages/LicenseActivationPage.js  ← Activation licence
frontend/src/pages/CGUPage.js                ← Acceptation CGU
frontend/src/pages/SetupPage.js              ← Configuration entreprise (3 étapes)
frontend/src/pages/CreateAdminPage.js        ← Création premier compte
frontend/src/pages/LoginPage.js              ← Connexion
frontend/src/pages/ReportsPage.js            ← Rapports ventes (3 onglets)
frontend/src/pages/ReportsPage.css           ← CSS rapports

backend/ipc/authHandlers.js                  ← IPC login/users/CGU
backend/ipc/backupHandlers.js                ← IPC backup local + Drive
backend/services/driveService.js             ← Logique Google Drive OAuth2
```

# FICHIERS A MODIFIER

```
frontend/src/App.js
  → Ajouter le flux d'états (loading → license → cgu → setup → create_admin → login → app)
  → Gérer les transitions entre écrans

frontend/src/index.css (ou global CSS)
  → Ajouter les variables couleur teal StockFlow

backend/main.js
  → Enregistrer authHandlers et backupHandlers
  → Exemple : registerAuthHandlers(ipcMain, db)
             registerBackupHandlers(ipcMain, db, DB_PATH)

backend/preload.js
  → Ajouter tous les channels listés dans les sections Preload ci-dessus

backend/database/init.js
  → Ajouter les tables : users, backup_history, app_config
```

# ORDRE D'IMPLÉMENTATION RECOMMANDÉ

```
1. Variables CSS couleur teal dans index.css
2. Tables SQL (users, backup_history, app_config) dans init.js
3. AuthLayout.css (partagé par toutes les pages onboarding)
4. SplashScreen.js + SplashScreen.css
5. authHandlers.js (backend IPC)
6. LicenseActivationPage.js
7. CGUPage.js
8. SetupPage.js
9. CreateAdminPage.js
10. LoginPage.js
11. App.js — flux complet
12. npm install recharts (dans frontend/)
13. reportsHandlers.js (backend IPC)
14. ReportsPage.js + ReportsPage.css
15. npm install googleapis (racine projet)
16. driveService.js
17. backupHandlers.js
18. Section Drive dans SettingsPage
19. Preload — tous les channels
20. Test du flux complet installation → login → rapports → drive
```

# PARTIE 11 — VERROU D'INACTIVITÉ (20 MINUTES)

Après 20 minutes sans action de l'utilisateur, l'application se verrouille automatiquement.
Un écran de verrouillage s'affiche par-dessus tout. L'utilisateur doit ressaisir son mot de passe.

## Comment ça fonctionne

```
Utilisateur fait une action (clic, souris, clavier, scroll)
         ↓
Timer reset (clearTimeout + setTimeout 20 min)
         ↓
Aucune action pendant 20 min → timer se déclenche
         ↓
État "locked" → LockScreen s'affiche par-dessus toute l'app
         ↓
Utilisateur saisit son mot de passe → app déverrouillée
```

Événements surveillés : `mousemove`, `mousedown`, `keydown`, `scroll`, `touchstart`
N'importe lequel reset le timer à zéro.

---

## A. Hook React : `useInactivityLock`

### Fichier : `frontend/src/hooks/useInactivityLock.js` (créer)

```javascript
import { useState, useEffect, useRef, useCallback } from 'react';

const INACTIVITY_DELAY = 20 * 60 * 1000; // 20 minutes en ms
// Pour tester rapidement, utiliser : 30 * 1000 (30 secondes)

export function useInactivityLock(isLoggedIn, delayMs = INACTIVITY_DELAY) {
  const [locked, setLocked] = useState(false);
  const timerRef = useRef(null);

  const resetTimer = useCallback(() => {
    if (!isLoggedIn || delayMs === null) return;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setLocked(true);
    }, delayMs);
  }, [isLoggedIn, delayMs]);

  const unlock = () => {
    setLocked(false);
    resetTimer(); // Redémarrer le timer après déverrouillage
  };

  useEffect(() => {
    if (!isLoggedIn) {
      clearTimeout(timerRef.current);
      setLocked(false);
      return;
    }

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach(e => window.addEventListener(e, resetTimer, { passive: true }));
    resetTimer(); // Démarrer le timer au login

    return () => {
      events.forEach(e => window.removeEventListener(e, resetTimer));
      clearTimeout(timerRef.current);
    };
  }, [isLoggedIn, resetTimer]);

  return { locked, unlock };
}
```

---

## B. Composant : `LockScreen`

Fonctionnement en **2 étapes** :
- **Étape 1** : Fond flouté + message d'information + bouton "OK"
- **Étape 2** : Après clic OK → champ mot de passe pour déverrouiller

### Fichier : `frontend/src/pages/LockScreen.js` (créer)

```jsx
import React, { useState, useEffect } from 'react';
import './LockScreen.css';

export default function LockScreen({ currentUser, onUnlock }) {
  const [step, setStep]         = useState('notice');   // 'notice' | 'password'
  const [password, setPassword] = useState('');
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);

  // Quand on passe à l'étape password, focus auto sur le champ
  useEffect(() => {
    if (step === 'password') {
      setTimeout(() => {
        document.getElementById('lock-password-input')?.focus();
      }, 100);
    }
  }, [step]);

  const handleUnlock = async (e) => {
    e.preventDefault();
    if (!password.trim()) return;
    setLoading(true);
    setError('');

    const res = await window.api.login({
      username: currentUser.username,
      password,
    });

    if (res.success) {
      setPassword('');
      onUnlock();
    } else {
      setError('Mot de passe incorrect');
      setPassword('');
    }
    setLoading(false);
  };

  return (
    <div className="lock-overlay">

      {/* ── ÉTAPE 1 : Message de notification ── */}
      {step === 'notice' && (
        <div className="lock-notice-card" role="alertdialog" aria-modal="true">
          {/* Icône cadenas */}
          <div className="lock-notice-icon">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none"
                 stroke="var(--accent)" strokeWidth="2"
                 strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
            </svg>
          </div>

          <h2 className="lock-notice-title">Session verrouillée</h2>
          <p className="lock-notice-message">
            Votre session a été verrouillée après 20 minutes d'inactivité.
            Reconnectez-vous pour continuer.
          </p>

          <button
            className="btn-lock-ok"
            onClick={() => setStep('password')}
            autoFocus
          >
            OK
          </button>
        </div>
      )}

      {/* ── ÉTAPE 2 : Saisie mot de passe ── */}
      {step === 'password' && (
        <div className="lock-password-card">
          <div className="lock-logo-icon">S</div>

          <div className="lock-notice-icon">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none"
                 stroke="var(--accent)" strokeWidth="2"
                 strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
            </svg>
          </div>

          <h2 className="lock-notice-title">Déverrouiller</h2>
          <p className="lock-notice-message">
            Connecté en tant que <strong>{currentUser?.name}</strong>
          </p>

          {error && <div className="lock-error">{error}</div>}

          <form onSubmit={handleUnlock} className="lock-form">
            <input
              id="lock-password-input"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Votre mot de passe"
              className="lock-input"
            />
            <button type="submit" className="btn-lock-primary" disabled={loading}>
              {loading ? 'Vérification...' : 'Déverrouiller'}
            </button>
          </form>

          <div className="lock-hint">
            Session verrouillée automatiquement après 20 min d'inactivité.
          </div>
        </div>
      )}

    </div>
  );
}
```

### Fichier : `frontend/src/pages/LockScreen.css` (créer)

```css
/* ══════════════════════════════════════════════
   LOCK SCREEN — Fond flouté + 2 étapes
   ══════════════════════════════════════════════ */

.lock-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;

  /* Fond flouté — l'app reste visible derrière, floutée */
  background: rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);

  animation: lockOverlayIn 0.3s ease both;
}

@keyframes lockOverlayIn {
  from { opacity: 0; backdrop-filter: blur(0px); }
  to   { opacity: 1; backdrop-filter: blur(12px); }
}

/* ── Carte étape 1 : Notice ── */
.lock-notice-card {
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: 20px;
  padding: 36px 40px;
  width: 100%;
  max-width: 380px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.25);
  animation: lockCardIn 0.35s cubic-bezier(0.16, 1, 0.3, 1) both;
}

/* ── Carte étape 2 : Password ── */
.lock-password-card {
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: 20px;
  padding: 36px 40px;
  width: 100%;
  max-width: 380px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.25);
  animation: lockCardIn 0.35s cubic-bezier(0.16, 1, 0.3, 1) both;
}

@keyframes lockCardIn {
  from { opacity: 0; transform: scale(0.94) translateY(16px); }
  to   { opacity: 1; transform: scale(1) translateY(0); }
}

/* ── Icône cadenas ── */
.lock-notice-icon {
  width: 70px;
  height: 70px;
  border-radius: 50%;
  background: var(--accent-light, rgba(20, 184, 166, 0.12));
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 4px;
}

/* ── Logo rond ── */
.lock-logo-icon {
  width: 52px;
  height: 52px;
  border-radius: 14px;
  background: linear-gradient(135deg, #14b8a6, #0ea5e9);
  color: white;
  font-size: 24px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 16px rgba(20, 184, 166, 0.3);
  margin-bottom: 4px;
}

/* ── Textes ── */
.lock-notice-title {
  font-size: 20px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
  text-align: center;
}

.lock-notice-message {
  font-size: 14px;
  color: var(--text-secondary);
  margin: 0;
  text-align: center;
  line-height: 1.55;
}

/* ── Bouton OK (étape 1) ── */
.btn-lock-ok {
  margin-top: 6px;
  width: 100%;
  padding: 12px;
  border: none;
  border-radius: 10px;
  background: linear-gradient(135deg, #14b8a6, #0ea5e9);
  color: white;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.15s ease, box-shadow 0.2s ease;
}
.btn-lock-ok:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 20px rgba(20, 184, 166, 0.35);
}
.btn-lock-ok:active { transform: scale(0.98); }

/* ── Formulaire étape 2 ── */
.lock-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
}

.lock-input {
  width: 100%;
  padding: 11px 14px;
  border: 1.5px solid var(--border-color);
  border-radius: 9px;
  font-size: 14px;
  background: var(--input-bg);
  color: var(--text-primary);
  box-sizing: border-box;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.lock-input:focus {
  outline: none;
  border-color: #14b8a6;
  box-shadow: 0 0 0 3px rgba(20, 184, 166, 0.12);
}

.btn-lock-primary {
  width: 100%;
  padding: 12px;
  border: none;
  border-radius: 10px;
  background: linear-gradient(135deg, #14b8a6, #0ea5e9);
  color: white;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.15s ease, box-shadow 0.2s ease, opacity 0.2s;
}
.btn-lock-primary:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 4px 20px rgba(20, 184, 166, 0.35);
}
.btn-lock-primary:disabled { opacity: 0.6; cursor: not-allowed; }

/* ── Erreur ── */
.lock-error {
  width: 100%;
  background: #fee2e2;
  color: #991b1b;
  border: 1px solid #fecaca;
  border-radius: 9px;
  padding: 9px 14px;
  font-size: 13px;
  text-align: center;
}

/* ── Hint bas ── */
.lock-hint {
  font-size: 12px;
  color: var(--text-tertiary);
  text-align: center;
  line-height: 1.5;
  margin-top: 4px;
}

/* Mode sombre — fond un peu plus sombre */
[data-theme="dark"] .lock-overlay {
  background: rgba(0, 0, 0, 0.6);
}

/* Accessibilité */
@media (prefers-reduced-motion: reduce) {
  .lock-overlay, .lock-notice-card, .lock-password-card { animation: none; }
}
```

---

## C. Intégration dans `App.js`

```jsx
import { useInactivityLock } from './hooks/useInactivityLock';
import LockScreen from './pages/LockScreen';

export default function App() {
  const [appState, setAppState]     = useState('loading');
  const [currentUser, setCurrentUser] = useState(null);

  const isLoggedIn = appState === 'app';
  const { locked, unlock } = useInactivityLock(isLoggedIn);

  const handleLogin = (user) => {
    setCurrentUser(user);
    setAppState('app');
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setAppState('login');
  };

  return (
    <>
      {/* Verrou — z-index 9999, s'affiche par-dessus TOUT */}
      {locked && currentUser && (
        <LockScreen
          currentUser={currentUser}
          onUnlock={unlock}
        />
      )}

      {/* Contenu normal */}
      {renderScreen()}
    </>
  );
}
```

---

## D. Durée configurable dans Paramètres > Sécurité

```jsx
const LOCK_OPTIONS = [
  { label: '5 minutes',  value: 5 * 60 * 1000 },
  { label: '10 minutes', value: 10 * 60 * 1000 },
  { label: '20 minutes', value: 20 * 60 * 1000 }, // défaut
  { label: '30 minutes', value: 30 * 60 * 1000 },
  { label: 'Jamais',     value: null },
];

// Sauvegarder dans app_config :
await window.api.saveConfig({ key: 'inactivity_lock_ms', value: String(selected) });

// Lire au démarrage et passer au hook :
const { locked, unlock } = useInactivityLock(isLoggedIn, lockDelayMs);
```

IPC backend pour lire/écrire app_config :
```javascript
ipcMain.handle('config:get', (event, key) => {
  const row = db.prepare('SELECT value FROM app_config WHERE key = ?').get(key);
  return { value: row?.value ?? null };
});

ipcMain.handle('config:set', (event, { key, value }) => {
  db.prepare('INSERT OR REPLACE INTO app_config (key, value) VALUES (?, ?)').run(key, String(value));
  return { success: true };
});
```

---

## Fichiers à créer (verrou inactivité)

```
frontend/src/hooks/useInactivityLock.js  ← Hook React (timer + événements)
frontend/src/pages/LockScreen.js         ← Écran de verrouillage
frontend/src/pages/LockScreen.css        ← CSS lock screen
```

## Fichiers à modifier (verrou inactivité)

```
frontend/src/App.js
  → Importer useInactivityLock et LockScreen
  → Ajouter état currentUser (stocker l'utilisateur connecté)
  → Wrapper le return dans <> avec LockScreen en premier

backend/ipc/authHandlers.js (ou handlers existants)
  → Ajouter handlers config:get et config:set

backend/preload.js
  → getConfig: (key) => ipcRenderer.invoke('config:get', key)
  → saveConfig: (data) => ipcRenderer.invoke('config:set', data)
```

## Vérification

```
✅ Aucune action pendant 20 min → LockScreen s'affiche
✅ Clic / souris / clavier / scroll reset le timer
✅ LockScreen est en z-index 9999 (par-dessus tout, y compris modals)
✅ Seul le mot de passe de l'utilisateur connecté déverrouille
✅ Mauvais mot de passe → message d'erreur, champ vidé
✅ Timer reset à zéro après déverrouillage
✅ Timer stoppé proprement quand logout manuel
✅ Durée configurable dans Paramètres (5/10/20/30 min ou jamais)
✅ Mode clair/sombre respecté
```

---

# NOTES IMPORTANTES

## Google Drive — IMPORTANT
Les credentials.json Google ne sont pas encore créés.
L'implémentation est totalement prête MAIS le bouton "Connecter Drive" affichera
l'écran d'importation des credentials jusqu'à ce que le fichier soit importé.
Quand les credentials sont prêts : l'utilisateur les importe via le bouton dans Paramètres.
Aucune modification de code nécessaire à ce moment-là.

## Terminologie StockFlow (pas FacturePro)

```
FacturePro    →  StockFlow
factures      →  ventes (sales)
clients       →  clients (même)
articles      →  produits (products)
invoice_number → reference
paid_amount   →  paid_amount (même)
total         →  total_amount
```

## Animations — même principe que FacturePro

L'animation des blobs est identique mais avec les couleurs teal/cyan.
Les timings sont légèrement plus lents (18→20s, 22→24s) pour un rendu
encore plus doux et professionnel.

## Vérification finale

```
✅ SplashScreen s'affiche 1.5s au démarrage
✅ LicenseActivationPage bloque si pas de licence
✅ CGUPage bloque si CGU non acceptées
✅ SetupPage s'affiche si aucun profil configuré
✅ CreateAdminPage s'affiche si aucun user dans la BDD
✅ LoginPage : saisie username/password → accès app
✅ Rapports : 3 onglets Journalier/Mensuel/Annuel fonctionnels
✅ Graphiques recharts avec couleur teal
✅ Drive : bouton grisé si credentials absents
✅ Drive : flux OAuth2 complet (URL → code → token)
✅ Drive : upload et liste des backups fonctionnels
✅ Mode clair/sombre respecté partout
✅ Aucune animation ne gêne la lisibilité
```
