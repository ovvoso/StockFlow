const test = require('node:test');
const assert = require('node:assert/strict');
const { createGuardedIpc } = require('./ipcGuard');
const { featuresFor } = require('../../shared/features');

function setup(status) {
  const handlers = {};
  const fakeIpc = { handle: (channel, fn) => { handlers[channel] = fn; } };
  const guarded = createGuardedIpc(fakeIpc, { getStatus: () => status });
  const call = (channel, ...args) => handlers[channel]({}, ...args);
  return { guarded, call, status };
}

const licensed = (type) => ({ canAccess: true, license: { type, features: featuresFor(type) } });

test('sans licence, un canal métier refuse de répondre', async () => {
  const { guarded, call } = setup({ canAccess: false });
  guarded.handle('sales:create', () => 'vente créée');
  await assert.rejects(call('sales:create'), /LICENSE_REQUIRED/);
});

test('sans licence, la licence, le thème et la sauvegarde restent accessibles', async () => {
  const { guarded, call } = setup({ canAccess: false });
  for (const ch of ['license:getStatus', 'settings:get', 'backup:save']) {
    guarded.handle(ch, () => 'ok');
    assert.equal(await call(ch), 'ok');
  }
});

test('avec licence, les canaux métier répondent', async () => {
  const { guarded, call } = setup(licensed('standard'));
  guarded.handle('sales:create', (_e, x) => `vente ${x}`);
  assert.equal(await call('sales:create', 42), 'vente 42');
});

test('après activation, invalidate() ouvre l\'accès sans attendre le cache', async () => {
  const { guarded, call, status } = setup({ canAccess: false });
  guarded.handle('products:getAll', () => []);
  await assert.rejects(call('products:getAll'));
  Object.assign(status, licensed('standard'));
  guarded.invalidate();
  assert.deepEqual(await call('products:getAll'), []);
});

test('Standard : une fonctionnalité Pro est refusée par le moteur', async () => {
  const { guarded, call } = setup(licensed('standard'));
  guarded.handle('reports:daily', () => ({ ca: 1000 }));
  await assert.rejects(call('reports:daily'), /FEATURE_REQUIRED:reports/);
});

test('Pro et essai simple : la même fonctionnalité répond', async () => {
  for (const type of ['pro', 'trial_simple']) {
    const { guarded, call } = setup(licensed(type));
    guarded.handle('reports:daily', () => ({ ca: 1000 }));
    assert.deepEqual(await call('reports:daily'), { ca: 1000 });
  }
});

test('Standard : la caisse reçoit « aucune promotion » au lieu d\'une erreur', async () => {
  const { guarded, call } = setup(licensed('standard'));
  guarded.handle('promotions:getForProduct', () => ({ id: 1, value: 10 }));
  guarded.handle('promotions:getActive', () => [{ id: 1 }]);
  assert.equal(await call('promotions:getForProduct', 5), null);
  assert.deepEqual(await call('promotions:getActive'), []);
});

test('Pro : les boutiques secondaires sont conservées mais seule la principale est proposée', async () => {
  const stores = [{ id: 1, is_default: 1 }, { id: 2, is_default: 0 }];
  const pro = setup(licensed('pro'));
  pro.guarded.handle('stores:getAll', () => stores);
  assert.deepEqual(await pro.call('stores:getAll'), [{ id: 1, is_default: 1 }]);
  await assert.rejects((() => { pro.guarded.handle('stores:create', () => 'ok'); return pro.call('stores:create'); })(), /multiStore/);

  const ent = setup(licensed('entreprise'));
  ent.guarded.handle('stores:getAll', () => stores);
  assert.equal((await ent.call('stores:getAll')).length, 2);
});
