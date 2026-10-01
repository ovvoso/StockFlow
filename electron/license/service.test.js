const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { buildPayload } = require('./signature');
const { getMachineId } = require('./machine');
const { createLicenseService } = require('./service');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-10-01T12:00:00.000Z');

function licenseText(overrides = {}) {
  const data = {
    license_id: 'OVS-STOC-TEST',
    product: 'stockflow',
    product_label: 'StockFlow',
    license_type: 'standard',
    licensed_to: 'Boutique Test',
    machine_id: getMachineId(),
    issued_at: '2026-09-01T00:00:00.000Z',
    expires_at: null,
    ...overrides,
  };
  const s = crypto.createSign('SHA256');
  s.update(buildPayload(data));
  s.end();
  return JSON.stringify({ ...data, signature: s.sign(privateKey, 'base64') });
}

function makeService() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-license-'));
  const settings = {};
  const service = createLicenseService({
    userDataDir: dir,
    getSetting: (k) => settings[k] ?? null,
    setSetting: (k, v) => { settings[k] = v; },
    publicKey,
  });
  return { service, dir, settings };
}

test('sans licence : non activé, accès refusé, identifiant machine fourni', () => {
  const { service } = makeService();
  const s = service.getStatus(NOW);
  assert.equal(s.state, 'not_activated');
  assert.equal(s.canAccess, false);
  assert.match(s.machineId, /^SF-[0-9A-F]{8}-[0-9A-F]{8}-[0-9A-F]{8}$/);
});

test('activation puis accès, et la licence survit à un redémarrage', () => {
  const { service, dir, settings } = makeService();
  const r = service.activate(licenseText(), NOW);
  assert.equal(r.success, true);
  assert.equal(r.status.state, 'active');
  assert.equal(r.status.license.typeLabel, 'Standard');

  const again = createLicenseService({
    userDataDir: dir, getSetting: (k) => settings[k] ?? null, setSetting: () => {}, publicKey,
  });
  assert.equal(again.getStatus(NOW + 1000).canAccess, true);
});

test('un fichier d\'état modifié à la main pour changer de type est rejeté', () => {
  const { service, dir } = makeService();
  service.activate(licenseText(), NOW);
  const p = path.join(dir, 'license-state.json');
  const state = JSON.parse(fs.readFileSync(p, 'utf8'));
  state.license.license_type = 'entreprise';
  fs.writeFileSync(p, JSON.stringify(state));
  assert.equal(service.getStatus(NOW).state, 'invalid');
});

test('une licence déjà expirée n\'est pas importée et ne remplace pas la licence en place', () => {
  const { service } = makeService();
  service.activate(licenseText(), NOW);
  const r = service.activate(licenseText({ license_type: 'pro', expires_at: '2026-09-15T00:00:00.000Z' }), NOW);
  assert.equal(r.success, false);
  assert.match(r.error, /expiré/);
  assert.equal(service.getStatus(NOW).license.type, 'standard');
});

test('renouvellement : une nouvelle licence remplace l\'ancienne', () => {
  const { service } = makeService();
  service.activate(licenseText(), NOW);
  service.activate(licenseText({ license_type: 'pro' }), NOW);
  assert.equal(service.getStatus(NOW).license.type, 'pro');
});

test('une licence limitée arrivée à sa date de fin bloque l\'accès', () => {
  const { service } = makeService();
  service.activate(licenseText({ expires_at: new Date(NOW + 5 * DAY).toISOString() }), NOW);
  assert.equal(service.getStatus(NOW).expiry.status, 'expiring_soon');
  const s = service.getStatus(NOW + 6 * DAY);
  assert.equal(s.state, 'expired');
  assert.equal(s.canAccess, false);
  assert.equal(s.license.type, 'standard');
});

test('reculer l\'horloge de plus de 24 h bloque, même si le fichier d\'état est effacé', () => {
  const { service, dir } = makeService();
  service.activate(licenseText(), NOW);
  service.getStatus(NOW + 10 * DAY);
  fs.rmSync(path.join(dir, 'license-state.json'));
  service.activate(licenseText(), NOW + 10 * DAY);

  const s = service.getStatus(NOW + 2 * DAY);
  assert.equal(s.state, 'clock_error');
  assert.equal(s.canAccess, false);
  assert.equal(service.activate(licenseText(), NOW + 2 * DAY).success, false);
  assert.equal(service.getStatus(NOW + 10 * DAY).state, 'active');
});

test('un texte qui n\'est pas du JSON donne un message clair', () => {
  const { service } = makeService();
  const r = service.activate('XXXX-XXXX-XXXX', NOW);
  assert.equal(r.success, false);
  assert.match(r.error, /illisible/);
});
