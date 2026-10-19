// Bout en bout : un vrai Poste principal (HTTPS local) et une Caisse reliée.
// Lancé dans le Node d'Electron (better-sqlite3) : npm run test:db
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const selfsigned = require('selfsigned');

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-net-'));
const realLoad = Module._load;
Module._load = function load(request, ...rest) {
  if (request === 'electron') return { app: { getPath: () => userData, isPackaged: false } };
  return realLoad.call(this, request, ...rest);
};

const db = require('../database');
const { createGuardedIpc } = require('../license/ipcGuard');
const { featuresFor } = require('../../shared/features');
const { createPrincipalServer } = require('./server');
const { createUpdateStore } = require('./updates');
const client = require('./client');

const PORT = 47900;
const VERSION = '9.9.9';
let server;
let principal;
let pairing;
let guarded;
let mutations = 0;
let updates;

function licensed(type, maxLinkedRegisters = 5) {
  return { canAccess: true, license: { type, features: featuresFor(type), maxLinkedRegisters } };
}

test.before(async () => {
  await db.initialize();
  db.setupCompany({ name: 'Supermarché Test', currency: 'XOF' });
  db.createProduct({ name: 'Riz 5kg', price: 4000, quantity: 50 });
  db.createSuperAdmin('gerant', 'secret123');
  db.setSetting('drive_refresh_token', 'NE-DOIT-PAS-SORTIR');

  principal = { status: licensed('entreprise') };
  const fakeIpc = { handle: () => {} };
  guarded = createGuardedIpc(fakeIpc, { getStatus: () => principal.status }, {
    getDefaultStoreId: () => db.getDefaultStore()?.id,
    onMutation: () => { mutations += 1; },
  });
  guarded.handle('station:dataVersion', () => mutations);
  const log = () => {};
  for (const h of ['auth', 'products', 'sales', 'settings', 'company', 'register', 'stores', 'promotions', 'clients', 'cash']) {
    require(`../handlers/${h}`)(guarded, db, log, () => principal.status);
  }
  require('../handlers/exports')(guarded, db, log, {}, {});
  guarded.handle('license:getStatus', () => principal.status);

  updates = createUpdateStore(path.join(userData, 'station', 'update'));
  server = createPrincipalServer({ db, guardedIpc: guarded, certDir: path.join(userData, 'station'), appVersion: VERSION, port: PORT, discoveryPort: PORT + 1, updates });
  await server.start();
});

test.after(() => { server?.stop(); db.closeDb(); });

test('appairage : code faux refusé, bon code accepté, caisse C2 attribuée', async () => {
  const { code } = server.startPairing();
  await assert.rejects(client.pair({ host: '127.0.0.1', port: PORT, code: 'AAAA-AAAA', name: 'Caisse 2', machineId: 'SF-X', version: VERSION }), /Code incorrect/);
  pairing = await client.pair({ host: '127.0.0.1', port: PORT, code: code.toLowerCase(), name: 'Caisse 2', machineId: 'SF-X', version: VERSION });
  assert.equal(pairing.register.code, 'C2');
  assert.equal(pairing.principal.name, 'Supermarché Test');
  assert.equal(pairing.principal.fingerprint, server.fingerprint);
  // Un code ne sert qu'une fois.
  await assert.rejects(client.pair({ host: '127.0.0.1', port: PORT, code, name: 'Autre', version: VERSION }), /Aucun appairage/);
});

test('découverte : la caisse trouve le Poste principal sur le réseau', async () => {
  const found = await client.discover(1500, PORT + 1);
  assert.ok(found.some((p) => p.name === 'Supermarché Test' && p.port === PORT), JSON.stringify(found));
});

test('la caisse vend via le Poste principal : ticket C2, stock commun', async () => {
  const products = await client.rpc(pairing, VERSION, 'products:getAll', []);
  const riz = products.find((p) => p.name === 'Riz 5kg');
  const sale = await client.rpc(pairing, VERSION, 'sales:create', [{ items: [{ product_id: riz.id, quantity: 2 }] }]);
  assert.equal(sale.success, true);
  assert.deepEqual([sale.register_code, sale.ticket_seq], ['C2', 1]);
  assert.equal(db.getAllProducts().find((p) => p.id === riz.id).quantity, 48, 'stock décompté sur le Poste principal');
  assert.deepEqual(await client.rpc(pairing, VERSION, 'register:get', []), { code: 'C2', name: 'Caisse 2', lastTicketSeq: 1 });
  const data = await client.rpc(pairing, VERSION, 'receipt:data', [sale.id]);
  assert.equal(data.sale.register_code, 'C2');
});

test('une caisse ne peut ni administrer ni lire les secrets', async () => {
  await assert.rejects(client.rpc(pairing, VERSION, 'auth:createUser', ['pirate', 'x', 'admin']), /NOT_ALLOWED/);
  await assert.rejects(client.rpc(pairing, VERSION, 'settings:get', ['drive_refresh_token']), /NOT_ALLOWED/);
  assert.equal(await client.rpc(pairing, VERSION, 'settings:get', ['tva_enabled']), null);
});

test('connexion du caissier, et blocage après des essais répétés', async () => {
  assert.equal((await client.rpc(pairing, VERSION, 'auth:login', ['gerant', 'secret123'])).success, true);
  for (let i = 0; i < 5; i++) await client.rpc(pairing, VERSION, 'auth:login', ['gerant', 'faux']);
  const r = await client.rpc(pairing, VERSION, 'auth:login', ['gerant', 'secret123']);
  assert.match(r.error, /Trop d'essais/);
  // Les autres caissiers de la même caisse ne sont pas bloqués.
  db.createUser('moussa', 'caisse456', 'user');
  assert.equal((await client.rpc(pairing, VERSION, 'auth:login', ['moussa', 'caisse456'])).success, true);
});

test('certificat épinglé : un autre poste présentant un autre certificat est refusé', async () => {
  const other = selfsigned.generate([{ name: 'commonName', value: 'Imposteur' }], { days: 1, keySize: 2048 }).cert;
  const forged = { ...pairing, principal: { ...pairing.principal, certPem: other } };
  await assert.rejects(client.rpc(forged, VERSION, 'products:getAll', []), /PRINCIPAL_UNREACHABLE/);
});

test('version différente, licence sans caisses reliées, caisse révoquée : refusées', async () => {
  await assert.rejects(client.rpc(pairing, '1.0.0', 'products:getAll', []), /VERSION_MISMATCH/);
  principal.status = licensed('pro');
  guarded.invalidate(); // comme après l'import d'une nouvelle licence
  await assert.rejects(client.rpc(pairing, VERSION, 'products:getAll', []), /FEATURE_REQUIRED/);
  principal.status = licensed('entreprise');
  guarded.invalidate();
  assert.equal(db.revokeLinkedRegister('C2').success, true);
  await assert.rejects(client.rpc(pairing, VERSION, 'products:getAll', []), /REGISTER_REVOKED/);
});

test('Poste principal injoignable : erreur explicite', async () => {
  const away = { ...pairing, principal: { ...pairing.principal, port: PORT + 50 } };
  await assert.rejects(client.rpc(away, VERSION, 'products:getAll', []), /PRINCIPAL_UNREACHABLE/);
});

test('ré-appairage du même PC : il reprend son code et est réactivé', async () => {
  const { code } = server.startPairing();
  const again = await client.pair({ host: '127.0.0.1', port: PORT, code, name: 'Caisse 2 bis', machineId: 'SF-X', version: VERSION });
  assert.equal(again.register.code, 'C2', 'pas de doublon C3');
  const reg = db.listLinkedRegisters().find((x) => x.code === 'C2');
  assert.equal(reg.revoked_at, null);
  assert.equal(db.listLinkedRegisters().length, 1);
  pairing = again;
});

test('révoquée puis réactivée : la caisse refonctionne sans nouvel appairage', async () => {
  db.revokeLinkedRegister('C2');
  await assert.rejects(client.rpc(pairing, VERSION, 'products:getAll', []), /REGISTER_REVOKED/);
  assert.equal(db.reactivateLinkedRegister('C2').success, true);
  assert.ok(Array.isArray(await client.rpc(pairing, VERSION, 'products:getAll', [])));
});

test('temps réel : la vente d’une caisse est signalée, et le caissier est connu du Poste principal', async () => {
  const before = await client.rpc(pairing, VERSION, 'station:dataVersion', []);
  const riz = (await client.rpc(pairing, VERSION, 'products:getAll', [])).find((p) => p.name === 'Riz 5kg');
  await client.rpc(pairing, VERSION, 'sales:create', [{ items: [{ product_id: riz.id, quantity: 1 }] }], 'Awa');
  // Comme une vraie caisse : le caissier connecté accompagne chaque appel.
  assert.equal(await client.rpc(pairing, VERSION, 'station:dataVersion', [], 'Awa'), before + 1);
  const reg = db.getRegistersOverview().registers.find((x) => x.code === 'C2');
  assert.equal(reg.last_user, 'Awa');
  assert.equal(reg.online, 1);
  assert.ok(db.getRegistersOverview().feed.some((f) => f.register_code === 'C2'));
});

test('nombre de caisses de la licence : appairage refusé au-delà, sauf pour un PC déjà connu', async () => {
  principal.status = licensed('entreprise', 1);
  guarded.invalidate();
  const { code } = server.startPairing();
  await assert.rejects(
    client.pair({ host: '127.0.0.1', port: PORT, code, name: 'Caisse en trop', machineId: 'SF-AUTRE', version: VERSION }),
    /permet 1 caisse/,
  );
  // Le PC déjà relié (C2) peut toujours se ré-appairer.
  const code2 = server.startPairing().code;
  const again = await client.pair({ host: '127.0.0.1', port: PORT, code: code2, name: 'Caisse 2', machineId: 'SF-X', version: VERSION });
  assert.equal(again.register.code, 'C2');
  pairing = again;
  principal.status = licensed('entreprise');
  guarded.invalidate();
});

test('mise à jour : déposée sur le Poste principal, téléchargée et vérifiée par une caisse d’une autre version', async () => {
  const src = path.join(userData, `StockFlow-Setup-${VERSION}.exe`);
  fs.writeFileSync(src, Buffer.alloc(300000, 7));
  const wrong = path.join(userData, 'StockFlow-Setup-1.0.0.exe');
  fs.writeFileSync(wrong, 'x');
  assert.equal((await updates.publish(wrong, VERSION)).success, false, 'pas d’installateur d’une autre version');
  assert.equal((await updates.publish(src, VERSION)).success, true);

  // La caisse a une autre version : ses actions sont refusées, mais la mise à jour lui est accessible.
  await assert.rejects(client.rpc(pairing, '1.0.0', 'products:getAll', []), /VERSION_MISMATCH/);
  const info = await client.updateInfo(pairing);
  assert.equal(info.version, VERSION);

  const dest = path.join(userData, 'telechargee.exe');
  let last = 0;
  await client.downloadUpdate(pairing, dest, info, (p) => { last = p; });
  assert.deepEqual(fs.readFileSync(dest), fs.readFileSync(src));
  assert.equal(last, 1);

  // Fichier altéré (empreinte différente) : refusé et supprimé.
  await assert.rejects(client.downloadUpdate(pairing, dest, { ...info, sha256: 'f'.repeat(64) }), /altéré/);
  assert.equal(fs.existsSync(dest), false);
});

test('mise à jour : refusée à une caisse révoquée', async () => {
  db.revokeLinkedRegister('C2');
  assert.equal(await client.updateInfo(pairing), null);
  db.reactivateLinkedRegister('C2');
});

test('coupure puis retour du Poste principal : la caisse se reconnecte', async () => {
  assert.ok(Array.isArray(await client.rpc(pairing, VERSION, 'products:getAll', [])));
  server.stop();
  await assert.rejects(client.rpc(pairing, VERSION, 'auth:login', ['gerant', 'secret123']), /PRINCIPAL_UNREACHABLE/);
  await assert.rejects(client.rpc(pairing, VERSION, 'auth:login', ['gerant', 'secret123']), /PRINCIPAL_UNREACHABLE/);
  await server.start();
  db.createUser('awa', 'caisse123', 'user');
  const r = await client.rpc(pairing, VERSION, 'auth:login', ['awa', 'caisse123']);
  assert.equal(r.success, true, JSON.stringify(r));
});

test('mise à jour : un installateur d’une autre version que le Poste principal n’est jamais proposé', async () => {
  // Dépôt de la version courante, puis le Poste principal change de version.
  const other = createPrincipalServer({ db, guardedIpc: guarded, certDir: path.join(userData, 'station'), appVersion: '9.9.10', port: PORT + 10, discoveryPort: PORT + 11, updates });
  await other.start();
  const moved = { ...pairing, principal: { ...pairing.principal, port: PORT + 10 } };
  assert.equal(await client.updateInfo(moved), null, 'ancien dépôt (9.9.9) ignoré par le Poste principal 9.9.10');
  other.stop();
});

test('hors ligne : la caisse continue de vendre, puis envoie ses ventes au retour, une seule fois', async () => {
  const { startLinkedRegister } = require('./linkedRegister');
  const handlers = {};
  const printed = [];
  startLinkedRegister({ handle: (ch, fn) => { handlers[ch] = fn; } }, {
    station: { getPairing: () => pairing, updatePrincipalHost: () => {}, getLocal: () => null, setLocal: () => {} },
    app: { getVersion: () => VERSION, getPath: () => path.join(userData, 'caisse'), quit: () => {} },
    receipt: { printReceipt: (sale, items, ctx) => { printed.push({ sale, items, ctx }); return { success: true }; } },
  });
  const call = (ch, ...args) => handlers[ch]({}, ...args);

  // En ligne : la caisse garde sa copie locale au fil de son utilisation.
  db.createUser('karim', 'caisse456', 'user');
  const karim = (await call('auth:login', 'karim', 'caisse456')).user;
  await call('register:get');
  await call('company:get');
  await call('settings:get', 'tva_enabled');
  const riz = { ...(await call('products:getChanges', -1)).rows.find((p) => p.name === 'Riz 5kg') };
  const online = await call('sales:create', { items: [{ product_id: riz.id, quantity: 1 }], created_by: karim.id });
  const stockBefore = db.getProductById(riz.id).quantity;

  server.stop();
  assert.equal((await call('auth:login', 'karim', 'mauvais')).success, false);
  const login = await call('auth:login', 'karim', 'caisse456');
  assert.deepEqual([login.success, login.offline], [true, true], 'caissier déjà connecté sur ce poste');
  assert.equal((await call('auth:login', 'gerant', 'secret123')).success, false, 'jamais connecté ici : refusé hors ligne');

  const s1 = await call('sales:create', { items: [{ product_id: riz.id, quantity: 2 }], created_by: karim.id });
  const s2 = await call('sales:create', { items: [{ product_id: riz.id, quantity: 1 }], created_by: karim.id, payment_method: 'mobile', payment_ref: 'OM-1' });
  assert.deepEqual([s1.offline, s1.ticket_seq, s2.ticket_seq, s1.total], [true, online.ticket_seq + 1, online.ticket_seq + 2, 8000]);
  assert.equal((await call('products:getChanges', -1)).rows.find((p) => p.id === riz.id).quantity, riz.quantity - 3, 'stock local décompté');
  assert.deepEqual(await call('station:linkStatus'), { online: false, pending: 2 });
  await call('receipt:print', s1.id);
  assert.equal(printed[0].sale.ticket_seq, s1.ticket_seq, 'ticket imprimé hors ligne');
  assert.equal(printed[0].ctx.company.name, 'Supermarché Test');
  assert.equal(db.getProductById(riz.id).quantity, stockBefore, 'rien n\'est encore arrivé sur le Poste principal');

  await server.start();
  for (let i = 0; i < 30 && (await call('station:linkStatus')).pending > 0; i++) await new Promise((r) => setTimeout(r, 500));
  assert.deepEqual(await call('station:linkStatus'), { online: true, pending: 0 });
  assert.equal(db.getProductById(riz.id).quantity, stockBefore - 3, 'ventes arrivées sur le Poste principal');
  const sold = db.getSales({}).filter((s) => s.register_code === 'C2' && s.ticket_seq > online.ticket_seq);
  assert.deepEqual(sold.map((s) => [s.ticket_seq, s.created_by, s.payment_method]).sort(),
    [[s1.ticket_seq, karim.id, 'cash'], [s2.ticket_seq, karim.id, 'mobile']]);

  // Envoi répété (coupure pendant la réponse) : la vente n'est pas comptée deux fois.
  const again = await client.rpc(pairing, VERSION, 'sales:createOffline', [{ items: [{ product_id: riz.id, quantity: 2 }], uid: sold[0].client_uid }]);
  assert.equal(again.duplicate, true);
  assert.equal(db.getProductById(riz.id).quantity, stockBefore - 3);
});

test('Poste principal éteint dès le matin : la caisse redémarre, ouvre, vend et clôture, puis tout remonte', async () => {
  const { startLinkedRegister } = require('./linkedRegister');
  // Caisse redémarrée : nouvelle instance, même copie locale sur le disque (test précédent).
  const handlers = {};
  const zPrinted = [];
  const startRegister = () => startLinkedRegister({ handle: (ch, fn) => { handlers[ch] = fn; } }, {
    station: { getPairing: () => pairing, updatePrincipalHost: () => {}, getLocal: () => null, setLocal: () => {} },
    app: { getVersion: () => VERSION, getPath: () => path.join(userData, 'caisse'), quit: () => {} },
    receipt: { printReceipt: () => ({ success: true }), printZ: (z) => zPrinted.push(z) },
  });
  const call = (ch, ...args) => handlers[ch]({}, ...args);
  const karimId = db.getAllUsers().find((u) => u.username === 'karim').id;
  const riz = db.getAllProducts().find((p) => p.name === 'Riz 5kg');
  const stockBefore = riz.quantity;

  // La veille, en ligne : démarrage habituel de la caisse.
  startRegister();
  for (const [ch, ...a] of [['license:getStatus'], ['settings:get', 'cgu_version'], ['setup:needsSetup'], ['company:needsProfile'], ['company:get']]) await call(ch, ...a);

  server.stop();
  startRegister(); // la caisse redémarre alors que le Poste principal est éteint
  assert.equal((await call('license:getStatus')).canAccess, true, 'écran de démarrage servi par la copie locale');
  assert.equal((await call('auth:login', 'karim', 'caisse456')).success, true);
  assert.equal((await call('cash:status', karimId)).session, null);
  const refused = await call('sales:create', { items: [{ product_id: riz.id, quantity: 1 }], created_by: karimId, require_session: true });
  assert.equal(refused.code, 'SESSION_REQUIRED', "il faut d'abord ouvrir la caisse");

  // Une fois la coupure constatée, chaque clic répond tout de suite (pas d'attente réseau).
  const t0 = Date.now();
  for (let i = 0; i < 5; i++) await call('promotions:getForProduct', riz.id);
  assert.ok(Date.now() - t0 < 500, `réponses locales lentes : ${Date.now() - t0} ms`);
  const all = await call('products:getChanges', -1);
  const seq = all.seq;
  const localBefore = Number(all.rows.find((p) => p.id === riz.id).quantity);
  const version = await call('station:dataVersion');

  assert.equal((await call('cash:open', { userId: karimId, openingFloat: 10000 })).success, true, 'ouverture hors ligne');
  assert.ok((await call('cash:status', karimId)).session);
  await call('sales:create', { items: [{ product_id: riz.id, quantity: 2 }], created_by: karimId, require_session: true });
  await call('sales:create', { items: [{ product_id: riz.id, quantity: 1 }], created_by: karimId, require_session: true, payment_method: 'mobile' });
  // Comme en ligne : l'écran se rafraîchit, le stock baisse, le produit vendu remonte en tête.
  assert.notEqual(await call('station:dataVersion'), version);
  const changes = await call('products:getChanges', seq);
  assert.deepEqual([changes.rows[0].id, changes.rows[0].quantity], [riz.id, localBefore - 3]);
  assert.match((await call('cash:movement', { userId: karimId, type: 'out', amount: 500, reason: 'x' })).error, /Admins/);
  const closed = await call('cash:close', { userId: karimId, countedCash: 18000 });
  assert.deepEqual([closed.success, closed.offline, closed.z.byMethod.cash.total, closed.z.byMethod.mobile.total, closed.z.counted], [true, true, 8000, 4000, 18000]);
  assert.equal((await call('station:linkStatus')).pending, 4, 'ouverture, 2 ventes, clôture');

  await server.start();
  for (let i = 0; i < 30 && (await call('station:linkStatus')).pending > 0; i++) await new Promise((r) => setTimeout(r, 500));
  assert.deepEqual(await call('station:linkStatus'), { online: true, pending: 0 });
  const session = db.listCashSessions({ registerCode: 'C2' }).find((x) => x.user_id === karimId);
  assert.deepEqual([session.opening_float, session.expected_cash, session.counted_cash, session.difference], [10000, 18000, 18000, 0],
    'session reconstituée sur le Poste principal, ventes rattachées');
  assert.equal(db.getProductById(riz.id).quantity, stockBefore - 3);
});

test('une caisse qui repart de zéro quitte le Poste principal : sa place est libérée', async () => {
  const before = db.listLinkedRegisters().find((r) => r.code === 'C2');
  assert.ok(before && !before.revoked_at, 'caisse active avant');
  assert.deepEqual(await client.rpc(pairing, VERSION, 'station:leave', []), { success: true });
  assert.ok(db.listLinkedRegisters().find((r) => r.code === 'C2').revoked_at, 'retirée du Poste principal');
  await assert.rejects(client.rpc(pairing, VERSION, 'products:getAll', []), /REGISTER_REVOKED|révoquée/);
});
