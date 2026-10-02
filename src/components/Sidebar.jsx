import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import NotificationPanel from './NotificationPanel';
import {
  ScanBarcode, LayoutDashboard, Package, Receipt, BadgePercent, Truck, Undo2, Users, Factory,
  ScrollText, MonitorSmartphone, ClipboardCheck, UserCog, ChartColumn, Download, Settings, Sun, Moon, LogOut, Bell,
} from 'lucide-react';
import AppLogo from './AppLogo';
import { useIncludes } from '../context/LicenseContext';
import UpgradeModal, { TierBadge } from './license/UpgradeModal';
import { useDataRefresh } from '../context/DataRefreshContext';

// `feature` : fonctionnalité réservée (shared/features.js). Non incluse : visible pour
// les Admins avec sa couronne (un clic explique la licence à prendre), masquée pour
// les Utilisateurs.
export const NAV = [
  { id: 'pos',        label: 'Mode Caisse',     icon: ScanBarcode, min: 'user', accent: true, feature: 'posMode' },
  { id: 'dashboard',  label: 'Dashboard',       icon: LayoutDashboard, min: 'user' },
  { id: 'products',   label: 'Produits',        icon: Package, min: 'user' },
  { id: 'inventory',  label: 'Inventaire',      icon: ClipboardCheck, min: 'admin', feature: 'inventory' },
  { id: 'sales',      label: 'Ventes',          icon: Receipt, min: 'user' },
  { id: 'promotions', label: 'Promotions',      icon: BadgePercent, min: 'admin', feature: 'promotions' },
  { id: 'purchases',  label: 'Achats',          icon: Truck, min: 'user' },
  { id: 'returns',    label: 'Retours',         icon: Undo2, min: 'user' },
  { id: 'clients',    label: 'Clients',         icon: Users, min: 'user' },
  { id: 'suppliers',  label: 'Fournisseurs',    icon: Factory, min: 'user' },
  { id: 'activity',   label: 'Journal',          icon: ScrollText, min: 'admin', feature: 'activityLog' },
  { id: 'registers',  label: 'Caisses',         icon: MonitorSmartphone, min: 'admin', feature: 'linkedRegisters' },
  { id: 'users',      label: 'Utilisateurs',    icon: UserCog, min: 'admin' },
  { id: 'reports',    label: 'Rapports',        icon: ChartColumn, min: 'admin', feature: 'reports' },
  { id: 'exports',    label: 'Exports',         icon: Download, min: 'admin', feature: 'exports' },
  { id: 'settings',   label: 'Paramètres',      icon: Settings, min: 'admin' },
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
  const includes = useIncludes();
  const items = NAV.filter(n => level >= ROLE_LEVEL[n.min] && (includes(n.feature) || level >= ROLE_LEVEL.admin));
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
          aria-label="Notifications"
        >
          <Bell size={18} aria-hidden="true" />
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
          const included = includes(n.feature);
          return (
            <button key={n.id}
              className={`sidebar__link ${currentPage === n.id ? 'sidebar__link--active' : ''} ${n.accent && included ? 'sidebar__link--pos' : ''} ${included ? '' : 'sidebar__link--locked'}`}
              onClick={() => (included ? onNavigate(n.id) : setUpgradeFeature(n.feature))}>
              <span className="sidebar__link-icon"><n.icon size={18} strokeWidth={1.8} aria-hidden="true" /></span>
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
          {theme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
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
          <button className="sidebar__logout" onClick={logout} title="Déconnexion" aria-label="Déconnexion"><LogOut size={16} aria-hidden="true" /></button>
        </div>
      </div>
    </aside>
  );
}
