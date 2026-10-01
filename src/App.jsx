import React, { useState, useEffect, useCallback } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { useInactivityLock } from './hooks/useInactivityLock';
import LockScreen from './pages/LockScreen';
import SplashScreen from './pages/SplashScreen';
import LicenseActivationPage from './pages/LicenseActivationPage';
import LicenseExpiredPage from './pages/LicenseExpiredPage';
import ClockErrorPage from './pages/ClockErrorPage';
import { LicenseProvider, useFeature } from './context/LicenseContext';
import LicenseBanner from './components/license/LicenseBanner';
import CGUPage from './pages/CGUPage';
import { CGU_VERSION } from './data/cgu';
import SetupPage from './pages/SetupPage';
import CompanySetupPage from './pages/CompanySetupPage';
import { setCurrency } from './utils/money';
import { LOCK_DELAY_SETTING, LOCK_DELAY_EVENT, parseLockDelay } from './utils/lockDelay';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ProductsPage from './pages/ProductsPage';
import SalesPage from './pages/SalesPage';
import PromotionsPage from './pages/PromotionsPage';
import ClientsPage from './pages/ClientsPage';
import SuppliersPage from './pages/SuppliersPage';
import PurchasesPage from './pages/PurchasesPage';
import ReturnsPage from './pages/ReturnsPage';
import ActivityLogPage from './pages/ActivityLogPage';
import UsersPage from './pages/UsersPage';
import SettingsPage from './pages/SettingsPage';
import ExportsPage from './pages/ExportsPage';
import ReportsPage from './pages/ReportsPage';
import POSPage from './pages/POSPage';
import Sidebar from './components/Sidebar';
import Toast from './components/Toast';

function AppLayout({ onLock }) {
  const [page, setPage] = useState('dashboard');
  const [toast, setToast] = useState(null);
  const [posMode, setPosMode] = useState(false);
  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type, key: Date.now() });
  }, []);
  const clearToast = useCallback(() => setToast(null), []);

  // Multi-boutiques
  const [stores, setStores] = useState([]);
  // undefined = pas encore choisie · null = « Toutes les boutiques » (Admins) · id = une boutique
  const [currentStoreId, setCurrentStoreId] = useState(undefined);
  const multiStore = useFeature('multiStore');

  const loadStores = useCallback(async () => {
    const allStores = await window.api.stores.getAll();
    setStores(allStores);
    // Boutique par défaut au démarrage, ou si la boutique choisie n'est plus proposée
    // (supprimée, ou masquée après un passage à une licence sans multi-boutiques).
    const def = allStores.find(s => s.is_default) || allStores[0];
    setCurrentStoreId((cur) => {
      if (cur === null && allStores.length > 1) return null;
      if (cur && allStores.some(s => s.id === cur)) return cur;
      return def ? def.id : null;
    });
  }, []);

  // Rechargées aussi quand la licence change (ex. Entreprise → Pro).
  useEffect(() => { loadStores(); }, [loadStores, multiStore]);

  function handleStoreChange(storeId) {
    setCurrentStoreId(storeId);
  }

  const storeProps = { storeId: currentStoreId, stores, reloadStores: loadStores };

  const pages = {
    dashboard:  <DashboardPage  showToast={showToast} {...storeProps} />,
    products:   <ProductsPage   showToast={showToast} />,
    sales:      <SalesPage      showToast={showToast} {...storeProps} />,
    promotions: <PromotionsPage showToast={showToast} />,
    purchases:  <PurchasesPage  showToast={showToast} {...storeProps} />,
    returns:    <ReturnsPage    showToast={showToast} {...storeProps} />,
    clients:    <ClientsPage    showToast={showToast} />,
    suppliers:  <SuppliersPage  showToast={showToast} />,
    activity:   <ActivityLogPage showToast={showToast} />,
    users:      <UsersPage      showToast={showToast} />,
    exports:    <ExportsPage    showToast={showToast} />,
    reports:    <ReportsPage    showToast={showToast} />,
    settings:   <SettingsPage   showToast={showToast} stores={stores} reloadStores={loadStores} />,
  };

  function handleNavigate(p) {
    if (p === 'pos') { setPosMode(true); return; }
    setPage(p);
  }

  function openLicense() {
    setPage('settings');
    // La section Licence est dans Paramètres : on y amène directement.
    setTimeout(() => document.getElementById('settings-license')?.scrollIntoView({ behavior: 'smooth' }), 50);
  }

  // POS full-screen mode
  if (posMode) {
    return (
      <>
        <POSPage showToast={showToast} storeId={currentStoreId} onExit={() => setPosMode(false)} onLock={onLock} />
        {toast && <Toast key={toast.key} message={toast.message} type={toast.type} onClose={clearToast} />}
      </>
    );
  }

  return (
    <div className="app-layout">
      <Sidebar
        currentPage={page}
        onNavigate={handleNavigate}
        stores={stores}
        currentStoreId={currentStoreId}
        onStoreChange={handleStoreChange}
        onOpenLicense={openLicense}
        onLock={onLock}
      />
      <main className="main-content">
        <LicenseBanner onOpenLicense={openLicense} />
        {pages[page] || pages.dashboard}
      </main>
      {toast && <Toast key={toast.key} message={toast.message} type={toast.type} onClose={clearToast} />}
    </div>
  );
}

function AuthGate() {
  const { user, logout } = useAuth();
  const [lockMinutes, setLockMinutes] = useState(parseLockDelay(null));

  // Durée réglée dans Paramètres > Sécurité ; appliquée dès son enregistrement.
  useEffect(() => {
    window.api.settings.get(LOCK_DELAY_SETTING).then((v) => setLockMinutes(parseLockDelay(v)));
    const onChange = (e) => setLockMinutes(parseLockDelay(e.detail));
    window.addEventListener(LOCK_DELAY_EVENT, onChange);
    return () => window.removeEventListener(LOCK_DELAY_EVENT, onChange);
  }, []);

  const { locked, lockedManually, lockNow, unlock } = useInactivityLock(!!user, lockMinutes * 60 * 1000);

  // Ctrl+L : verrouiller tout de suite (ex. caissier qui s'absente).
  useEffect(() => {
    if (!user) return undefined;
    const onKey = (e) => {
      if (e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        lockNow();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [user, lockNow]);
  return (
    <>
      {locked && user && (
        <LockScreen currentUser={user} minutes={lockedManually ? null : lockMinutes} onUnlock={unlock} onSwitchUser={logout} />
      )}
      {/* inert désactive tout focus/clic/clavier sur l'app pendant le verrou */}
      <div {...(locked ? { inert: '' } : {})}>
        {user ? <AppLayout onLock={lockNow} /> : <LoginPage />}
      </div>
    </>
  );
}

// Vérification de la licence pendant l'utilisation : une licence limitée peut
// arriver à sa fin alors que le logiciel reste ouvert plusieurs jours.
const LICENSE_RECHECK_MS = 60 * 60 * 1000;

function AppRoot() {
  // phase: 'loading' | 'license' | 'expired' | 'clock' | 'cgu' | 'setup' | 'company' | 'ready'
  const [phase, setPhase] = useState('loading');
  const [license, setLicense] = useState(null);
  const [cguPrevious, setCguPrevious] = useState(null);

  const phaseForLicense = (status) => ({
    not_activated: 'license',
    invalid:       'license',
    expired:       'expired',
    clock_error:   'clock',
  }[status.state]);

  const checkAll = useCallback(async () => {
    const status = await window.api.license.getStatus();
    setLicense(status);
    if (!status.canAccess) { setPhase(phaseForLicense(status)); return; }
    // Les CGU sont redemandées dès que leur version change.
    const cguVersion = await window.api.settings.get('cgu_version');
    if (cguVersion !== CGU_VERSION) { setCguPrevious(cguVersion || null); setPhase('cgu'); return; }
    const needs = await window.api.setup.needsSetup();
    if (needs) { setPhase('setup'); return; }
    if (await window.api.company.needsProfile()) { setPhase('company'); return; }
    const company = await window.api.company.get();
    setCurrency(company.currency);
    setPhase('ready');
  }, []);

  const refreshLicense = useCallback(async () => {
    const status = await window.api.license.getStatus();
    setLicense(status);
    if (!status.canAccess) setPhase(phaseForLicense(status));
    return status;
  }, []);

  useEffect(() => { checkAll(); }, [checkAll]);

  useEffect(() => {
    if (phase !== 'ready') return undefined;
    const id = setInterval(refreshLicense, LICENSE_RECHECK_MS);
    return () => clearInterval(id);
  }, [phase, refreshLicense]);

  if (phase === 'loading') return <SplashScreen />;
  if (phase === 'license') return <LicenseActivationPage status={license} onActivated={checkAll} />;
  if (phase === 'expired') return <LicenseExpiredPage    status={license} onActivated={checkAll} />;
  if (phase === 'clock')   return <ClockErrorPage        status={license} onRetry={checkAll} />;
  if (phase === 'cgu')     return <CGUPage previousVersion={cguPrevious} onDone={checkAll} />;
  if (phase === 'setup')   return <SetupPage             onComplete={checkAll} />;
  if (phase === 'company') return <CompanySetupPage      onDone={checkAll} />;

  return (
    <LicenseProvider status={license} refresh={refreshLicense}>
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </LicenseProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppRoot />
    </ThemeProvider>
  );
}
