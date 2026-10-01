/**
 * Service de licence StockFlow : état stocké, statut calculé, activation.
 *
 * L'état vit dans license-state.json (userData), hors de la base : vider ou restaurer
 * la base ne touche pas à la licence. Ce fichier est modifiable à la main, donc il ne
 * fait jamais foi : seule la licence signée qu'il contient est lue, et revalidée.
 */

const fs = require('fs');
const path = require('path');
const { getMachineId } = require('./machine');
const {
  LICENSE_TYPES, normalizeType, validateLicense, computeExpiry, checkClock,
} = require('./rules');
const { tierOf, featuresFor, maxUsersFor, maxLinkedRegistersFor } = require('../../shared/features');

const STATE_FILE = 'license-state.json';
const LAST_SEEN_SETTING = 'license_last_seen';
const SAVE_INTERVAL_MS = 60 * 60 * 1000;

function createLicenseService({ userDataDir, getSetting, setSetting, publicKey }) {
  const statePath = path.join(userDataDir, STATE_FILE);

  function readState() {
    try {
      return JSON.parse(fs.readFileSync(statePath, 'utf8')) || {};
    } catch {
      return {};
    }
  }

  function writeState(state) {
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(statePath, JSON.stringify(state, null, 2), 'utf8');
  }

  /**
   * Date la plus récente vue, conservée à deux endroits (fichier d'état et base) :
   * effacer l'un ne suffit pas à remettre le compteur à zéro.
   */
  function readLastSeen(state) {
    const fromDb = Number(getSetting(LAST_SEEN_SETTING)) || 0;
    const fromFile = Number(state.last_seen_at) || 0;
    return Math.max(fromDb, fromFile) || null;
  }

  function saveLastSeen(state, lastSeen) {
    writeState({ ...state, last_seen_at: lastSeen });
    setSetting(LAST_SEEN_SETTING, String(lastSeen));
  }

  function describe(license, type) {
    const def = LICENSE_TYPES[type];
    return {
      id: license.license_id || null,
      type,
      tier: tierOf(type),
      features: featuresFor(type),
      maxUsers: maxUsersFor(type),
      maxLinkedRegisters: maxLinkedRegistersFor(type, license),
      typeLabel: def.label,
      isTrial: def.trial,
      licensedTo: license.licensed_to,
      company: license.company || null,
      issuedAt: license.issued_at,
    };
  }

  function getStatus(now = Date.now()) {
    const machineId = getMachineId();
    const state = readState();

    const previous = readLastSeen(state);
    const clock = checkClock(previous, now);
    // Écriture au plus une fois par heure : largement assez fin face à la tolérance de 24 h.
    if (clock.ok && (!previous || clock.lastSeen - previous >= SAVE_INTERVAL_MS)) {
      saveLastSeen(state, clock.lastSeen);
    }
    if (!clock.ok) {
      return {
        state: 'clock_error',
        canAccess: false,
        machineId,
        lastSeenAt: new Date(clock.lastSeen).toISOString(),
      };
    }

    if (!state.license) {
      return { state: 'not_activated', canAccess: false, machineId };
    }

    const validation = validateLicense(state.license, machineId, { publicKey });
    if (!validation.valid) {
      return { state: 'invalid', canAccess: false, machineId, error: validation.error };
    }

    const expiry = computeExpiry(state.license, now);
    const license = { ...describe(state.license, validation.type), activatedAt: state.activated_at || null };
    if (expiry.status === 'expired') {
      return { state: 'expired', canAccess: false, machineId, license, expiry };
    }
    return { state: 'active', canAccess: true, machineId, license, expiry };
  }

  /**
   * Active ou renouvelle à partir du texte d'un fichier de licence.
   * La nouvelle licence remplace l'ancienne seulement si elle est valide et non expirée.
   */
  function activate(text, now = Date.now()) {
    let license;
    try {
      license = JSON.parse(String(text || '').trim());
    } catch {
      return { success: false, error: 'Ce texte n\'est pas une licence StockFlow (format illisible).' };
    }

    const current = getStatus(now);
    if (current.state === 'clock_error') {
      return { success: false, error: 'La date de l\'ordinateur est incorrecte. Corrigez-la avant d\'importer une licence.' };
    }

    const validation = validateLicense(license, getMachineId(), { publicKey });
    if (!validation.valid) return { success: false, error: validation.error, reason: validation.reason };

    const expiry = computeExpiry(license, now);
    if (expiry.status === 'expired') {
      const date = new Date(expiry.expiresAt).toLocaleDateString('fr-FR');
      return { success: false, error: `Cette licence a expiré le ${date}. Demandez une nouvelle licence à OVOSO TECH.` };
    }

    const state = readState();
    writeState({ ...state, license, activated_at: new Date(now).toISOString() });
    return { success: true, status: getStatus(now) };
  }

  /** Mode développement uniquement : rejouer l'activation. */
  function resetForTesting() {
    const state = readState();
    const { license, activated_at, ...rest } = state;
    writeState(rest);
  }

  return { getStatus, activate, resetForTesting, getMachineId, normalizeType };
}

module.exports = { createLicenseService };
