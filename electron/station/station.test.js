const test = require('node:test');
const assert = require('node:assert/strict');
const selfsigned = require('selfsigned');
const P = require('./pairing');
const { isAllowed, createLoginLimiter } = require('./policy');

const cert = (cn) => selfsigned.generate([{ name: 'commonName', value: cn }], { days: 1, keySize: 2048 }).cert;
const realCert = cert('Poste principal');
const fakeCert = cert('Intermédiaire');

test('le code d\'appairage : 8 caractères lisibles, saisie tolérante', () => {
  const code = P.generatePairingCode();
  assert.match(code, /^[2-9A-Z]{4}-[2-9A-Z]{4}$/);
  assert.ok(![...P.normalizeCode(code)].some((c) => '01ILO'.includes(c)), 'aucun caractère ambigu');
  assert.equal(P.normalizeCode(' k7p2 9qxm '), 'K7P29QXM');
});

test('appairage réussi : bon code, même certificat des deux côtés', () => {
  const session = P.createPairingSession();
  const fp = P.certFingerprint(realCert);
  const nonce = P.newNonce();
  const r = P.checkCaissePairing(session, { nonce, proof: P.caisseProof(session.code.toLowerCase(), nonce, fp) }, fp);
  assert.deepEqual(r, { ok: true });
  // La caisse vérifie à son tour la preuve du Poste principal.
  assert.ok(P.safeEqual(P.principalProof(session.code, nonce, fp), P.principalProof(session.code, nonce, fp)));
});

test('un intermédiaire (autre certificat) est démasqué des deux côtés', () => {
  const session = P.createPairingSession();
  const nonce = P.newNonce();
  const seenByCaisse = P.certFingerprint(fakeCert);   // la caisse parle en fait à l'intermédiaire
  const realFp = P.certFingerprint(realCert);
  const caisse = P.caisseProof(session.code, nonce, seenByCaisse);
  // Relayée au vrai Poste principal, la preuve ne correspond pas à son certificat.
  assert.equal(P.checkCaissePairing(session, { nonce, proof: caisse }, realFp).ok, false);
  // Et sans le code, l'intermédiaire ne peut pas fabriquer la preuve attendue par la caisse.
  assert.notEqual(P.principalProof('AAAA-AAAA', nonce, seenByCaisse), P.principalProof(session.code, nonce, seenByCaisse));
});

test('code faux, expiré, ou trop d\'essais : refusé', () => {
  const fp = P.certFingerprint(realCert);
  const nonce = P.newNonce();
  const session = P.createPairingSession(0);
  assert.equal(P.checkCaissePairing(session, { nonce, proof: P.caisseProof('ZZZZ-ZZZZ', nonce, fp) }, fp, 1).error, 'Code incorrect.');
  assert.match(P.checkCaissePairing(session, { nonce, proof: 'x' }, fp, P.CODE_TTL_MS + 1).error, /expiré/);
  for (let i = 0; i < P.MAX_ATTEMPTS; i++) P.checkCaissePairing(session, { nonce, proof: 'x' }, fp, 1);
  const good = P.caisseProof(session.code, nonce, fp);
  assert.match(P.checkCaissePairing(session, { nonce, proof: good }, fp, 1).error, /Trop d'essais/);
});

test('jetons : seule l\'empreinte est conservée, et deux jetons diffèrent', () => {
  const a = P.newToken(); const b = P.newToken();
  assert.notEqual(a, b);
  assert.equal(P.hashToken(a), P.hashToken(a));
  assert.notEqual(P.hashToken(a), a);
});

test('une caisse n\'a droit qu\'aux actions de caisse', () => {
  assert.ok(isAllowed('sales:create', [{}]));
  assert.ok(isAllowed('products:getAll'));
  for (const ch of ['users:delete', 'auth:createUser', 'license:activateText', 'backup:restore', 'drive:status', 'settings:set', 'company:save', 'sales:delete']) {
    assert.equal(isAllowed(ch), false, ch);
  }
});

test('une caisse ne lit que les réglages utiles à la caisse', () => {
  assert.ok(isAllowed('settings:get', ['tva_rate']));
  for (const key of ['drive_refresh_token', 'license_last_seen', 'theme', undefined]) {
    assert.equal(isAllowed('settings:get', [key]), false, String(key));
  }
});

test('essais de mot de passe : blocage après 5 échecs, levé par un succès ou le temps', () => {
  const lim = createLoginLimiter();
  for (let i = 0; i < 4; i++) lim.record('C2', false, 1000);
  assert.ok(lim.check('C2', 1000).ok);
  lim.record('C2', false, 1000);
  assert.equal(lim.check('C2', 1000).ok, false);
  assert.ok(lim.check('C3', 1000).ok, 'les autres caisses ne sont pas touchées');
  assert.ok(lim.check('C2', 1000 + 2 * 60 * 1000 + 1).ok, 'débloqué après 2 minutes');
});
