import { useState, useEffect, useRef, useCallback } from 'react';

const DEFAULT_DELAY = 20 * 60 * 1000; // 20 minutes

export function useInactivityLock(isLoggedIn, delayMs = DEFAULT_DELAY) {
  const [locked, setLocked] = useState(false);
  const timerRef = useRef(null);

  const resetTimer = useCallback(() => {
    if (!isLoggedIn || delayMs === null) return;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setLocked(true), delayMs);
  }, [isLoggedIn, delayMs]);

  const unlock = useCallback(() => {
    setLocked(false);
    resetTimer();
  }, [resetTimer]);

  useEffect(() => {
    if (!isLoggedIn) {
      clearTimeout(timerRef.current);
      setLocked(false);
      return;
    }
    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach(e => window.addEventListener(e, resetTimer, { passive: true }));
    resetTimer();
    return () => {
      events.forEach(e => window.removeEventListener(e, resetTimer));
      clearTimeout(timerRef.current);
    };
  }, [isLoggedIn, resetTimer]);

  return { locked, unlock };
}
