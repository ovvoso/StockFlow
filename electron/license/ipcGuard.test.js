const test = require('node:test');
const assert = require('node:assert/strict');
const { createGuardedIpc } = require('./ipcGuard');
const { featuresFor } = require('../../shared/features');

function setup(status, defaultStoreId = 1) {
  const handlers = {};
  const fakeIpc = { handle: (channel, fn) => { handlers[channel] = fn; } };
  const guarded = createGuardedIpc(fakeIpc, { getStatus: () => status }, { getDefaultStoreId: () => defaultStoreId });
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
  guarded.handle('products:create', (_e, x) => `produit ${x}`);
  assert.equal(await call('products:create', 42), 'produit 42');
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

// Vérification exhaustive : chaque type de licence × chaque canal réservé.
// Un canal répond normalement si et seulement si la licence inclut sa fonctionnalité.
test('matrice complète : chaque licence a exactement ses fonctionnalités', async () => {
  const { RESERVED } = require('./ipcGuard');
  const { FEATURES } = require('../../shared/features');
  const TYPES = ['trial_simple', 'trial_entreprise', 'standard', 'pro', 'entreprise'];
  const REAL = Symbol('réponse réelle');
  const report = [];

  for (const type of TYPES) {
    const { guarded, call } = setup(licensed(type), 1);
    for (const [channel, r] of Object.entries(RESERVED)) {
      guarded.handle(channel, (_e, data) => {
        if (r.filter) return [{ id: 1, is_default: 1 }, { id: 2, is_default: 0 }];
        if (r.toDefaultStore) return data.store_id === 2 ? REAL : 'rattachée à la principale';
        return REAL;
      });
      const included = featuresFor(type)[r.feature];
      let outcome;
      try {
        const res = await call(channel, { store_id: 2 });
        outcome = res === REAL || (Array.isArray(res) && res.length === 2) ? 'complet' : 'neutralisé';
      } catch (e) {
        outcome = 'refusé';
      }
      if (included) {
        assert.equal(outcome, 'complet', `${type} inclut « ${r.feature} » mais ${channel} est ${outcome}`);
      } else {
        assert.notEqual(outcome, 'complet', `${type} n'inclut pas « ${r.feature} » mais ${channel} répond`);
      }
    }
    report.push(`${type.padEnd(16)} → ${Object.keys(FEATURES).filter((k) => featuresFor(type)[k]).join(', ') || '(aucune réservée)'}`);
  }
  console.log(report.join('\n'));
});

test('Entreprise → Pro : une vente visant une boutique secondaire va à la boutique principale', async () => {
  const pro = setup(licensed('pro'), 1);
  pro.guarded.handle('sales:create', (_e, d) => d.store_id);
  assert.equal(await pro.call('sales:create', { store_id: 2, items: [] }), 1);

  const ent = setup(licensed('entreprise'), 1);
  ent.guarded.handle('sales:create', (_e, d) => d.store_id);
  assert.equal(await ent.call('sales:create', { store_id: 2, items: [] }), 2);
});

test('Pro : Mode Caisse sans Argent en caisse ; Entreprise : clôture accessible', async () => {
  const pro = setup(licensed('pro'));
  pro.guarded.handle('cash:status', () => ({ session: { id: 1 } }));
  pro.guarded.handle('cash:close', () => ({ success: true }));
  assert.deepEqual(await pro.call('cash:status', 1), { session: null, lastFloat: 0, unavailable: true });
  await assert.rejects(pro.call('cash:close', {}), /FEATURE_REQUIRED:cashSessions/);

  const ent = setup(licensed('entreprise'));
  ent.guarded.handle('cash:close', () => ({ success: true }));
  assert.deepEqual(await ent.call('cash:close', {}), { success: true });
});
