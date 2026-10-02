const test = require('node:test');
const assert = require('node:assert/strict');
const { createPasswordReset, maskEmail } = require('./passwordReset');

function setup({ email = 'patron@gmail.com', mailOk = true } = {}) {
  const settings = {};
  let clock = 1_000_000;
  const users = [
    { id: 1, username: 'patron', role: 'superadmin', email, email_verified: 0 },
    { id: 2, username: 'awa', role: 'user', email: 'awa@gmail.com', email_verified: 0 },
  ];
  const mails = [];
  const changed = [];
  const db = {
    getSetting: (k) => settings[k] ?? null,
    setSetting: (k, v) => { settings[k] = v; },
    findUserForReset: (id) => users.find((u) => u.username === id || u.email === id),
    getUserById: (id) => users.find((u) => u.id === id),
    changePassword: (id, p) => changed.push([id, p]),
    markEmailVerified: (id) => { users.find((u) => u.id === id).email_verified = 1; },
  };
  const reset = createPasswordReset({
    db,
    sendMail: async (m) => { mails.push(m); return mailOk ? { success: true } : { success: false, error: 'Pas de connexion Internet' }; },
    shopName: () => 'Boutique Awa',
    now: () => clock,
  });
  return { reset, mails, changed, users, lastCode: () => mails.at(-1)?.code, advance: (ms) => { clock += ms; } };
}

test('le Super Admin reçoit un code par e-mail et choisit un nouveau mot de passe', async () => {
  const { reset, mails, changed, users, lastCode } = setup();
  const r = await reset.start('patron');
  assert.deepEqual(r, { success: true, maskedEmail: 'p•••••@gmail.com' });
  assert.equal(mails[0].to, 'patron@gmail.com');
  assert.equal(mails[0].template, 'reset');
  assert.match(lastCode(), /^\d{6}$/);
  assert.deepEqual(reset.finish(lastCode(), 'nouveau1'), { success: true, username: 'patron' });
  assert.deepEqual(changed, [[1, 'nouveau1']]);
  assert.equal(users[0].email_verified, 1, 'adresse confirmée par la réception du code');
  assert.equal(reset.finish(lastCode(), 'autre123').success, false, 'le code ne resert pas');
});

test('aussi par l\'adresse e-mail ; jamais pour un Utilisateur', async () => {
  const { reset } = setup();
  assert.equal((await reset.start('patron@gmail.com')).success, true);
  assert.match((await reset.start('awa')).error, /Seul le Super Admin/);
});

test('code faux, expiré, trop d\'essais, renvoi trop rapide, sans e-mail, hors ligne', async () => {
  let s = setup();
  await s.reset.start('patron');
  assert.match(s.reset.finish('000000' === s.lastCode() ? '111111' : '000000', 'nouveau1').error, /incorrect/);
  assert.match((await s.reset.start('patron')).error, /Patientez/);
  for (let i = 0; i < 4; i++) s.reset.finish('999999x', 'nouveau1');
  assert.match(s.reset.finish(s.lastCode(), 'nouveau1').error, /Trop d'essais/);

  s = setup();
  await s.reset.start('patron');
  s.advance(16 * 60 * 1000);
  assert.match(s.reset.finish(s.lastCode(), 'nouveau1').error, /expiré/);
  assert.match(s.reset.finish(s.lastCode(), '123').error, /6 caractères/);

  assert.match((await setup({ email: null }).reset.start('patron')).error, /Aucune adresse/);
  const off = setup({ mailOk: false });
  assert.match((await off.reset.start('patron')).error, /Internet/);
  assert.match(off.reset.finish('123456', 'nouveau1').error, /Demandez d'abord/);
});

test('vérification de l\'adresse depuis les Paramètres', async () => {
  const { reset, users, lastCode, mails } = setup();
  assert.equal((await reset.verifyStart(1)).success, true);
  assert.equal(mails[0].template, 'verify');
  assert.equal(reset.verifyFinish(2, lastCode()).success, false, 'code d\'un autre compte');
  assert.deepEqual(reset.verifyFinish(1, lastCode()), { success: true });
  assert.equal(users[0].email_verified, 1);
});

test('adresse masquée', () => {
  assert.equal(maskEmail('ab@x.sn'), 'a••@x.sn');
});
