/**
 * Ce qu'une Caisse reliée a le droit de demander au Poste principal (docs/adr/0003).
 * Liste fermée : toute action absente est refusée.
 */

// Actions de caisse : ouverture, connexion du caissier, Mode Caisse, ticket.
const REGISTER_CHANNELS = new Set([
  'license:getStatus',
  'settings:get',
  'setup:needsSetup',
  'company:get',
  'company:needsProfile',
  'register:get',
  'auth:login',
  'auth:verifyPassword',
  'activity:session',
  'products:getAll',
  'products:getByBarcode',
  'products:getChanges',
  'categories:getAll',
  'promotions:getActive',
  'promotions:getForProduct',
  'clients:getAll',
  'stores:getAll',
  'stores:getDefault',
  'sales:create',
  'sales:createOffline',
  'receipt:data',
  'station:dataVersion',
  'cash:status',
  'cash:open',
  'cash:movement',
  'cash:close',
  'cash:openOffline',
  'cash:movementOffline',
  'cash:closeOffline',
]);

// Réglages lisibles par une caisse. Jamais : jetons Google Drive, réglages de licence…
const READABLE_SETTINGS = new Set([
  'cgu_version',
  'cgu_accepted_at',
  'lock_delay_minutes',
  'tva_enabled',
  'tva_rate',
  'register_ask_client',
  'sell_beyond_stock',
]);

function isAllowed(channel, args = []) {
  if (!REGISTER_CHANNELS.has(channel)) return false;
  if (channel === 'settings:get') return READABLE_SETTINGS.has(args[0]);
  return true;
}

/**
 * Essais de mot de passe : après 5 échecs en 5 minutes depuis une caisse,
 * blocage de 2 minutes.
 */
function createLoginLimiter({ maxFailures = 5, windowMs = 5 * 60 * 1000, blockMs = 2 * 60 * 1000 } = {}) {
  const state = new Map(); // clé → { failures: number[], blockedUntil }
  return {
    check(key, now = Date.now()) {
      const s = state.get(key);
      if (s?.blockedUntil > now) return { ok: false, retryInSec: Math.ceil((s.blockedUntil - now) / 1000) };
      return { ok: true };
    },
    record(key, success, now = Date.now()) {
      if (success) { state.delete(key); return; }
      const s = state.get(key) || { failures: [], blockedUntil: 0 };
      s.failures = s.failures.filter((t) => now - t < windowMs).concat(now);
      if (s.failures.length >= maxFailures) { s.blockedUntil = now + blockMs; s.failures = []; }
      state.set(key, s);
    },
  };
}

module.exports = { REGISTER_CHANNELS, READABLE_SETTINGS, isAllowed, createLoginLimiter };
