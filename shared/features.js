// Fonctionnalités par type de licence — SOURCE DE VÉRITÉ.
// Le tableau lisible est docs/licences-fonctionnalites.md ; un test
// (electron/license/features.test.js) vérifie que les deux concordent.
//
// Seules les fonctionnalités réservées à certaines licences figurent ici :
// tout ce qui n'est pas listé est inclus dans toutes les licences.

const FEATURES = {
  posMode:     { label: 'Mode Caisse : encaissement plein écran, moyens de paiement', minTier: 'pro' },
  inventory:   { label: 'Inventaire physique par scan',            minTier: 'pro' },
  reports:     { label: 'Rapports (jour, mois, année)',            minTier: 'pro' },
  exports:     { label: 'Exports CSV, Excel et PDF',               minTier: 'pro' },
  promotions:  { label: 'Promotions',                              minTier: 'pro' },
  activityLog: { label: "Journal d'activité (par poste, détail, « à surveiller »)",                      minTier: 'pro' },
  driveBackup: { label: 'Sauvegarde Google Drive',                 minTier: 'pro' },
  multiStore:  { label: 'Multi-boutiques',                         minTier: 'entreprise' },
  linkedRegisters: { label: 'Caisses reliées à un Poste principal', minTier: 'entreprise' },
  cashSessions: { label: 'Argent en caisse : fond de caisse, espèces, clôture, ticket Z', minTier: 'entreprise' },
};

const TIERS = ['standard', 'pro', 'entreprise'];

const TIER_LABELS = { standard: 'Standard', pro: 'Pro', entreprise: 'Entreprise' };

// Caisses reliées : nombre inscrit dans la licence (champ signé max_registers,
// saisi dans License Manager) ; valeur appliquée aux licences qui n'en portent pas.
const DEFAULT_MAX_LINKED_REGISTERS = 2;

function maxLinkedRegistersFor(licenseType, license = {}) {
  if (!featuresFor(licenseType).linkedRegisters) return 0;
  const n = Number(license.max_registers);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_MAX_LINKED_REGISTERS;
}

// Nombre maximum de comptes utilisateurs (Infinity = illimité).
const MAX_USERS = { standard: 3, pro: 10, entreprise: Infinity };

// Un essai donne accès à tout le niveau qu'il fait découvrir.
const TIER_OF_TYPE = {
  trial_simple: 'pro',
  trial_entreprise: 'entreprise',
  standard: 'standard',
  pro: 'pro',
  entreprise: 'entreprise',
};

function tierOf(licenseType) {
  return TIER_OF_TYPE[licenseType] || 'standard';
}

/** { reports: true, multiStore: false, … } pour un type de licence. */
function featuresFor(licenseType) {
  const rank = TIERS.indexOf(tierOf(licenseType));
  const out = {};
  for (const [key, f] of Object.entries(FEATURES)) out[key] = rank >= TIERS.indexOf(f.minTier);
  return out;
}

function maxUsersFor(licenseType) {
  return MAX_USERS[tierOf(licenseType)];
}

module.exports = {
  FEATURES, TIERS, TIER_LABELS, MAX_USERS, TIER_OF_TYPE, DEFAULT_MAX_LINKED_REGISTERS,
  tierOf, featuresFor, maxUsersFor, maxLinkedRegistersFor,
};
