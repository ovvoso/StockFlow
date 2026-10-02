import React from 'react';
import { Hourglass } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLicense } from '../../context/LicenseContext';
import { expiringText } from './licenseText';

// Alerte avant la fin d'une licence limitée. Jamais montrée aux Utilisateurs (caisse).
export default function LicenseBanner({ onOpenLicense }) {
  const { isAdmin, isSuperAdmin } = useAuth();
  const { status } = useLicense();

  if (!isAdmin || status?.expiry?.status !== 'expiring_soon') return null;

  return (
    <div className="lic-banner" role="status">
      <span className="lic-banner__icon"><Hourglass size={18} aria-hidden="true" /></span>
      <span className="lic-banner__text">
        {expiringText(status)}
        {!isSuperAdmin && ' Prévenez le Super Admin pour la renouveler.'}
      </span>
      {isSuperAdmin && (
        <button type="button" className="lic-banner__btn" onClick={onOpenLicense}>
          Renouveler
        </button>
      )}
    </div>
  );
}
