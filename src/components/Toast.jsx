import React, { useEffect } from 'react';
export default function Toast({ message, type, onClose }) {
  useEffect(() => { const t = setTimeout(onClose, 3500); return () => clearTimeout(t); }, [onClose]);
  if (!message) return null;
  return (
    <div className={`toast toast--${type || 'info'}`}>
      <span className="toast__icon">{type === 'success' ? '✓' : type === 'error' ? '✕' : 'ℹ'}</span>
      <span className="toast__text">{message}</span>
      <button className="toast__close" onClick={onClose}>✕</button>
    </div>
  );
}
