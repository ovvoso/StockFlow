import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { useInactivityLock } from './hooks/useInactivityLock';
import LockScreen from './pages/LockScreen';
import SplashScreen from './pages/SplashScreen';
import LicenseActivationPage from './pages/LicenseActivationPage';
import LicenseExpiredPage from './pages/LicenseExpiredPage';
import ClockErrorPage from './pages/ClockErrorPage';
import { LicenseProvider, useFeature, useIncludes } from './context/LicenseContext';
import RecoveryEmailBanner from './components/RecoveryEmailBanner';
import LicenseBanner from './components/license/LicenseBanner';
import CGUPage from './pages/CGUPage';
import { CGU_VERSION } from './data/cgu';
import SetupPage from './pages/SetupPage';
import CompanySetupPage from './pages/CompanySetupPage';
import RolePage from './pages/RolePage';
import PairingPage from './pages/PairingPage';
import LinkErrorPage from './pages/LinkErrorPage';
import ReinstallPage from './pages/ReinstallPage';
import { StationProvider, useStation } from './context/StationContext';
import { DataRefreshProvider } from './context/DataRefreshContext';
import { setCurrency } from './utils/money';
import { LOCK_DELAY_SETTING, LOCK_DELAY_EVENT, parseLockDelay } from './utils/lockDelay';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ProductsPage from './pages/ProductsPage';
import SalesPage from './pages/SalesPage';
import InventoryPage from './pages/InventoryPage';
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
import RegistersPage from './pages/RegistersPage';
import Sidebar, { NAV } from './components/Sidebar';
import Toast from './components/Toast';

// Caisse reliée : état de la liaison avec le Poste principal, et ventes faites hors
// ligne en attente d'envoi (electron/station/offline.js).
const LINK_CHECK_MS = 5 * 1000;

function useLinkStatus(active) {
  const [link, setLink] = useState({ online: true, pending: 0 });
  useEffect(() => {
    if (!active) return undefined;
    const check = () => window.api.station.linkStatus().then(setLink, () => {});
    check();
    const id = setInterval(check, LINK_CHECK_MS);
    return () => clearInterval(id);
  }, [active]);
  return link;
}

function AppLayout({ onLock }) {
  const { role, principal } = useStation();
  const { logout } = useAuth();
  const isLinkedRegister = role === 'register';
  const link = useLinkStatus(isLinkedRegister);
  // Perte ou retour de la connexion : bandeau de quelques secondes ; l'état reste
  // visible en permanence dans l'en-tête du Mode Caisse.
  const [linkNotice, setLinkNotice] = useState(null);
  const wasOnline = useRef(true);
  useEffect(() => {
    if (link.online === wasOnline.current) return undefined;
    wasOnline.current = link.online;
    setLinkNotice(link.online
      ? { ok: true, text: 'Connexion au Poste principal rétablie : les ventes faites hors ligne lui sont envoyées.' }
      : { ok: false, text: 'Poste principal injoignable : la caisse continue de vendre en autonomie.' });
    const id = setTimeout(() => setLinkNotice(null), 5000);
    return () => clearTimeout(id);
  }, [link.online]);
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
    inventory:  <InventoryPage  showToast={showToast} />,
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
    registers:  <RegistersPage  showToast={showToast} />,
    settings:   <SettingsPage   showToast={showToast} stores={stores} reloadStores={loadStores} />,
  };

  // Écran réservé à une licence qui ne l'inclut pas (ou plus) : retour au Dashboard.
  const includes = useIncludes();
  const allowed = (id) => includes(NAV.find((n) => n.id === id)?.feature);
  useEffect(() => {
    if (!allowed(page)) setPage('dashboard');
    if (posMode && !allowed('pos')) setPosMode(false);
  });

  // Navigation demandée par un écran (ex. Caisses → Journal filtré sur une caisse).
  useEffect(() => {
    const onNav = (e) => handleNavigate(e.detail);
    window.addEventListener('stockflow:navigate', onNav);
    return () => window.removeEventListener('stockflow:navigate', onNav);
  });

  function handleNavigate(p) {
    if (!allowed(p)) return;
    if (p === 'pos') { setPosMode(true); return; }
    setPage(p);
  }

  function openRecoveryEmail() {
    setPage('settings');
    setTimeout(() => document.getElementById('settings-recovery-email')?.scrollIntoView({ behavior: 'smooth' }), 50);
  }

  function openLicense() {
    setPage('settings');
    // La section Licence est dans Paramètres : on y amène directement.
    setTimeout(() => document.getElementById('settings-license')?.scrollIntoView({ behavior: 'smooth' }), 50);
  }

  // POS full-screen mode
  // Caisse reliée : uniquement le Mode Caisse ; la croix déconnecte le caissier.
  if (isLinkedRegister) {
    return (
      <>
        {linkNotice && (
          <div className={`link-banner ${linkNotice.ok ? 'link-banner--ok' : ''}`} role="status">{linkNotice.text}</div>
        )}
        <POSPage showToast={showToast} storeId={currentStoreId} onExit={logout} exitLabel="Se déconnecter (F10)" onLock={onLock} link={link} />
        {toast && <Toast key={toast.key} message={toast.message} type={toast.type} onClose={clearToast} />}
      </>
    );
  }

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
        <RecoveryEmailBanner onOpenSettings={openRecoveryEmail} />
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

  // Journal : verrouillage et déverrouillage de la session (ce poste ou une caisse).
  const wasLocked = useRef(false);
  useEffect(() => {
    if (!user || locked === wasLocked.current) return;
    wasLocked.current = locked;
    window.api.activity.session(locked ? 'lock' : 'unlock', user.username).catch(() => {});
  }, [locked, user]);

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
  // phase: 'loading' | 'role' | 'pairing' | 'link' | 'license' | 'expired' | 'clock'
  //        | 'cgu' | 'setup' | 'company' | 'ready'
  const [phase, setPhase] = useState('loading');
  const [license, setLicense] = useState(null);
  const [cguPrevious, setCguPrevious] = useState(null);
  const [station, setStation] = useState(null);
  const [linkError, setLinkError] = useState(null);
  const [installation, setInstallation] = useState(null);

  // Caisse reliée : erreurs de liaison avec le Poste principal (docs/adr/0003).
  const LINK_CODES = ['PRINCIPAL_UNREACHABLE', 'REGISTER_REVOKED', 'VERSION_MISMATCH', 'FEATURE_REQUIRED'];
  const linkCodeOf = (err) => LINK_CODES.find((c) => String(err?.message || err).includes(c)) || 'PRINCIPAL_UNREACHABLE';

  const phaseForLicense = (status) => ({
    not_activated: 'license',
    invalid:       'license',
    expired:       'expired',
    clock_error:   'clock',
  }[status.state]);

  const checkAll = useCallback(async () => {
    const st = await window.api.station.get();
    setStation(st);
    // Réinstallation manuelle d'une caisse : reprendre ou repartir de zéro (docs/adr/0005).
    const inst = await window.api.installation.info();
    if (inst.reinstallPrompt) { setInstallation(inst); setPhase('reinstall'); return; }
    if (!st.role) { setPhase('role'); return; }
    if (st.role === 'register') { await checkLinkedRegister(); return; }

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

  // Une Caisse reliée ne configure rien : licence, CGU, Super Admin et profil
  // entreprise sont ceux du Poste principal.
  async function checkLinkedRegister() {
    try {
      const status = await window.api.license.getStatus();
      setLicense(status);
      const ready = status.canAccess
        && (await window.api.settings.get('cgu_version')) === CGU_VERSION
        && !(await window.api.setup.needsSetup())
        && !(await window.api.company.needsProfile());
      if (!ready) { setLinkError('PRINCIPAL_NOT_READY'); setPhase('link'); return; }
      const company = await window.api.company.get();
      setCurrency(company.currency);
      setPhase('ready');
    } catch (err) {
      setLinkError(linkCodeOf(err));
      setPhase('link');
    }
  }

  const refreshLicense = useCallback(async () => {
    let status;
    try {
      status = await window.api.license.getStatus();
    } catch {
      return null; // Caisse reliée momentanément coupée : signalé par le bandeau du Mode Caisse.
    }
    setLicense(status);
    if (!status.canAccess) setPhase(phaseForLicense(status));
    return status;
  }, []);

  useEffect(() => { checkAll(); }, [checkAll]);

  // Caisse reliée : une erreur de liaison qui demande un écran dédié (version
  // différente → mise à jour automatique, caisse révoquée, licence) y bascule,
  // y compris depuis l'écran de connexion.
  useEffect(() => {
    if (station?.role !== 'register' || phase !== 'ready') return undefined;
    const SERIOUS = ['VERSION_MISMATCH', 'REGISTER_REVOKED', 'FEATURE_REQUIRED'];
    const onError = (msg) => {
      const code = SERIOUS.find((c) => String(msg).includes(c));
      if (code) { setLinkError(code); setPhase('link'); }
    };
    const check = () => window.api.license.getStatus().catch((err) => onError(err?.message));
    const onEvent = (e) => onError(e.detail);
    window.addEventListener('stockflow:link-error', onEvent);
    const id = setInterval(check, 10000);
    return () => { clearInterval(id); window.removeEventListener('stockflow:link-error', onEvent); };
  }, [station, phase]);

  useEffect(() => {
    if (phase !== 'ready') return undefined;
    const id = setInterval(refreshLicense, LICENSE_RECHECK_MS);
    return () => clearInterval(id);
  }, [phase, refreshLicense]);

  if (phase === 'loading') return <SplashScreen />;
  if (phase === 'reinstall') return <ReinstallPage installation={installation} onResume={checkAll} />;
  if (phase === 'role')    return <RolePage onChosen={checkAll} onChooseRegister={() => setPhase('pairing')} />;
  if (phase === 'pairing') return <PairingPage hostname={station?.hostname} onBack={() => setPhase('role')} />;
  if (phase === 'link')    return <LinkErrorPage code={linkError} principalName={station?.principal?.name} onRetry={checkAll} />;
  if (phase === 'license') return <LicenseActivationPage status={license} onActivated={checkAll} />;
  if (phase === 'expired') return <LicenseExpiredPage    status={license} onActivated={checkAll} />;
  if (phase === 'clock')   return <ClockErrorPage        status={license} onRetry={checkAll} />;
  if (phase === 'cgu')     return <CGUPage previousVersion={cguPrevious} onDone={checkAll} />;
  if (phase === 'setup')   return <SetupPage             onComplete={checkAll} />;
  if (phase === 'company') return <CompanySetupPage      onDone={checkAll} />;

  return (
    <StationProvider station={station}>
      <LicenseProvider status={license} refresh={refreshLicense}>
        <DataRefreshProvider>
          <AuthProvider>
            <AuthGate />
          </AuthProvider>
        </DataRefreshProvider>
      </LicenseProvider>
    </StationProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppRoot />
    </ThemeProvider>
  );
}
