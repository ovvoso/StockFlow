const test = require('node:test');
const assert = require('node:assert/strict');
const { createGuardedIpc } = require('./ipcGuard');

function setup(canAccess) {
  const handlers = {};
  const fakeIpc = { handle: (channel, fn) => { handlers[channel] = fn; } };
  const status = { canAccess };
  const guarded = createGuardedIpc(fakeIpc, { getStatus: () => status });
  const call = (channel, ...args) => handlers[channel]({}, ...args);
  return { guarded, call, status };
}

test('sans licence, un canal métier refuse de répondre', () => {
  const { guarded, call } = setup(false);
  guarded.handle('sales:create', () => 'vente créée');
  assert.throws(() => call('sales:create'), /LICENSE_REQUIRED/);
});

test('sans licence, la licence, le thème et la sauvegarde restent accessibles', () => {
  const { guarded, call } = setup(false);
  for (const ch of ['license:getStatus', 'settings:get', 'backup:save']) {
    guarded.handle(ch, () => 'ok');
    assert.equal(call(ch), 'ok');
  }
});

test('avec licence, les canaux métier répondent', () => {
  const { guarded, call } = setup(true);
  guarded.handle('sales:create', (_e, x) => `vente ${x}`);
  assert.equal(call('sales:create', 42), 'vente 42');
});

test('après activation, invalidate() ouvre l\'accès sans attendre le cache', () => {
  const { guarded, call, status } = setup(false);
  guarded.handle('products:getAll', () => []);
  assert.throws(() => call('products:getAll'));
  status.canAccess = true;
  guarded.invalidate();
  assert.deepEqual(call('products:getAll'), []);
});
