// Le tableau docs/licences-fonctionnalites.md et shared/features.js doivent concorder :
// le document est la référence lue par les humains et les IA, le code fait foi.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {
  FEATURES, TIERS, MAX_USERS, featuresFor, maxUsersFor, tierOf,
} = require('../../shared/features');

const doc = fs.readFileSync(path.join(__dirname, '../../docs/licences-fonctionnalites.md'), 'utf8');

function reservedRows() {
  const rows = {};
  for (const line of doc.split('\n')) {
    const m = line.match(/^\|\s*`(\w+)`\s*\|\s*([^|]+?)\s*\|\s*(\S+)\s*\|\s*(\S+)\s*\|\s*(\S+)\s*\|/);
    if (m) rows[m[1]] = { label: m[2], cells: [m[3], m[4], m[5]].map((c) => c === '✅') };
  }
  return rows;
}

test('chaque fonctionnalité réservée du code figure dans le tableau, avec les bons niveaux', () => {
  const rows = reservedRows();
  for (const [key, f] of Object.entries(FEATURES)) {
    assert.ok(rows[key], `« ${key} » manque dans docs/licences-fonctionnalites.md`);
    assert.equal(rows[key].label, f.label, `libellé de « ${key} » différent entre le code et le tableau`);
    const expected = TIERS.map((tier) => featuresFor(tier)[key]);
    assert.deepEqual(rows[key].cells, expected, `niveaux de « ${key} » différents entre le code et le tableau`);
  }
});

test('le tableau ne contient aucune fonctionnalité réservée absente du code', () => {
  for (const key of Object.keys(reservedRows())) {
    assert.ok(FEATURES[key], `« ${key} » est dans le tableau mais pas dans shared/features.js`);
  }
});

test('les limites d\'utilisateurs du tableau sont celles du code', () => {
  const line = doc.split('\n').find((l) => l.includes('Comptes utilisateurs maximum'));
  const cells = line.split('|').slice(2, 5).map((c) => c.trim());
  const fmt = (n) => (n === Infinity ? 'illimité' : String(n));
  assert.deepEqual(cells, TIERS.map((t) => fmt(MAX_USERS[t])));
});

test('un essai donne accès à tout le niveau qu\'il fait découvrir', () => {
  assert.equal(tierOf('trial_simple'), 'pro');
  assert.equal(tierOf('trial_entreprise'), 'entreprise');
  assert.deepEqual(featuresFor('trial_simple'), featuresFor('pro'));
  assert.equal(maxUsersFor('trial_entreprise'), Infinity);
});

test('Standard n\'a aucune fonctionnalité réservée, Entreprise les a toutes', () => {
  assert.ok(Object.values(featuresFor('standard')).every((v) => v === false));
  assert.ok(Object.values(featuresFor('entreprise')).every((v) => v === true));
});

test('chaque canal réservé du moteur désigne une fonctionnalité du tableau', () => {
  const { RESERVED } = require('./ipcGuard');
  for (const [channel, r] of Object.entries(RESERVED)) {
    assert.ok(FEATURES[r.feature], `${channel} → « ${r.feature} » inconnue de shared/features.js`);
  }
});

test('caisses reliées : le nombre de la licence, 2 par défaut, aucune hors Entreprise', () => {
  const { maxLinkedRegistersFor, DEFAULT_MAX_LINKED_REGISTERS } = require('../../shared/features');
  assert.equal(maxLinkedRegistersFor('entreprise', { max_registers: 5 }), 5);
  assert.equal(maxLinkedRegistersFor('entreprise', {}), DEFAULT_MAX_LINKED_REGISTERS);
  assert.equal(maxLinkedRegistersFor('trial_entreprise', { max_registers: 3 }), 3);
  assert.equal(maxLinkedRegistersFor('pro', { max_registers: 5 }), 0);
  assert.equal(maxLinkedRegistersFor('entreprise', { max_registers: 'beaucoup' }), DEFAULT_MAX_LINKED_REGISTERS);
});
