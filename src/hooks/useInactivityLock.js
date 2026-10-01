import { useState, useEffect, useRef, useCallback } from 'react';

const DEFAULT_DELAY = 20 * 60 * 1000; // 20 minutes
const CHECK_EVERY_MS = 5000;
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart'];

/**
 * Verrou d'inactivité.
 *
 * On mémorise l'heure de la dernière activité et on la compare à l'horloge,
 * plutôt que de compter avec un setTimeout : un minuteur s'arrête pendant la
 * mise en veille du PC et est ralenti quand la fenêtre est cachée, ce qui
 * laissait une session ouverte après une pause prolongée.
 */
export function useInactivityLock(isLoggedIn, delayMs = DEFAULT_DELAY) {
  const [locked, setLocked] = useState(false);
  const [manual, setManual] = useState(false);
  const lastActivityRef = useRef(Date.now());
  const lockedRef = useRef(false);

  const check = useCallback(() => {
    if (lockedRef.current) return;
    if (Date.now() - lastActivityRef.current >= delayMs) {
      lockedRef.current = true;
      setManual(false);
      setLocked(true);
    }
  }, [delayMs]);

  /** Verrouillage immédiat (bouton cadenas, Ctrl+L). */
  const lockNow = useCallback(() => {
    lockedRef.current = true;
    setManual(true);
    setLocked(true);
  }, []);

  const unlock = useCallback(() => {
    lastActivityRef.current = Date.now();
    lockedRef.current = false;
    setLocked(false);
  }, []);

  useEffect(() => {
    if (!isLoggedIn) {
      lockedRef.current = false;
      setLocked(false);
      return undefined;
    }

    // Une activité arrivée après le délai (ex. souris bougée au réveil du PC) verrouille
    // au lieu de relancer le compteur. Pendant le verrou, seul le déverrouillage compte.
    const onActivity = () => {
      check();
      if (!lockedRef.current) lastActivityRef.current = Date.now();
    };
    // Retour de veille ou fenêtre de nouveau visible : vérifier avant toute interaction.
    const onWake = () => check();

    lastActivityRef.current = Date.now();
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true, capture: true }));
    window.addEventListener('focus', onWake);
    document.addEventListener('visibilitychange', onWake);
    const interval = setInterval(check, CHECK_EVERY_MS);

    return () => {
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, onActivity, { capture: true }));
      window.removeEventListener('focus', onWake);
      document.removeEventListener('visibilitychange', onWake);
      clearInterval(interval);
    };
  }, [isLoggedIn, check]);

  return { locked, lockedManually: manual, lockNow, unlock };
}
