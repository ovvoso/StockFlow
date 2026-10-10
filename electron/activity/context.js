/**
 * Contexte d'une action en cours, pour le Journal : depuis quel poste (Poste
 * principal ou Caisse reliée), par quel utilisateur, en ligne ou hors ligne.
 *
 * Le garde de licence (ipcGuard) ouvre ce contexte autour de chaque action ; le
 * Journal le lit au moment d'écrire. Les modules métier n'ont rien à transmettre.
 */
const { AsyncLocalStorage } = require('async_hooks');

const storage = new AsyncLocalStorage();
let localUser = null; // utilisateur connecté sur ce poste (interface locale)

/** Contexte d'une action reçue : event.stationRegister = Caisse reliée à l'origine. */
function contextFor(channel, event) {
  return {
    register: event?.stationRegister || null,
    user: event?.stationUser || (event?.stationRegister ? null : localUser),
    origin: channel.endsWith('Offline') ? 'offline' : 'online',
  };
}

function runInContext(ctx, fn) {
  return storage.run(ctx, fn);
}

function currentContext() {
  return storage.getStore() || { register: null, user: localUser, origin: 'online' };
}

function setLocalUser(username) {
  localUser = username || null;
}

module.exports = { contextFor, runInContext, currentContext, setLocalUser };
