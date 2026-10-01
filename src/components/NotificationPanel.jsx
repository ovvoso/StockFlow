import React, { useState, useEffect, useCallback, useRef } from 'react';

export default function NotificationPanel({ isOpen, onClose, onCountChange }) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const panelRef = useRef();

  const load = useCallback(async () => {
    const result = await window.api.notifications.getAll({});
    setNotifications(result.notifications || []);
    setUnreadCount(result.unreadCount || 0);
    if (onCountChange) onCountChange(result.unreadCount || 0);
  }, [onCountChange]);

  // Charger au montage et quand le panneau s'ouvre
  useEffect(() => { load(); }, [load, isOpen]);

  // Polling toutes les 30 secondes
  useEffect(() => {
    const interval = setInterval(load, 30000);
    return () => clearInterval(interval);
  }, [load]);

  // Fermer si clic en dehors
  useEffect(() => {
    if (!isOpen) return;
    function handleClick(e) {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        onClose();
      }
    }
    // Petit délai pour ne pas fermer immédiatement au clic d'ouverture
    const t = setTimeout(() => document.addEventListener('mousedown', handleClick), 100);
    return () => { clearTimeout(t); document.removeEventListener('mousedown', handleClick); };
  }, [isOpen, onClose]);

  async function handleMarkRead(id) {
    await window.api.notifications.markRead(id);
    load();
  }

  async function handleMarkAllRead() {
    await window.api.notifications.markAllRead();
    load();
  }

  async function handleDismiss(id) {
    await window.api.notifications.dismiss(id);
    load();
  }

  async function handleClearRead() {
    await window.api.notifications.clearRead();
    load();
  }

  function formatTime(dt) {
    const d = new Date(dt);
    const now = new Date();
    const diffMs = now - d;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "À l'instant";
    if (diffMins < 60) return `Il y a ${diffMins} min`;
    if (diffHours < 24) return `Il y a ${diffHours}h`;
    if (diffDays < 7) return `Il y a ${diffDays}j`;
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
  }

  function getIcon(type) {
    if (type === 'out_of_stock') return { icon: '✕', cls: 'notif-icon--danger' };
    if (type === 'low_stock') return { icon: '▼', cls: 'notif-icon--warning' };
    if (type === 'stock_mismatch') return { icon: '!', cls: 'notif-icon--danger' };
    if (type === 'update_pending') return { icon: '⟳', cls: 'notif-icon--info' };
    return { icon: 'ℹ', cls: 'notif-icon--info' };
  }

  if (!isOpen) return null;

  const hasRead = notifications.some(n => n.read);

  return (
    <div className="notif-panel" ref={panelRef}>
      <div className="notif-panel__header">
        <h3 className="notif-panel__title">
          Notifications
          {unreadCount > 0 && <span className="notif-panel__badge">{unreadCount}</span>}
        </h3>
        <div className="notif-panel__actions">
          {unreadCount > 0 && (
            <button className="notif-panel__action" onClick={handleMarkAllRead}>
              Tout marquer comme lu
            </button>
          )}
          {hasRead && (
            <button className="notif-panel__action" onClick={handleClearRead}>
              Effacer les lues
            </button>
          )}
        </div>
      </div>

      <div className="notif-panel__list">
        {notifications.length === 0 ? (
          <div className="notif-panel__empty">
            <span className="notif-panel__empty-icon">✓</span>
            <p>Aucune notification</p>
            <p className="notif-panel__empty-sub">Tous les stocks sont bons</p>
          </div>
        ) : (
          notifications.map(n => {
            const { icon, cls } = getIcon(n.type);
            return (
              <div key={n.id} className={`notif-item ${n.read ? 'notif-item--read' : ''}`}>
                <div className={`notif-item__icon ${cls}`}>{icon}</div>
                <div className="notif-item__body" onClick={() => !n.read && handleMarkRead(n.id)}>
                  <div className="notif-item__title">{n.title}</div>
                  <div className="notif-item__message">{n.message}</div>
                  {n.current_qty !== null && n.current_qty !== undefined && (
                    <div className="notif-item__stock">
                      Stock actuel : <strong>{n.current_qty}</strong>
                      {n.alert_threshold !== undefined && <span className="muted"> / seuil: {n.alert_threshold}</span>}
                    </div>
                  )}
                  <div className="notif-item__time">{formatTime(n.created_at)}</div>
                </div>
                <button className="notif-item__dismiss" onClick={() => handleDismiss(n.id)} title="Supprimer">
                  ✕
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
