// Durée du verrou d'inactivité, réglée dans Paramètres > Sécurité (une seule pour le poste).
export const LOCK_DELAY_OPTIONS = [5, 10, 20, 30, 60];
export const DEFAULT_LOCK_DELAY = 20;
export const LOCK_DELAY_SETTING = 'lock_delay_minutes';
export const LOCK_DELAY_EVENT = 'stockflow:lock-delay-changed';

export function parseLockDelay(value) {
  const n = Number(value);
  return LOCK_DELAY_OPTIONS.includes(n) ? n : DEFAULT_LOCK_DELAY;
}
