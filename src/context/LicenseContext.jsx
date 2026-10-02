import React, { createContext, useContext } from 'react';

// Statut de licence courant (voir electron/license/service.js > getStatus) et
// rafraîchissement après un renouvellement.
const LicenseContext = createContext(null);

export function LicenseProvider({ status, refresh, children }) {
  return (
    <LicenseContext.Provider value={{ status, refresh }}>
      {children}
    </LicenseContext.Provider>
  );
}

export function useLicense() {
  const ctx = useContext(LicenseContext);
  if (!ctx) throw new Error('useLicense doit être dans LicenseProvider');
  return ctx;
}

/** La licence inclut-elle cette fonctionnalité réservée (shared/features.js) ? */
export function useFeature(key) {
  const { status } = useLicense();
  return status?.license?.features?.[key] === true;
}

/** Fonction « inclus ? » pour plusieurs fonctionnalités (clé absente = incluse partout). */
export function useIncludes() {
  const { status } = useLicense();
  return (key) => !key || status?.license?.features?.[key] === true;
}
