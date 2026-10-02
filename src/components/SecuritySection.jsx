import React, { useState, useEffect } from 'react';
import {
  LOCK_DELAY_OPTIONS, LOCK_DELAY_SETTING, LOCK_DELAY_EVENT, parseLockDelay,
} from '../utils/lockDelay';
import RecoveryEmailCard from './RecoveryEmailCard';
import { useAuth } from '../context/AuthContext';

// Paramètres > Sécurité (Super Admin et Admins) : durée du verrou d'inactivité du poste.
export default function SecuritySection({ showToast }) {
  const [minutes, setMinutes] = useState(null);
  const { isSuperAdmin } = useAuth();

  useEffect(() => {
    window.api.settings.get(LOCK_DELAY_SETTING).then((v) => setMinutes(parseLockDelay(v)));
  }, []);

  async function choose(value) {
    setMinutes(value);
    await window.api.settings.set(LOCK_DELAY_SETTING, String(value));
    window.dispatchEvent(new CustomEvent(LOCK_DELAY_EVENT, { detail: value }));
    showToast(`Verrouillage après ${value} minutes d'inactivité`, 'success');
  }

  if (minutes === null) return null;

  return (
    <>
      <div className="settings-section" style={{ marginTop: 32 }}>
        <h2 className="settings-section__title">Sécurité</h2>
        <p className="settings-desc">
          La session se verrouille après cette durée sans activité. L'utilisateur retape alors
          son mot de passe, ou un autre utilisateur prend la main avec « Changer d'utilisateur ».
        </p>
      </div>
      <div className="card settings-section">
        <h3 className="card__title">Verrouillage automatique</h3>
        <div className="lock-delay" role="radiogroup" aria-label="Durée avant verrouillage">
          {LOCK_DELAY_OPTIONS.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={minutes === m}
              className={`lock-delay__opt ${minutes === m ? 'lock-delay__opt--active' : ''}`}
              onClick={() => choose(m)}
            >
              {m} min
            </button>
          ))}
        </div>
      </div>
      {isSuperAdmin && <RecoveryEmailCard showToast={showToast} />}
    </>
  );
}
