import React from 'react';
import Modal from './Modal';

export default function ConfirmModal({ isOpen, message, onConfirm, onCancel, confirmLabel = 'Confirmer', danger = true }) {
  return (
    <Modal isOpen={isOpen} onClose={onCancel} title="Confirmation" width="400px">
      <p style={{ marginBottom: 24, color: 'var(--text-2)', lineHeight: 1.6, fontSize: 15 }}>{message}</p>
      <div className="modal-form__actions">
        <button className="btn btn--ghost" onClick={onCancel}>Annuler</button>
        <button
          className="btn btn--primary"
          style={danger ? { background: 'var(--danger)', color: '#fff' } : {}}
          onClick={onConfirm}
          autoFocus
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
