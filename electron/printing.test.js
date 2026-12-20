const test = require('node:test');
const assert = require('node:assert/strict');
const { realPrinters, pickPrinter, printerProblem } = require('./printing');

const PDF = { name: 'Microsoft Print to PDF', isDefault: true };
const ONENOTE = { name: 'OneNote (Desktop)' };
const EPSON = { name: 'EPSON TM-T20III' };
const HP = { name: 'HP LaserJet', isDefault: true };

test('les imprimantes virtuelles ne reçoivent jamais de ticket', () => {
  assert.deepEqual(realPrinters([PDF, ONENOTE, EPSON]), [EPSON]);
  assert.equal(pickPrinter([PDF, ONENOTE]).code, 'NO_PRINTER');
});

test('sans choix : imprimante par défaut, ou la seule vraie imprimante', () => {
  assert.equal(pickPrinter([EPSON, HP]).printer, HP);
  assert.equal(pickPrinter([PDF, EPSON]).printer, EPSON);
  assert.equal(pickPrinter([EPSON, { name: 'Xprinter XP-80' }]).code, 'NO_PRINTER', 'plusieurs : on demande');
});

test('imprimante choisie : jamais remplacée par une autre si elle manque', () => {
  assert.equal(pickPrinter([EPSON, HP], 'EPSON TM-T20III').printer, EPSON);
  assert.equal(pickPrinter([HP], 'EPSON TM-T20III').code, 'PRINTER_MISSING');
});

test('problème signalé par Windows', () => {
  assert.equal(printerProblem({ status: 0 }), null);
  assert.match(printerProblem({ status: 0x10 }), /papier/);
  assert.match(printerProblem({ status: 0x80 }), /éteinte/);
});
