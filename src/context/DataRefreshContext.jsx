import React, { createContext, useContext, useEffect, useRef } from 'react';
import { useStation } from './StationContext';

// Temps réel : les écrans ouverts se rechargent dès qu'une donnée change, que la
// modification vienne de ce poste ou d'une Caisse reliée (docs/adr/0003).
const REGISTER_POLL_MS = 4000;
const DEBOUNCE_MS = 400;

const DataRefreshContext = createContext(null);

export function DataRefreshProvider({ children }) {
  const { role } = useStation();
  const listeners = useRef(new Set());

  useEffect(() => {
    const notify = () => listeners.current.forEach((cb) => cb());

    // Poste unique / principal : le moteur local prévient directement.
    if (role !== 'register') return window.api.onDataChanged(notify);

    // Caisse reliée : on compare la version des données du Poste principal.
    let last = null;
    const id = setInterval(async () => {
      try {
        const v = await window.api.station.dataVersion();
        if (last !== null && v !== last) notify();
        last = v;
      } catch { /* Poste principal momentanément injoignable : signalé ailleurs */ }
    }, REGISTER_POLL_MS);
    return () => clearInterval(id);
  }, [role]);

  return <DataRefreshContext.Provider value={listeners}>{children}</DataRefreshContext.Provider>;
}

/** Rappelle `reload` (regroupé) à chaque changement des données. */
export function useDataRefresh(reload) {
  const listeners = useContext(DataRefreshContext);
  const latest = useRef(reload);
  latest.current = reload;

  useEffect(() => {
    if (!listeners) return undefined;
    let timer = null;
    const cb = () => {
      clearTimeout(timer);
      timer = setTimeout(() => latest.current?.(), DEBOUNCE_MS);
    };
    listeners.current.add(cb);
    return () => { clearTimeout(timer); listeners.current.delete(cb); };
  }, [listeners]);
}
