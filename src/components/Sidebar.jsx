import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import NotificationPanel from './NotificationPanel';
import AppLogo from './AppLogo';
import { useLicense } from '../context/LicenseContext';
import UpgradeModal, { TierBadge } from './license/UpgradeModal';
import { useDataRefresh } from '../context/DataRefreshContext';

const NAV = [
  { id: 'pos',        label: 'Mode Caisse',     icon: '▣', min: 'user', accent: true },
  { id: 'dashboard',  label: 'Dashboard',       icon: '⬡', min: 'user' },
  { id: 'products',   label: 'Produits',        icon: '⬢', min: 'user' },
  { id: 'sales',      label: 'Ventes',          icon: '◇', min: 'user' },
  { id: 'promotions', label: 'Promotions',      icon: '★', min: 'admin', feature: 'promotions' },
  { id: 'purchases',  label: 'Achats',          icon: '▽', min: 'user' },
  { id: 'returns',    label: 'Retours',         icon: '↩', min: 'user' },
  { id: 'clients',    label: 'Clients',         icon: '○', min: 'user' },
  { id: 'suppliers',  label: 'Fournisseurs',    icon: '□', min: 'user' },
  { id: 'activity',   label: 'Journal',          icon: '▤', min: 'admin', feature: 'activityLog' },
  { id: 'registers',  label: 'Caisses',         icon: '⧉', min: 'admin', feature: 'linkedRegisters' },
  { id: 'users',      label: 'Utilisateurs',    icon: '◎', min: 'admin' },
  { id: 'reports',    label: 'Rapports',        icon: '▦', min: 'admin', feature: 'reports' },
  { id: 'exports',    label: 'Exports',         icon: '↓', min: 'admin', feature: 'exports' },
  { id: 'settings',   label: 'Paramètres',      icon: '⚙', min: 'admin' },
];

const ROLE_LEVEL = { user: 1, admin: 2, superadmin: 3 };

export function LockIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

export default function Sidebar({ currentPage, onNavigate, stores, currentStoreId, onStoreChange, onOpenLicense, onLock }) {
  const { user, logout, isSuperAdmin, isAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const level = ROLE_LEVEL[user?.role] || 0;
  const items = NAV.filter(n => level >= ROLE_LEVEL[n.min]);
  // Fonctionnalités non incluses : visibles avec leur badge (entrées réservées aux Admins).
  const { status: licenseStatus } = useLicense();
  const isIncluded = (n) => !n.feature || licenseStatus?.license?.features?.[n.feature] === true;
  const [upgradeFeature, setUpgradeFeature] = useState(null);

  const roleBadge = isSuperAdmin ? 'Super Admin' : isAdmin ? 'Admin' : 'Utilisateur';
  const roleClass = isSuperAdmin ? 'role--super' : isAdmin ? 'role--admin' : 'role--user';

  // Notifications
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifCount, setNotifCount] = useState(0);

  const updateCount = useCallback(async () => {
    try {
      const result = await window.api.notifications.getAll({ unreadOnly: true, limit: 1 });
      setNotifCount(result.unreadCount || 0);
    } catch {}
  }, []);

  useDataRefresh(updateCount);

  useEffect(() => {
    updateCount();
    const interval = setInterval(updateCount, 30000);
    return () => clearInterval(interval);
  }, [updateCount]);

  return (
    <aside className="sidebar">
      <div className="sidebar__brand">
        <AppLogo size={34} className="sidebar__logo" />
        <span className="sidebar__title">StockFlow</span>
        <button
          className={`sidebar__notif-btn ${notifCount > 0 ? 'sidebar__notif-btn--active' : ''}`}
          onClick={() => setNotifOpen(!notifOpen)}
          title="Notifications"
        >
          ◆
          {notifCount > 0 && <span className="sidebar__notif-badge">{notifCount > 99 ? '99+' : notifCount}</span>}
        </button>
      </div>

      <NotificationPanel
        isOpen={notifOpen}
        onClose={() => setNotifOpen(false)}
        onCountChange={setNotifCount}
      />

      {/* Sélecteur de boutique */}
      {stores && stores.length > 1 && (
        <div className="sidebar__store-select">
          <select
            value={currentStoreId || ''}
            onChange={e => onStoreChange && onStoreChange(e.target.value ? Number(e.target.value) : null)}
            className="store-selector"
          >
            {isAdmin && <option value="">Toutes les boutiques</option>}
            {stores.map(s => (
              <option key={s.id} value={s.id}>
                {s.name}{s.is_default ? ' ●' : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      <nav className="sidebar__nav">
        {items.map(n => {
          const included = isIncluded(n);
          return (
            <button key={n.id}
              className={`sidebar__link ${currentPage === n.id ? 'sidebar__link--active' : ''} ${n.accent ? 'sidebar__link--pos' : ''} ${included ? '' : 'sidebar__link--locked'}`}
              onClick={() => (included ? onNavigate(n.id) : setUpgradeFeature(n.feature))}>
              <span className="sidebar__link-icon">{n.icon}</span>
              <span>{n.label}</span>
              {!included && <TierBadge featureKey={n.feature} />}
            </button>
          );
        })}
      </nav>
      {upgradeFeature && (
        <UpgradeModal
          featureKey={upgradeFeature}
          onClose={() => setUpgradeFeature(null)}
          onOpenLicense={isSuperAdmin ? onOpenLicense : null}
        />
      )}

      <div className="sidebar__footer">
        <button className="sidebar__theme-btn" onClick={toggleTheme}>
          {theme === 'dark' ? '☀' : '☾'}
          <span>{theme === 'dark' ? 'Mode clair' : 'Mode sombre'}</span>
        </button>
        <div className="sidebar__user">
          <div className="sidebar__user-info">
            <span className="sidebar__user-name">{user?.username}</span>
            <span className={`sidebar__user-role ${roleClass}`}>{roleBadge}</span>
          </div>
          <button className="sidebar__session-btn" onClick={onLock} title="Verrouiller (Ctrl+L)" aria-label="Verrouiller la session">
            <LockIcon />
          </button>
          <button className="sidebar__logout" onClick={logout} title="Déconnexion">⏻</button>
        </div>
      </div>
    </aside>
  );
}
