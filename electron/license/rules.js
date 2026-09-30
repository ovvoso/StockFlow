/**
 * Règles de licence StockFlow — fonctions pures, sans Electron ni disque,
 * pour être testées isolément (electron/license/rules.test.js).
 *
 * Vocabulaire : voir CONTEXT.md (Licence, Essai, Licence limitée, Licence expirée,
 * Date incohérente).
 */

const { verifySignature } = require('./signature');

const PRODUCT_ID = 'stockflow';
const DAY_MS = 24 * 60 * 60 * 1000;

const LICENSE_TYPES = {
  trial_simple:     { label: 'Essai',            trial: true,  defaultDays: 7 },
  trial_entreprise: { label: 'Essai Entreprise', trial: true,  defaultDays: 3 },
  standard:         { label: 'Standard',         trial: false, defaultDays: null },
  pro:              { label: 'Pro',              trial: false, defaultDays: null },
  entreprise:       { label: 'Entreprise',       trial: false, defaultDays: null },
};

// Alias acceptés à la lecture (anciens fichiers ou orthographe anglaise).
const TYPE_ALIASES = { trial: 'trial_simple', enterprise: 'entreprise' };

// Délai d'alerte avant la fin d'une licence payante limitée.
const PAID_WARNING_DAYS = 15;
// Recul d'horloge toléré (changement de fuseau, resynchronisation) avant blocage.
const CLOCK_TOLERANCE_MS = DAY_MS;

function normalizeType(type) {
  const t = String(type || '').trim().toLowerCase();
  return TYPE_ALIASES[t] || t;
}

/**
 * Valide une licence pour ce poste. L'expiration n'est PAS contrôlée ici :
 * une licence expirée reste une licence authentique (voir computeExpiry).
 *
 * Ordre volontaire : la signature d'abord, pour ne jamais afficher au client
 * un contenu (ex. identifiant machine) venant d'un fichier non authentique.
 *
 * @returns {{ valid: true, type: string } | { valid: false, reason: string, error: string, expectedMachineId?: string }}
 */
function validateLicense(license, machineId, { publicKey } = {}) {
  if (!license || typeof license !== 'object' || Array.isArray(license)) {
    return fail('format', 'Fichier de licence invalide.');
  }
  if (!license.signature) {
    return fail('signature', 'Cette licence n\'est pas signée par OVOSO TECH.');
  }
  if (!verifySignature(license, publicKey)) {
    return fail('signature', 'Cette licence a été modifiée ou n\'a pas été émise par OVOSO TECH.');
  }

  // Tous les identifiants de produit renseignés doivent désigner StockFlow :
  // la clé est partagée avec FacturePro (docs/adr/0001).
  const productIds = [license.product, license.product_label, license.app_name]
    .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
    .map((v) => String(v).trim().toLowerCase());
  if (productIds.length === 0 || productIds.some((id) => id !== PRODUCT_ID)) {
    return fail('product', 'Cette licence n\'est pas une licence StockFlow.');
  }

  for (const field of ['machine_id', 'license_type', 'licensed_to', 'issued_at']) {
    if (!license[field]) return fail('format', `Licence incomplète (champ manquant : ${field}).`);
  }

  const type = normalizeType(license.license_type);
  if (!LICENSE_TYPES[type]) {
    return fail('type', 'Type de licence inconnu.');
  }

  if (String(license.machine_id).trim() !== machineId) {
    return {
      valid: false,
      reason: 'machine_mismatch',
      error: `Cette licence a été émise pour un autre poste (${String(license.machine_id).trim()}). `
        + `Contactez OVOSO TECH avec l'identifiant de ce poste : ${machineId}.`,
      expectedMachineId: String(license.machine_id).trim(),
    };
  }

  return { valid: true, type };
}

function fail(reason, error) {
  return { valid: false, reason, error };
}

/**
 * Date de fin d'une licence : expires_at si présent, sinon issued_at + durée par
 * défaut du type (essais). null = illimitée. Les deux champs sont signés.
 */
function computeExpiresAt(license) {
  if (license.expires_at) {
    const t = new Date(license.expires_at).getTime();
    return Number.isNaN(t) ? null : new Date(t).toISOString();
  }
  const def = LICENSE_TYPES[normalizeType(license.license_type)];
  if (!def || !def.defaultDays) return null;
  const issued = new Date(license.issued_at).getTime();
  if (Number.isNaN(issued)) return null;
  return new Date(issued + def.defaultDays * DAY_MS).toISOString();
}

/**
 * @returns {{ status: 'unlimited'|'valid'|'expiring_soon'|'expired', expiresAt: string|null, daysLeft: number|null }}
 *
 * Alerte : un essai est toujours signalé (7 jours, c'est court) ; une licence payante
 * limitée l'est dans les PAID_WARNING_DAYS derniers jours.
 */
function computeExpiry(license, now = Date.now()) {
  const expiresAt = computeExpiresAt(license);
  if (!expiresAt) return { status: 'unlimited', expiresAt: null, daysLeft: null };

  const remaining = new Date(expiresAt).getTime() - now;
  if (remaining <= 0) return { status: 'expired', expiresAt, daysLeft: 0 };

  const daysLeft = Math.ceil(remaining / DAY_MS);
  const isTrial = LICENSE_TYPES[normalizeType(license.license_type)]?.trial === true;
  const warn = isTrial || daysLeft <= PAID_WARNING_DAYS;
  return { status: warn ? 'expiring_soon' : 'valid', expiresAt, daysLeft };
}

/**
 * Détecte un recul de l'horloge du poste.
 * @param {number|null} lastSeen - date la plus récente déjà vue (ms)
 * @returns {{ ok: boolean, lastSeen: number }} lastSeen à mémoriser
 */
function checkClock(lastSeen, now = Date.now()) {
  if (!Number.isFinite(lastSeen) || lastSeen <= 0) return { ok: true, lastSeen: now };
  if (now < lastSeen - CLOCK_TOLERANCE_MS) return { ok: false, lastSeen };
  return { ok: true, lastSeen: Math.max(lastSeen, now) };
}

module.exports = {
  PRODUCT_ID,
  LICENSE_TYPES,
  PAID_WARNING_DAYS,
  normalizeType,
  validateLicense,
  computeExpiresAt,
  computeExpiry,
  checkClock,
};
