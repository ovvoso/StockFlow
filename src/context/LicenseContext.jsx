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
