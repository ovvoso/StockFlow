import React from 'react';

// Interrupteur marche / arrêt (réglage appliqué dès qu'on le bascule).
export default function Switch({ checked, onChange, label, hint, disabled = false }) {
  return (
    <label className={`switch-row ${disabled ? 'switch-row--disabled' : ''}`}>
      <span className="switch-row__text">
        <span className="switch-row__label">{label}</span>
        {hint && <span className="switch-row__hint">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={`switch ${checked ? 'switch--on' : ''}`}
        onClick={() => !disabled && onChange(!checked)}
        disabled={disabled}
      >
        <span className="switch__thumb" />
      </button>
    </label>
  );
}
