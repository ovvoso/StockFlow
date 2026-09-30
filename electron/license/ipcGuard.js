/**
 * Enveloppe ipcMain : les canaux métier refusent de répondre sans licence valide.
 *
 * L'écran de licence ne bloque que l'interface ; ce garde bloque le moteur lui-même,
 * pour qu'un appel direct (console, script) ne contourne pas la licence.
 */

// Canaux utilisables sans licence : la licence elle-même, la lecture du thème
// (chargé avant tout écran) et la sauvegarde des données proposée sur l'écran
// « licence expirée ».
const OPEN_CHANNELS = new Set(['settings:get', 'backup:save', 'backup:info']);

const STATUS_TTL_MS = 60 * 1000;

function createGuardedIpc(ipcMain, licenseService) {
  let cached = null;
  let cachedAt = 0;

  function hasAccess() {
    const now = Date.now();
    if (!cached || now - cachedAt > STATUS_TTL_MS) {
      cached = licenseService.getStatus(now).canAccess;
      cachedAt = now;
    }
    return cached;
  }

  return {
    handle(channel, fn) {
      if (channel.startsWith('license:') || OPEN_CHANNELS.has(channel)) {
        ipcMain.handle(channel, fn);
        return;
      }
      ipcMain.handle(channel, (event, ...args) => {
        if (!hasAccess()) throw new Error('LICENSE_REQUIRED');
        return fn(event, ...args);
      });
    },
    /** À appeler après une activation : le statut change immédiatement. */
    invalidate() { cached = null; },
  };
}

module.exports = { createGuardedIpc };
