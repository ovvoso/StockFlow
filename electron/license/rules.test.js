const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { buildPayload } = require('./signature');
const { validateLicense, computeExpiry, checkClock } = require('./rules');

// Paire de clés de test : la vraie clé privée OVOSO n'existe que dans License Manager.
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const MACHINE = 'SF-AAAAAAAA-BBBBBBBB-CCCCCCCC';
const DAY = 24 * 60 * 60 * 1000;

function sign(data) {
  const s = crypto.createSign('SHA256');
  s.update(buildPayload(data));
  s.end();
  return { ...data, signature: s.sign(privateKey, 'base64') };
}

function license(overrides = {}) {
  return sign({
    license_id: 'OVS-STOC-TEST',
    product: 'stockflow',
    product_label: 'StockFlow',
    license_type: 'pro',
    licensed_to: 'Boutique Test',
    machine_id: MACHINE,
    issued_at: '2026-09-01T00:00:00.000Z',
    expires_at: null,
    ...overrides,
  });
}

const validate = (lic, machine = MACHINE) => validateLicense(lic, machine, { publicKey });

test('une licence StockFlow authentique pour ce poste est acceptée', () => {
  assert.deepEqual(validate(license()), { valid: true, type: 'pro' });
});

test('une licence modifiée après signature est refusée', () => {
  const lic = { ...license({ license_type: 'standard' }), license_type: 'entreprise' };
  assert.equal(validate(lic).reason, 'signature');
});

test('une licence sans signature est refusée', () => {
  const { signature, ...unsigned } = license();
  assert.equal(validate(unsigned).reason, 'signature');
});

test('une licence FacturePro authentique ne débloque pas StockFlow', () => {
  const lic = license({ product: 'facturepro', product_label: 'FacturePro' });
  assert.equal(validate(lic).reason, 'product');
});

test('un identifiant produit incohérent est refusé', () => {
  const lic = license({ product: 'stockflow', product_label: 'FacturePro' });
  assert.equal(validate(lic).reason, 'product');
});

test('une licence émise pour un autre poste est refusée avec les deux identifiants', () => {
  const r = validate(license(), 'SF-11111111-22222222-33333333');
  assert.equal(r.reason, 'machine_mismatch');
  assert.equal(r.expectedMachineId, MACHINE);
  assert.match(r.error, /SF-11111111-22222222-33333333/);
});

test('un type de licence inconnu est refusé', () => {
  assert.equal(validate(license({ license_type: 'platinum' })).reason, 'type');
});

test('l\'alias anglais "enterprise" est reconnu', () => {
  assert.equal(validate(license({ license_type: 'enterprise' })).type, 'entreprise');
});

test('une licence expirée reste authentique : l\'expiration est traitée à part', () => {
  const lic = license({ expires_at: '2020-01-01T00:00:00.000Z' });
  assert.equal(validate(lic).valid, true);
  assert.equal(computeExpiry(lic).status, 'expired');
});

test('licence payante sans date de fin : illimitée', () => {
  assert.deepEqual(computeExpiry(license()), { status: 'unlimited', expiresAt: null, daysLeft: null });
});

test('licence payante limitée : alerte seulement dans les 15 derniers jours', () => {
  const now = Date.parse('2026-10-01T00:00:00.000Z');
  const far = license({ expires_at: new Date(now + 30 * DAY).toISOString() });
  const near = license({ expires_at: new Date(now + 10 * DAY).toISOString() });
  assert.equal(computeExpiry(far, now).status, 'valid');
  assert.deepEqual(computeExpiry(near, now).status, 'expiring_soon');
  assert.equal(computeExpiry(near, now).daysLeft, 10);
});

test('essai sans date de fin : 7 jours après émission, signalé dès le premier jour', () => {
  const lic = license({ license_type: 'trial_simple', issued_at: '2026-10-01T00:00:00.000Z' });
  const r = computeExpiry(lic, Date.parse('2026-10-02T00:00:00.000Z'));
  assert.equal(r.expiresAt, '2026-10-08T00:00:00.000Z');
  assert.equal(r.status, 'expiring_soon');
  assert.equal(r.daysLeft, 6);
  assert.equal(computeExpiry(lic, Date.parse('2026-10-09T00:00:00.000Z')).status, 'expired');
});

test('essai Entreprise : 3 jours', () => {
  const lic = license({ license_type: 'trial_entreprise', issued_at: '2026-10-01T00:00:00.000Z' });
  assert.equal(computeExpiry(lic, Date.parse('2026-10-01T00:00:00.000Z')).expiresAt, '2026-10-04T00:00:00.000Z');
});

test('horloge : premier lancement et avance normale acceptés', () => {
  const now = Date.parse('2026-10-01T00:00:00.000Z');
  assert.deepEqual(checkClock(null, now), { ok: true, lastSeen: now });
  assert.deepEqual(checkClock(now, now + DAY), { ok: true, lastSeen: now + DAY });
});

test('horloge : un léger recul (fuseau horaire) est toléré', () => {
  const now = Date.parse('2026-10-01T00:00:00.000Z');
  assert.deepEqual(checkClock(now, now - 5 * 60 * 60 * 1000), { ok: true, lastSeen: now });
});

test('horloge : un recul de plus de 24 h bloque, puis se débloque quand la date est remise', () => {
  const now = Date.parse('2026-10-01T00:00:00.000Z');
  assert.deepEqual(checkClock(now, now - 3 * DAY), { ok: false, lastSeen: now });
  assert.equal(checkClock(now, now + 60 * 1000).ok, true);
});
