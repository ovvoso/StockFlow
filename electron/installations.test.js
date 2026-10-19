const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createInstallations, ROOT } = require('./installations');

function caisse(dir, extra = {}) {
  fs.mkdirSync(path.join(dir, 'offline'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'station.json'), JSON.stringify({ role: 'register', register: { code: 'C2' }, principal: { name: 'Boutique Sow' }, ...extra }));
  fs.writeFileSync(path.join(dir, 'offline', 'outbox.json'), JSON.stringify([{ uid: 'a' }]));
}

test('installation existante : son dossier d\'origine devient la première installation, sans rien déplacer', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-inst-'));
  fs.writeFileSync(path.join(base, 'stockflow.db'), 'base');
  const inst = createInstallations(base);
  assert.equal(inst.activeId(), ROOT);
  assert.equal(inst.activeDir(), base);
  assert.equal(inst.current().hasDatabase, true);
});

test('une caisse repart de zéro une seule fois ; l\'ancienne caisse reste intacte', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-inst-'));
  caisse(base);
  const inst = createInstallations(base);
  assert.deepEqual([inst.current().role, inst.current().registerCode, inst.current().pendingSales], ['register', 'C2', 1]);
  assert.equal(inst.canStartFresh(), true);

  const id = inst.startFresh();
  assert.equal(inst.activeId(), id);
  assert.equal(fs.readdirSync(inst.activeDir()).length, 0, 'nouvelle installation vide : aucun mélange');
  assert.equal(inst.previous()[0].principalName, 'Boutique Sow', 'ancienne caisse gardée');
  assert.ok(fs.existsSync(path.join(base, 'station.json')));

  // Devenue Poste principal : plus de nouveau départ en libre-service.
  fs.writeFileSync(path.join(inst.activeDir(), 'station.json'), JSON.stringify({ role: 'principal' }));
  assert.equal(inst.canStartFresh(), false);
  assert.throws(() => inst.startFresh(), /START_FRESH_NOT_ALLOWED/);
});

test('un Poste principal ou unique ne peut pas repartir de zéro seul', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-inst-'));
  fs.writeFileSync(path.join(base, 'station.json'), JSON.stringify({ role: 'principal' }));
  assert.equal(createInstallations(base).canStartFresh(), false);
});

test('tout effacer : exécuté au démarrage suivant, toutes les installations disparaissent', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-inst-'));
  caisse(base);
  const inst = createInstallations(base);
  inst.startFresh();
  fs.writeFileSync(path.join(inst.activeDir(), 'stockflow.db'), 'base du nouveau principal');
  assert.ok(inst.businessFiles().some((f) => f.name === 'stockflow.db'), 'sauvegarde possible avant effacement');

  assert.equal(inst.performPendingWipe(), false, 'rien sans demande');
  inst.requestWipe();
  assert.equal(inst.performPendingWipe(), true);
  assert.deepEqual(fs.readdirSync(base).sort(), ['installations', 'installations.json']);
  assert.equal(fs.readdirSync(inst.activeDir()).length, 0);
  assert.deepEqual([inst.activeId(), inst.changeUsed(), inst.previous().length], ['installation-1', false, 0]);
});

test('réinstallation manuelle d\'une caisse : « Reprendre / Repartir de zéro » demandé une seule fois', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-inst-'));
  caisse(base);
  const inst = createInstallations(base);
  assert.equal(inst.reinstallPrompt(null), false, 'mise à jour automatique : pas de question');
  assert.equal(inst.reinstallPrompt('2026-10-19T10:00'), true);
  inst.acknowledgeInstall('2026-10-19T10:00');
  assert.equal(inst.reinstallPrompt('2026-10-19T10:00'), false, 'déjà traitée');
  assert.equal(inst.reinstallPrompt('2026-11-02T08:00'), true, 'nouvelle réinstallation');
});

test('opérations jamais envoyées : fichier CSV lisible, à ressaisir sur le Poste principal', () => {
  const { pendingCsv } = require('./handlers/installation');
  const csv = pendingCsv([
    { kind: 'open', payload: { at: '2026-10-18 08:01:00', openingFloat: 10000 } },
    { kind: 'sale', total: 15000, payload: { date: '2026-10-18 17:02:00', ticket_seq: 41, payment_method: 'cash' },
      items: [{ product_name: 'Riz 25kg', quantity: 1, unit_price: 15000 }] },
  ]);
  const lines = csv.trim().split('\n');
  assert.equal(lines.length, 3);
  assert.match(lines[1], /"Ouverture de caisse";"";"10000"/);
  assert.match(lines[2], /"Vente";"41";"15000";"cash";"Riz 25kg x1"/);
});
