/**
 * Enveloppe ipcMain : contrôle de la licence côté moteur.
 *
 * - Sans licence valide, les canaux métier refusent de répondre.
 * - Une fonctionnalité réservée (shared/features.js) est refusée si la licence
 *   ne l'inclut pas — ou neutralisée en douceur quand l'écran qui l'appelle est
 *   commun à toutes les licences (ex. la caisse demande les promotions actives).
 *
 * L'écran de licence et les badges ne font qu'afficher : c'est ici que ça se joue,
 * pour qu'un appel direct (console, script) ne contourne rien.
 */

// Canaux utilisables sans licence : la licence elle-même, le choix du rôle du poste
// (premier écran d'une installation neuve), la lecture du thème
// (chargé avant tout écran) et la sauvegarde des données proposée sur l'écran
// « licence expirée ».
const OPEN_CHANNELS = new Set(['settings:get', 'backup:save', 'backup:info', 'station:setRole']);

// Canal → fonctionnalité réservée. `fallback` : réponse neutre au lieu d'un refus,
// pour les données conservées mais inactives après un passage à une licence inférieure.
const RESERVED = {
  'reports:daily':        { feature: 'reports' },
  'reports:monthly':      { feature: 'reports' },
  'reports:annual':       { feature: 'reports' },
  'pdf:products':         { feature: 'exports' },
  'pdf:clients':          { feature: 'exports' },
  'pdf:sales':            { feature: 'exports' },
  'pdf:purchases':        { feature: 'exports' },
  'promotions:getAll':    { feature: 'promotions' },
  'promotions:create':    { feature: 'promotions' },
  'promotions:update':    { feature: 'promotions' },
  'promotions:delete':    { feature: 'promotions' },
  'promotions:toggle':    { feature: 'promotions' },
  'promotions:getActive':     { feature: 'promotions', fallback: () => [] },
  'promotions:getForProduct': { feature: 'promotions', fallback: () => null },
  'inventory:getOpen':    { feature: 'inventory', fallback: () => null },
  'inventory:get':        { feature: 'inventory' },
  'inventory:list':       { feature: 'inventory' },
  'inventory:start':      { feature: 'inventory' },
  'inventory:count':      { feature: 'inventory' },
  'inventory:removeLine': { feature: 'inventory' },
  'inventory:validate':   { feature: 'inventory' },
  'inventory:cancel':     { feature: 'inventory' },
  'activity:getLog':      { feature: 'activityLog' },
  'activity:getStats':    { feature: 'activityLog' },
  'activity:detail':      { feature: 'activityLog' },
  'activity:export':      { feature: 'exports' },
  // Argent en caisse (Entreprise). Le Mode Caisse demande l'état de la session à
  // l'ouverture : réponse neutre, sans session, pour les autres licences.
  'cash:status':          { feature: 'cashSessions', fallback: () => ({ session: null, lastFloat: 0, unavailable: true }) },
  'cash:open':            { feature: 'cashSessions' },
  'cash:movement':        { feature: 'cashSessions' },
  'cash:close':           { feature: 'cashSessions' },
  'cash:openOffline':     { feature: 'cashSessions' },
  'cash:movementOffline': { feature: 'cashSessions' },
  'cash:closeOffline':    { feature: 'cashSessions' },
  'cash:listSessions':    { feature: 'cashSessions' },
  'receipt:printZ':       { feature: 'cashSessions' },
  'drive:status':         { feature: 'driveBackup', fallback: () => ({ connected: false, unavailable: true }) },
  'drive:connect':        { feature: 'driveBackup' },
  'drive:disconnect':     { feature: 'driveBackup' },
  'drive:upload':         { feature: 'driveBackup' },
  'drive:list':           { feature: 'driveBackup' },
  'drive:restore':        { feature: 'driveBackup' },
  'drive:quota':          { feature: 'driveBackup' },
  'drive:setAutoBackup':  { feature: 'driveBackup' },
  'stores:create':        { feature: 'multiStore' },
  'stores:setDefault':    { feature: 'multiStore' },
  // Les boutiques secondaires restent en base mais ne sont plus proposées…
  'stores:getAll':        { feature: 'multiStore', filter: (stores) => stores.filter((s) => s.is_default) },
  // …et une opération qui en viserait une est rattachée à la boutique principale.
  'sales:create':         { feature: 'multiStore', toDefaultStore: true },
  'sales:createOffline':  { feature: 'multiStore', toDefaultStore: true },
  'purchases:create':     { feature: 'multiStore', toDefaultStore: true },
  'returns:create':       { feature: 'multiStore', toDefaultStore: true },
};

const STATUS_TTL_MS = 60 * 1000;
const { contextFor, runInContext } = require('../activity/context');

// Actions qui modifient les données : après leur succès, les écrans ouverts
// (ce poste et les Caisses reliées) sont prévenus pour se mettre à jour.
const MUTATION = /^(create|update|delete|toggle|set|save|restore|clear|seed|import|cancel|revoke|reactivate|rename|mark|setup|activate|open|close|movement|start|count|validate|remove)/i;
function isMutation(channel) {
  const action = channel.split(':')[1] || '';
  return MUTATION.test(action) && channel !== 'station:setCurrentUser';
}

function createGuardedIpc(ipcMain, licenseService, { getDefaultStoreId = () => null, onMutation = () => {} } = {}) {
  let cached = null;
  let cachedAt = 0;

  function status() {
    const now = Date.now();
    if (!cached || now - cachedAt > STATUS_TTL_MS) {
      cached = licenseService.getStatus(now);
      cachedAt = now;
    }
    return cached;
  }

  // Toutes les actions enregistrées, déjà enveloppées par les contrôles de licence :
  // le Poste principal les exécute aussi pour le compte d'une Caisse reliée.
  const registry = new Map();

  function hasFeature(key) {
    return status().license?.features?.[key] === true;
  }

  return {
    handle(channel, handler) {
      // Chaque action s'exécute dans son contexte (poste, utilisateur) : le Journal le lit.
      const fn = (event, ...args) => runInContext(contextFor(channel, event), () => handler(event, ...args));
      // Signale les modifications réussies (voir MUTATION).
      const notifying = isMutation(channel)
        ? async (event, ...args) => {
          const result = await fn(event, ...args);
          // Le thème est un choix d'affichage propre au poste : rien à recharger.
          const display = channel === 'settings:set' && args[0] === 'theme';
          if (result?.success !== false && !display) onMutation(channel, event);
          return result;
        }
        : fn;
      if (channel.startsWith('license:') || OPEN_CHANNELS.has(channel)) {
        registry.set(channel, notifying);
        ipcMain.handle(channel, notifying);
        return;
      }
      const reserved = RESERVED[channel];
      const guarded = async (event, ...args) => {
        if (!status().canAccess) throw new Error('LICENSE_REQUIRED');
        if (reserved && !hasFeature(reserved.feature)) {
          if (reserved.filter) return reserved.filter(await notifying(event, ...args));
          if (reserved.toDefaultStore) {
            const [data, ...rest] = args;
            return notifying(event, { ...data, store_id: getDefaultStoreId() }, ...rest);
          }
          if (reserved.fallback) return reserved.fallback();
          throw new Error(`FEATURE_REQUIRED:${reserved.feature}`);
        }
        return notifying(event, ...args);
      };
      registry.set(channel, guarded);
      ipcMain.handle(channel, guarded);
    },
    /** Exécute une action enregistrée (utilisé pour les Caisses reliées). */
    invoke(channel, event, ...args) {
      const fn = registry.get(channel);
      if (!fn) throw new Error(`Action inconnue : ${channel}`);
      return fn(event, ...args);
    },
    status,
    hasFeature,
    /** À appeler après une activation : le statut change immédiatement. */
    invalidate() { cached = null; },
  };
}

module.exports = { createGuardedIpc, RESERVED, isMutation };
