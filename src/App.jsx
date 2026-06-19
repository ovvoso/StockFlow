import React, { useState, useEffect, useCallback } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import SetupPage from './pages/SetupPage';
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
import POSPage from './pages/POSPage';
import Sidebar from './components/Sidebar';
import Toast from './components/Toast';

function AppLayout() {
  const [page, setPage] = useState('dashboard');
  const [toast, setToast] = useState(null);
  const [posMode, setPosMode] = useState(false);
  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type, key: Date.now() });
  }, []);
  const clearToast = useCallback(() => setToast(null), []);

  // Multi-boutiques
  const [stores, setStores] = useState([]);
  const [currentStoreId, setCurrentStoreId] = useState(null);

  const loadStores = useCallback(async () => {
    const allStores = await window.api.stores.getAll();
    setStores(allStores);
    // Si aucune boutique sélectionnée, prendre la par défaut
    if (!currentStoreId && allStores.length > 0) {
      const def = allStores.find(s => s.is_default) || allStores[0];
      setCurrentStoreId(def.id);
    }
  }, []);

  useEffect(() => { loadStores(); }, [loadStores]);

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
    settings:   <SettingsPage   showToast={showToast} stores={stores} reloadStores={loadStores} />,
  };

  function handleNavigate(p) {
    if (p === 'pos') { setPosMode(true); return; }
    setPage(p);
  }

  // POS full-screen mode
  if (posMode) {
    return (
      <>
        <POSPage showToast={showToast} storeId={currentStoreId} onExit={() => setPosMode(false)} />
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
      />
      <main className="main-content">{pages[page] || pages.dashboard}</main>
      {toast && <Toast key={toast.key} message={toast.message} type={toast.type} onClose={clearToast} />}
    </div>
  );
}

function AuthGate() {
  const { user } = useAuth();
  return user ? <AppLayout /> : <LoginPage />;
}

function AppRoot() {
  const [checkingSetup, setCheckingSetup] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  useEffect(() => {
    window.api.setup.needsSetup().then(needs => {
      setNeedsSetup(needs);
      setCheckingSetup(false);
    });
  }, []);

  if (checkingSetup) {
    return (
      <div className="app-loader">
        <div className="loader-pulse" />
        <p>Chargement de StockFlow…</p>
      </div>
    );
  }

  if (needsSetup) {
    return <SetupPage onComplete={() => setNeedsSetup(false)} />;
  }

  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppRoot />
    </ThemeProvider>
  );
}
