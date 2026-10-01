const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeBarcode } = require('./barcode');

test('chiffres tapés en AZERTY par un scanner QWERTY : remis en chiffres', () => {
  assert.equal(normalizeBarcode('&é"\'(-è_çà'), '1234567890');
  assert.equal(normalizeBarcode('(àààà1'), '500001');
});

test('code déjà correct ou alphanumérique : inchangé, espaces retirés', () => {
  assert.equal(normalizeBarcode(' 3017620422003 \r'), '3017620422003');
  assert.equal(normalizeBarcode('PRD-001'), 'PRD-001');
  assert.equal(normalizeBarcode(''), '');
  assert.equal(normalizeBarcode(null), '');
});
