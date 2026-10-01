// Profil entreprise (voir CONTEXT.md) : identité unique de l'entité commerciale,
// distincte des Boutiques (points de vente, table stores).
const { queryOne, run } = require('./db');
const { getSetting, setSetting } = require('./settings');
const { getDefaultStore, updateStore } = require('./stores');
const { CURRENCIES, DEFAULT_CURRENCY } = require('../../shared/currency');

const FIELDS = {
  name:            'company_name',
  phone:           'company_phone',
  address:         'company_address',
  email:           'company_email',
  taxId:           'company_tax_id',
  rccm:            'company_rccm',
  logo:            'company_logo',
  receiptShowLogo: 'receipt_show_logo',
  receiptThanks:   'receipt_thanks',
  currency:        'currency',
};

/** La devise ne change plus dès la première vente : les montants passés deviendraient faux. */
function isCurrencyLocked() {
  return (queryOne('SELECT COUNT(*) AS c FROM sales')?.c || 0) > 0;
}

function getCompany() {
  const c = {};
  for (const [field, key] of Object.entries(FIELDS)) c[field] = getSetting(key) || '';
  c.currency = CURRENCIES[c.currency] ? c.currency : DEFAULT_CURRENCY;
  c.receiptShowLogo = c.receiptShowLogo === '1';
  c.currencyLocked = isCurrencyLocked();
  return c;
}

function needsCompanyProfile() {
  return !getSetting(FIELDS.name);
}

function saveCompany(data) {
  const name = String(data.name || '').trim();
  if (!name) return { success: false, error: 'Le nom de l\'entreprise est obligatoire.' };

  for (const field of ['phone', 'address', 'email', 'taxId', 'rccm', 'receiptThanks']) {
    if (data[field] !== undefined) setSetting(FIELDS[field], String(data[field]).trim());
  }
  setSetting(FIELDS.name, name);
  if (data.receiptShowLogo !== undefined) setSetting(FIELDS.receiptShowLogo, data.receiptShowLogo ? '1' : '0');

  if (data.currency !== undefined && data.currency !== getCompany().currency) {
    if (!CURRENCIES[data.currency]) return { success: false, error: 'Devise inconnue.' };
    if (isCurrencyLocked()) {
      return { success: false, error: 'La devise ne peut plus être changée : des ventes sont déjà enregistrées.' };
    }
    setSetting(FIELDS.currency, data.currency);
  }
  return { success: true, company: getCompany() };
}

/**
 * Profil saisi à l'installation : l'adresse et le téléphone servent aussi
 * à la Boutique principale, encore vierge à ce stade.
 */
function setupCompany(data) {
  const r = saveCompany(data);
  if (!r.success) return r;
  const store = getDefaultStore();
  if (store) {
    const patch = {};
    if (!store.address && data.address) patch.address = String(data.address).trim();
    if (!store.phone && data.phone) patch.phone = String(data.phone).trim();
    if (Object.keys(patch).length) updateStore(store.id, patch);
  }
  return r;
}

function setCompanyLogo(dataUrl) {
  setSetting(FIELDS.logo, dataUrl || '');
  return { success: true, company: getCompany() };
}

/** Mode développement : rejouer l'étape Profil entreprise de l'installation. */
function resetCompanyForTesting() {
  run('DELETE FROM settings WHERE key = ?', [FIELDS.name]);
}

/**
 * Migration : avant le Profil entreprise, l'identité était stockée sous des clés
 * « store_* » (infos boutique) et la devise implicite était le franc CFA.
 */
function migrateLegacyStoreInfo() {
  if (getSetting(FIELDS.name) || !getSetting('store_name')) return;
  const map = { store_name: 'name', store_address: 'address', store_phone: 'phone', store_thanks: 'receiptThanks' };
  for (const [legacy, field] of Object.entries(map)) {
    const v = getSetting(legacy);
    if (v) setSetting(FIELDS[field], v);
  }
  if (!getSetting(FIELDS.currency)) setSetting(FIELDS.currency, 'XOF');
}

module.exports = {
  getCompany, needsCompanyProfile, saveCompany, setupCompany, setCompanyLogo,
  resetCompanyForTesting, migrateLegacyStoreInfo, isCurrencyLocked,
};
