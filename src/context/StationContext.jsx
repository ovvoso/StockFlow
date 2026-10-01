import React, { createContext, useContext } from 'react';

// Rôle du poste (CONTEXT.md) : 'single' | 'principal' | 'register', et pour une
// Caisse reliée, son identité et son Poste principal.
const StationContext = createContext({ role: 'single' });

export function StationProvider({ station, children }) {
  return <StationContext.Provider value={station || { role: 'single' }}>{children}</StationContext.Provider>;
}

export function useStation() {
  return useContext(StationContext);
}
