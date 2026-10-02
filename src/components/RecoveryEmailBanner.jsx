import React, { useEffect, useState } from 'react';
import { MailWarning } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useDataRefresh } from '../context/DataRefreshContext';

// Super Admin sans adresse e-mail (installation antérieure) : sans elle, un mot de
// passe oublié ne peut pas être réinitialisé.
export default function RecoveryEmailBanner({ onOpenSettings }) {
  const { user, isSuperAdmin } = useAuth();
  const [missing, setMissing] = useState(false);

  const check = () => {
    if (isSuperAdmin) window.api.auth.getEmail(user.id).then((r) => setMissing(!r?.email)).catch(() => {});
  };
  useEffect(check, [isSuperAdmin, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useDataRefresh(check);

  if (!missing) return null;
  return (
    <div className="lic-banner" role="status">
      <span className="lic-banner__icon"><MailWarning size={18} aria-hidden="true" /></span>
      <span className="lic-banner__text">
        Ajoutez une adresse e-mail : en cas d'oubli du mot de passe, vous pourrez le réinitialiser vous-même.
      </span>
      <button type="button" className="lic-banner__btn" onClick={onOpenSettings}>Ajouter</button>
    </div>
  );
}
