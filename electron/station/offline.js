/**
 * Caisse reliée hors ligne (docs/adr/0003, révision « hors ligne »).
 *
 * En ligne, chaque réponse utile du Poste principal est gardée dans une copie locale
 * (catalogue, réglages, caissiers déjà connectés sur ce poste, session de caisse…).
 * Quand le Poste principal est injoignable — éteint, application fermée, réseau coupé —
 * la caisse répond à partir de cette copie et enregistre ses opérations (ouverture,
 * ventes, mouvements d'espèces, clôture) dans une file d'attente, envoyée dans l'ordre
 * dès le retour de la connexion.
 *
 * Deux caisses peuvent alors vendre le même dernier article : le Poste principal
 * accepte quand même la vente (elle a eu lieu) et signale un stock incohérent.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { normalizeBarcode } = require('../../shared/barcode');
const { pickPromotion, discountedPrice } = require('../../shared/promotions');

// Réponses gardées telles quelles (clé = canal, ou canal + premier argument).
const CACHED = new Set([
  'license:getStatus', 'setup:needsSetup', 'company:get', 'company:needsProfile', 'register:get',
  'categories:getAll', 'clients:getAll', 'stores:getAll', 'stores:getDefault', 'promotions:getActive',
  'station:dataVersion',
]);
const KEYED = new Set(['settings:get']);

// Opérations mises en file hors ligne, et le canal qui les rejoue sur le Poste principal.
const REPLAY = { sale: 'sales:createOffline', open: 'cash:openOffline', movement: 'cash:movementOffline', close: 'cash:closeOffline' };
const METHODS = ['cash', 'mobile', 'card'];

const nowSql = (d = new Date()) => d.toISOString().slice(0, 19).replace('T', ' ');
const emptyByMethod = () => Object.fromEntries(METHODS.map((m) => [m, { count: 0, total: 0 }]));

function createOfflineStore(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const file = (name) => path.join(dir, name);
  const read = (name, fallback) => {
    try { return JSON.parse(fs.readFileSync(file(name), 'utf8')); } catch { return fallback; }
  };
  const write = (name, value) => {
    const tmp = `${file(name)}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(value));
    fs.renameSync(tmp, file(name)); // jamais de fichier à moitié écrit
  };

  const cache = {
    responses: {}, products: [], productSeq: -1, users: {}, lastTicketSeq: 0, sessions: {}, lastFloat: 0,
    dirty: [], offlineVersion: 0,
    ...read('cache.json', {}),
  };
  let outbox = read('outbox.json', []).map((e) => ({ kind: 'sale', ...e }));
  const saveCache = () => write('cache.json', cache);
  const saveOutbox = () => write('outbox.json', outbox);
  const key = (channel, args) => (KEYED.has(channel) ? `${channel}|${JSON.stringify(args[0] ?? null)}` : channel);
  const userById = (id) => Object.values(cache.users).map((u) => u.user).find((u) => u.id === id) || null;

  function enqueue(kind, payload) {
    const uid = crypto.randomUUID();
    const entry = { kind, uid, payload: { ...payload, uid } };
    outbox.push(entry);
    saveOutbox();
    cache.offlineVersion += 1; // les écrans se rafraîchissent comme après une opération en ligne
    return entry;
  }

  // ── Session de caisse suivie localement (pour vendre et clôturer hors ligne) ──
  // complete : la session a été ouverte sur ce poste depuis cette version, donc toutes
  // ses ventes sont connues ici et le ticket Z peut être calculé localement.
  function trackSession(userId, session, complete) {
    const cur = cache.sessions[userId];
    if (cur && cur.id === session.id) return;
    cache.sessions[userId] = {
      id: session.id, opening_float: Number(session.opening_float) || 0, opened_at: session.opened_at,
      byMethod: emptyByMethod(), cashIn: 0, cashOut: 0, complete,
    };
  }
  function addSale(userId, method, total) {
    const s = cache.sessions[userId];
    if (!s) return;
    const m = METHODS.includes(method) ? method : 'cash';
    s.byMethod[m].count += 1;
    s.byMethod[m].total += total;
  }
  function addMovement(userId, cashierId, type, amount) {
    const s = cache.sessions[cashierId || userId] || Object.values(cache.sessions)[0];
    if (!s) return false;
    if (type === 'in') s.cashIn += amount; else s.cashOut += amount;
    return true;
  }

  /** Réponse du Poste principal : mise à jour de la copie locale. */
  function remember(channel, args, result) {
    if (CACHED.has(channel) || KEYED.has(channel)) {
      cache.responses[key(channel, args)] = result;
      if (channel === 'register:get' && Number.isInteger(result?.lastTicketSeq)) {
        cache.lastTicketSeq = Math.max(cache.lastTicketSeq, result.lastTicketSeq);
      }
    } else if (channel === 'products:getAll') {
      cache.products = result;
    } else if (channel === 'products:getChanges') {
      const changed = new Map(result.rows.map((p) => [p.id, p]));
      const alive = new Set(result.ids);
      const kept = cache.products.filter((p) => alive.has(p.id)).map((p) => changed.get(p.id) || p);
      const known = new Set(kept.map((p) => p.id));
      cache.products = [...result.rows.filter((p) => !known.has(p.id)), ...kept];
      cache.productSeq = result.seq;
    } else if (channel === 'sales:create' && result?.success) {
      cache.lastTicketSeq = Math.max(cache.lastTicketSeq, result.ticket_seq || 0);
      addSale(args[0]?.created_by, args[0]?.payment_method, result.total);
    } else if (channel === 'cash:status') {
      const userId = args[0];
      if (result?.session) trackSession(userId, result.session, false);
      else delete cache.sessions[userId];
      cache.lastFloat = result?.lastFloat ?? cache.lastFloat;
    } else if (channel === 'cash:open' && result?.success) {
      trackSession(args[0].userId, result.session, true);
    } else if (channel === 'cash:movement' && result?.success) {
      addMovement(args[0].userId, args[0].cashierId, args[0].type, Number(args[0].amount));
    } else if (channel === 'cash:close' && result?.success) {
      delete cache.sessions[args[0].userId];
      cache.lastFloat = cache.lastFloat || 0;
    } else {
      return;
    }
    saveCache();
  }

  /** Connexion réussie en ligne : ce caissier pourra se connecter hors ligne sur ce poste. */
  function rememberLogin(username, password, user) {
    cache.users[String(username).toLowerCase()] = { hash: bcrypt.hashSync(password, 10), user };
    saveCache();
  }

  function offlineLogin(username, password) {
    const u = cache.users[String(username || '').toLowerCase()];
    if (!u) return { success: false, error: 'Hors ligne : seuls les caissiers déjà connectés sur cette caisse peuvent ouvrir une session.' };
    if (!bcrypt.compareSync(String(password || ''), u.hash)) return { success: false, error: 'Mot de passe incorrect' };
    return { success: true, user: u.user, offline: true };
  }

  /** Vente hors ligne : calculée comme sur le Poste principal, puis mise en attente. */
  function createSale(d) {
    const tvaEnabled = cache.responses['settings:get|"tva_enabled"'] === '1';
    const tvaRate = tvaEnabled ? Number(cache.responses['settings:get|"tva_rate"'] || 0) : 0;
    let subtotal = 0;
    const items = [];
    for (const it of d.items || []) {
      const p = cache.products.find((x) => x.id === it.product_id);
      if (!p) return { success: false, error: `Produit ID ${it.product_id} introuvable` };
      const base = discountedPrice(p.price, pickPromotion(p, cache.responses['promotions:getActive']));
      const unit = tvaEnabled && tvaRate > 0 && p.tax_mode === 'ht' ? Math.round(base * (1 + tvaRate / 100)) : base;
      subtotal += unit * it.quantity;
      items.push({ product_id: p.id, product_name: p.name, tax_mode: p.tax_mode, quantity: it.quantity, unit_price: unit });
    }
    if (d.require_session && !cache.sessions[d.created_by]) {
      return { success: false, code: 'SESSION_REQUIRED', error: 'Ouvrez la caisse (fond de caisse) avant de vendre.' };
    }
    const dValue = Number(d.discount_value) || 0;
    let discountAmount = 0;
    if (d.discount_type === 'percent' && dValue > 0 && dValue <= 100) discountAmount = Math.round(subtotal * dValue / 100);
    else if (d.discount_type === 'fixed' && dValue > 0) discountAmount = Math.min(dValue, subtotal);
    const total = subtotal - discountAmount;

    cache.lastTicketSeq += 1;
    // Comme en ligne : stock décompté et produits vendus remontés en tête du Mode Caisse.
    const stamp = nowSql();
    for (const it of items) {
      const p = cache.products.find((x) => x.id === it.product_id);
      p.quantity -= it.quantity;
      p.updated_at = stamp;
      cache.dirty = [p.id, ...cache.dirty.filter((id) => id !== p.id)];
    }
    addSale(d.created_by, d.payment_method, total);
    // Prix encaissés transmis tels quels : le Poste principal enregistre ce que le client a payé.
    const charged = items.map(({ product_id, quantity, unit_price }) => ({ product_id, quantity, unit_price }));
    const entry = enqueue('sale', { ...d, items: charged, ticket_seq: cache.lastTicketSeq, date: nowSql() });
    Object.assign(entry, { items, subtotal, discountAmount, total });
    saveOutbox();
    saveCache();
    const reg = cache.responses['register:get'] || {};
    return {
      success: true, offline: true, id: `offline-${entry.uid}`,
      total, subtotal, discountAmount, register_code: reg.code, ticket_seq: cache.lastTicketSeq,
    };
  }

  function cashStatus(userId) {
    const s = cache.sessions[userId];
    return { session: s ? { id: s.id, register_code: (cache.responses['register:get'] || {}).code, user_id: userId, opening_float: s.opening_float, opened_at: s.opened_at } : null, lastFloat: cache.lastFloat || 0 };
  }

  function cashOpen({ userId, openingFloat }) {
    const amount = Number(openingFloat);
    if (!Number.isFinite(amount) || amount < 0) return { success: false, error: 'Fond de caisse invalide.' };
    if (!cache.sessions[userId]) {
      const entry = enqueue('open', { userId, openingFloat: amount, at: nowSql() });
      trackSession(userId, { id: `offline-${entry.uid}`, opening_float: amount, opened_at: entry.payload.at }, true);
      cache.lastFloat = amount;
      saveCache();
    }
    return { success: true, offline: true, session: cashStatus(userId).session };
  }

  function cashMovement(d) {
    if (!['admin', 'superadmin'].includes(userById(d.userId)?.role)) return { success: false, error: 'Réservé aux Admins.' };
    const amount = Number(d.amount);
    if (!['in', 'out'].includes(d.type) || !Number.isFinite(amount) || amount <= 0) return { success: false, error: 'Montant invalide.' };
    if (!String(d.reason || '').trim()) return { success: false, error: 'Le motif est obligatoire.' };
    if (!addMovement(d.userId, d.cashierId, d.type, amount)) return { success: false, error: 'Aucune caisse ouverte sur ce poste.' };
    enqueue('movement', { ...d, amount, at: nowSql() });
    saveCache();
    return { success: true, offline: true };
  }

  function cashClose({ userId, countedCash }) {
    const counted = Number(countedCash);
    if (!Number.isFinite(counted) || counted < 0) return { success: false, error: 'Montant compté invalide.' };
    const s = cache.sessions[userId];
    if (!s) return { success: false, error: 'Aucune session ouverte.' };
    const at = nowSql();
    enqueue('close', { userId, countedCash: counted, at });
    delete cache.sessions[userId];
    saveCache();
    const reg = cache.responses['register:get'] || {};
    // Ticket Z local : seulement si toutes les ventes de la session sont connues ici.
    const z = s.complete ? {
      id: String(s.id).startsWith('offline-') ? '—' : s.id, registerCode: reg.code, user: userById(userId)?.username,
      openedAt: s.opened_at, closedAt: at, openingFloat: s.opening_float, byMethod: s.byMethod,
      cashIn: s.cashIn, cashOut: s.cashOut, counted,
    } : null;
    return { success: true, offline: true, z, ctx: { company: cache.responses['company:get'] || {} } };
  }

  /** Ticket d'une vente hors ligne, construit localement. */
  function receiptData(saleId) {
    const entry = outbox.find((e) => `offline-${e.uid}` === saleId);
    if (!entry) return null;
    const reg = cache.responses['register:get'] || {};
    const sale = {
      id: saleId, date: entry.payload.date, subtotal: entry.subtotal, total: entry.total,
      discount_type: entry.payload.discount_type || null, discount_value: Number(entry.payload.discount_value) || 0,
      discount_amount: entry.discountAmount, register_code: reg.code, ticket_seq: entry.payload.ticket_seq,
      payment_method: entry.payload.payment_method || 'cash', payment_ref: entry.payload.payment_ref || null,
      created_by_name: userById(entry.payload.created_by)?.username || null,
      client_name: (cache.responses['clients:getAll'] || []).find((c) => c.id === entry.payload.client_id)?.name || null,
    };
    const ctx = {
      company: cache.responses['company:get'] || {},
      store: cache.responses['stores:getDefault'] || null,
      tva_enabled: cache.responses['settings:get|"tva_enabled"'] === '1',
      tva_rate: Number(cache.responses['settings:get|"tva_rate"'] || 0),
      register: { code: reg.code, name: reg.name },
    };
    return { sale, items: entry.items, ctx };
  }

  /** Réponse locale à une demande de l'interface quand le Poste principal est injoignable. */
  function answer(channel, args) {
    const local = {
      'auth:login': () => offlineLogin(args[0], args[1]),
      'auth:verifyPassword': () => offlineLogin(args[0], args[1]),
      'sales:create': () => createSale(args[0] || {}),
      'cash:status': () => cashStatus(args[0]),
      'cash:open': () => cashOpen(args[0] || {}),
      'cash:movement': () => cashMovement(args[0] || {}),
      'cash:close': () => cashClose(args[0] || {}),
      'products:getAll': () => cache.products,
      // Hors ligne : les produits modifiés par les ventes locales depuis la dernière
      // demande (le numéro reste celui du Poste principal, pour la reprise en ligne).
      'products:getChanges': () => {
        const rows = Number(args[0]) === -1 ? cache.products : cache.dirty.map((id) => cache.products.find((p) => p.id === id)).filter(Boolean);
        cache.dirty = [];
        saveCache();
        return { seq: cache.productSeq, rows, ids: cache.products.map((p) => p.id) };
      },
      // Version des données : change à chaque opération locale, pour rafraîchir les écrans.
      'station:dataVersion': () => `${cache.responses['station:dataVersion'] ?? 0}+${cache.offlineVersion}`,
      'products:getByBarcode': () => {
        const code = normalizeBarcode(args[0]);
        return cache.products.find((p) => p.barcode && normalizeBarcode(p.barcode) === code) || null;
      },
      'promotions:getForProduct': () => {
        const product = cache.products.find((p) => p.id === args[0]);
        const promo = product && pickPromotion(product, cache.responses['promotions:getActive']);
        if (!promo) return null;
        const price = discountedPrice(product.price, promo);
        return { ...promo, original_price: product.price, discounted_price: price, savings: product.price - price };
      },
    }[channel];
    if (local) return { found: true, value: local() };
    const k = key(channel, args);
    if (k in cache.responses) return { found: true, value: cache.responses[k] };
    return { found: false };
  }

  /** Opération acceptée (ou déjà connue) par le Poste principal : retirée de la file. */
  function done(uid) {
    outbox = outbox.filter((e) => e.uid !== uid);
    saveOutbox();
  }

  /** Refusée pour une raison métier : mise de côté (rejected.json), jamais perdue. */
  function reject(uid, error) {
    const entry = outbox.find((e) => e.uid === uid);
    if (!entry) return;
    const rejected = read('rejected.json', []);
    rejected.push({ ...entry, error, at: nowSql() });
    write('rejected.json', rejected);
    done(uid);
  }

  return {
    remember, rememberLogin, answer, receiptData, done, reject,
    pending: () => outbox.length,
    next: () => outbox[0] || null,
  };
}

module.exports = { createOfflineStore, REPLAY };
