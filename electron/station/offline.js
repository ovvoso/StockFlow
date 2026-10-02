/**
 * Caisse reliée hors ligne (docs/adr/0003, révision « hors ligne »).
 *
 * En ligne, chaque réponse utile du Poste principal est gardée dans une copie locale
 * (catalogue, réglages, caissiers déjà connectés sur ce poste…). Quand le Poste
 * principal est injoignable, la caisse répond à partir de cette copie, enregistre ses
 * ventes dans une file d'attente, puis les envoie dès le retour de la connexion.
 *
 * Deux caisses peuvent alors vendre le même dernier article : le Poste principal
 * accepte quand même la vente (elle a eu lieu) et signale un stock incohérent.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { normalizeBarcode } = require('../../shared/barcode');

// Réponses gardées telles quelles (clé = canal, ou canal + premier argument).
const CACHED = new Set([
  'license:getStatus', 'setup:needsSetup', 'company:get', 'company:needsProfile', 'register:get',
  'categories:getAll', 'clients:getAll', 'stores:getAll', 'stores:getDefault', 'promotions:getActive',
  'station:dataVersion',
]);
const KEYED = new Set(['settings:get', 'cash:status']);

const nowSql = (d = new Date()) => d.toISOString().slice(0, 19).replace('T', ' ');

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

  let cache = read('cache.json', { responses: {}, products: [], productSeq: -1, users: {}, lastTicketSeq: 0 });
  let outbox = read('outbox.json', []);
  const saveCache = () => write('cache.json', cache);
  const saveOutbox = () => write('outbox.json', outbox);
  const key = (channel, args) => (KEYED.has(channel) ? `${channel}|${JSON.stringify(args[0] ?? null)}` : channel);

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
      const unit = tvaEnabled && tvaRate > 0 && p.tax_mode === 'ht' ? Math.round(p.price * (1 + tvaRate / 100)) : p.price;
      subtotal += unit * it.quantity;
      items.push({ product_id: p.id, product_name: p.name, tax_mode: p.tax_mode, quantity: it.quantity, unit_price: unit });
    }
    const dValue = Number(d.discount_value) || 0;
    let discountAmount = 0;
    if (d.discount_type === 'percent' && dValue > 0 && dValue <= 100) discountAmount = Math.round(subtotal * dValue / 100);
    else if (d.discount_type === 'fixed' && dValue > 0) discountAmount = Math.min(dValue, subtotal);

    cache.lastTicketSeq += 1;
    for (const it of items) {
      const p = cache.products.find((x) => x.id === it.product_id);
      p.quantity -= it.quantity;
    }
    const entry = {
      uid: crypto.randomUUID(),
      payload: { ...d, ticket_seq: cache.lastTicketSeq, date: nowSql() },
      items, subtotal, discountAmount, total: subtotal - discountAmount,
    };
    entry.payload.uid = entry.uid;
    outbox.push(entry);
    saveOutbox();
    saveCache();
    const reg = cache.responses['register:get'] || {};
    return {
      success: true, offline: true, id: `offline-${entry.uid}`,
      total: entry.total, subtotal, discountAmount, register_code: reg.code, ticket_seq: cache.lastTicketSeq,
    };
  }

  /** Ticket d'une vente hors ligne, construit localement. */
  function receiptData(saleId) {
    const entry = outbox.find((e) => `offline-${e.uid}` === saleId);
    if (!entry) return null;
    const reg = cache.responses['register:get'] || {};
    const users = Object.values(cache.users).map((u) => u.user);
    const sale = {
      id: saleId, date: entry.payload.date, subtotal: entry.subtotal, total: entry.total,
      discount_type: entry.payload.discount_type || null, discount_value: Number(entry.payload.discount_value) || 0,
      discount_amount: entry.discountAmount, register_code: reg.code, ticket_seq: entry.payload.ticket_seq,
      payment_method: entry.payload.payment_method || 'cash', payment_ref: entry.payload.payment_ref || null,
      created_by_name: users.find((u) => u.id === entry.payload.created_by)?.username || null,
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
    if (channel === 'auth:login' || channel === 'auth:verifyPassword') return { found: true, value: offlineLogin(args[0], args[1]) };
    if (channel === 'sales:create') return { found: true, value: createSale(args[0] || {}) };
    if (channel === 'products:getAll') return { found: true, value: cache.products };
    if (channel === 'products:getChanges') {
      return { found: true, value: { seq: cache.productSeq, rows: Number(args[0]) === -1 ? cache.products : [], ids: cache.products.map((p) => p.id) } };
    }
    if (channel === 'products:getByBarcode') {
      const code = normalizeBarcode(args[0]);
      return { found: true, value: cache.products.find((p) => p.barcode && normalizeBarcode(p.barcode) === code) || null };
    }
    if (channel === 'promotions:getForProduct') return { found: true, value: null };
    if (channel === 'cash:open' || channel === 'cash:close' || channel === 'cash:movement') {
      return { found: true, value: { success: false, error: 'Indisponible hors ligne : attendez le retour de la connexion au Poste principal.' } };
    }
    const k = key(channel, args);
    if (k in cache.responses) return { found: true, value: cache.responses[k] };
    return { found: false };
  }

  /** Vente acceptée (ou déjà connue) par le Poste principal : retirée de la file. */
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

module.exports = { createOfflineStore };
