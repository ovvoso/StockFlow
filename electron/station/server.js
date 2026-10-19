/**
 * Poste principal : met son moteur à disposition des Caisses reliées du réseau local
 * (docs/adr/0003). HTTPS avec un certificat propre au poste, découverte par UDP.
 *
 *   GET  /ping  → identité du poste (avant appairage)
 *   POST /pair  → appairage d'une caisse avec le code temporaire
 *   POST /rpc   → action d'une caisse appairée (liste fermée : policy.js)
 */
const https = require('https');
const dgram = require('dgram');
const fs = require('fs');
const path = require('path');
const selfsigned = require('selfsigned');
const P = require('./pairing');
const { isAllowed, createLoginLimiter } = require('./policy');
const { HTTPS_PORT, DISCOVERY_PORT } = require('./config');

const DISCOVER_MESSAGE = 'STOCKFLOW_DISCOVER';
const MAX_BODY = 1024 * 1024;

function loadOrCreateCertificate(dir) {
  const keyFile = path.join(dir, 'principal-key.pem');
  const certFile = path.join(dir, 'principal-cert.pem');
  if (fs.existsSync(keyFile) && fs.existsSync(certFile)) {
    return { key: fs.readFileSync(keyFile, 'utf8'), cert: fs.readFileSync(certFile, 'utf8') };
  }
  const pems = selfsigned.generate([{ name: 'commonName', value: 'StockFlow Poste principal' }], {
    days: 3650, keySize: 2048, algorithm: 'sha256',
  });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(keyFile, pems.private, { mode: 0o600 });
  fs.writeFileSync(certFile, pems.cert);
  return { key: pems.private, cert: pems.cert };
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('Requête trop volumineuse')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new Error('JSON invalide')); }
    });
    req.on('error', reject);
  });
}

function send(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(data) });
  res.end(data);
}

/**
 * @param {object} deps
 * @param {object} deps.db          module de base (caisses reliées, profil entreprise)
 * @param {object} deps.guardedIpc  actions du moteur, avec contrôles de licence
 * @param {string} deps.certDir     dossier du certificat du poste
 * @param {string} deps.appVersion  version exigée des caisses
 * @param {Function} deps.log       journal d'activité
 */
function createPrincipalServer({ db, guardedIpc, certDir, appVersion, log = () => {}, port = HTTPS_PORT, discoveryPort = DISCOVERY_PORT, updates = null }) {
  const tls = loadOrCreateCertificate(certDir);
  const fingerprint = P.certFingerprint(tls.cert);
  const limiter = createLoginLimiter();
  let pairing = null;
  let lastPaired = null;
  let httpsServer = null;
  let udp = null;

  const principalName = () => db.getCompany()?.name || 'StockFlow';

  async function handlePair(req, res) {
    const body = await readJson(req);
    if (body.version !== appVersion) {
      return send(res, 409, { error: `Versions différentes : Poste principal ${appVersion}, caisse ${body.version}. Installez la même version.` });
    }
    if (!guardedIpc.hasFeature('linkedRegisters')) {
      return send(res, 403, { error: 'La licence du Poste principal n\'inclut pas les caisses reliées (licence Entreprise).' });
    }
    const check = P.checkCaissePairing(pairing, body, fingerprint);
    if (!check.ok) return send(res, 401, { error: check.error });

    // Nombre de caisses reliées inscrit dans la licence (un PC déjà connu ne compte pas deux fois).
    const max = guardedIpc.status().license?.maxLinkedRegisters || 0;
    if (db.countActiveLinkedRegisters({ exceptMachineId: body.machineId || null }) >= max) {
      return send(res, 403, { error: `La licence du Poste principal permet ${max} caisse(s) reliée(s). Révoquez-en une ou demandez une licence avec plus de caisses.` });
    }

    const code = pairing.code;
    pairing = null; // un code ne sert qu'une fois
    const token = P.newToken();
    const reg = db.createLinkedRegister({ name: body.name, machineId: body.machineId, tokenHash: P.hashToken(token) });
    lastPaired = { code: reg.code, name: reg.name, at: Date.now() };
    log('create', 'station', `Caisse reliée ${reg.code} « ${reg.name} » appairée`);
    return send(res, 200, {
      register: { code: reg.code, name: reg.name },
      principalName: principalName(),
      token,
      principalProof: P.principalProof(code, body.nonce, fingerprint),
    });
  }

  /** Caisse appairée et non révoquée qui présente sa clé, ou null. */
  function authenticate(req) {
    const auth = String(req.headers.authorization || '');
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    const reg = token ? db.findLinkedRegisterByTokenHash(P.hashToken(token)) : null;
    return reg && !reg.revoked_at ? reg : null;
  }

  // Mise à jour : accessible à une caisse de version différente (c'est tout l'objet).
  function handleUpdate(req, res, download) {
    if (!authenticate(req)) return send(res, 401, { error: 'Caisse non reconnue ou révoquée.', code: 'REGISTER_REVOKED' });
    // Seul l'installateur de la version du Poste principal est proposé : un ancien
    // dépôt (version précédente) est ignoré, la caisse attend le bon.
    const info = updates?.info();
    if (!info || info.version !== appVersion) return send(res, 404, { error: 'Aucune mise à jour déposée pour cette version du Poste principal.' });
    if (!download) return send(res, 200, { result: info });
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': info.size });
    return fs.createReadStream(updates.filePath()).pipe(res);
  }

  async function handleRpc(req, res) {
    const reg = authenticate(req);
    if (!reg) return send(res, 401, { error: 'Caisse non reconnue ou révoquée par le Poste principal.', code: 'REGISTER_REVOKED' });
    if (req.headers['x-stockflow-version'] !== appVersion) {
      return send(res, 409, { error: `Mettez cette caisse à jour : le Poste principal est en version ${appVersion}.`, code: 'VERSION_MISMATCH' });
    }
    if (!guardedIpc.hasFeature('linkedRegisters')) {
      return send(res, 403, { error: 'La licence du Poste principal n\'inclut plus les caisses reliées.', code: 'FEATURE_REQUIRED' });
    }

    const { channel, args = [] } = await readJson(req);
    // La caisse repart de zéro (docs/adr/0005) : elle quitte ce Poste principal, sa place est libérée.
    if (channel === 'station:leave') {
      db.revokeLinkedRegister(reg.code);
      log('delete', 'station', `Caisse reliée ${reg.code} « ${reg.name} » repartie de zéro : retirée de ce Poste principal`);
      return send(res, 200, { result: { success: true } });
    }
    if (!Array.isArray(args) || !isAllowed(channel, args)) {
      return send(res, 403, { error: 'Action non autorisée depuis une caisse.', code: 'NOT_ALLOWED' });
    }
    // Caissier connecté sur la caisse (affiché en direct sur le Poste principal).
    const user = decodeURIComponent(String(req.headers['x-stockflow-user'] || '')).slice(0, 60) || null;
    db.touchLinkedRegister(reg.id, user);

    // La caisse reçoit sa propre identité, pas celle du Poste principal.
    // lastTicketSeq : point de départ de la numérotation si la caisse doit vendre hors ligne.
    if (channel === 'register:get') return send(res, 200, { result: { code: reg.code, name: reg.name, lastTicketSeq: db.currentTicketSeq(reg.code) } });

    const isLogin = channel === 'auth:login' || channel === 'auth:verifyPassword';
    // Par caisse ET par utilisateur : un caissier qui se trompe ne bloque pas ses collègues.
    const limitKey = `${reg.code}:${String(args[0] || '').toLowerCase()}`;
    if (isLogin) {
      const lim = limiter.check(limitKey);
      if (!lim.ok) return send(res, 200, { result: { success: false, error: `Trop d'essais. Réessayez dans ${lim.retryInSec} s.` } });
    }

    try {
      const result = await guardedIpc.invoke(channel, { stationRegister: { code: reg.code, name: reg.name }, stationUser: user }, ...args);
      if (isLogin) limiter.record(limitKey, result?.success === true);
      return send(res, 200, { result: result === undefined ? null : result });
    } catch (err) {
      return send(res, 200, { error: err.message });
    }
  }

  async function onRequest(req, res) {
    try {
      if (req.method === 'GET' && req.url === '/ping') return send(res, 200, { app: 'stockflow', name: principalName(), version: appVersion });
      if (req.method === 'POST' && req.url === '/pair') return await handlePair(req, res);
      if (req.method === 'POST' && req.url === '/rpc') return await handleRpc(req, res);
      if (req.method === 'GET' && req.url === '/update/info') return handleUpdate(req, res, false);
      if (req.method === 'GET' && req.url === '/update/download') return handleUpdate(req, res, true);
      return send(res, 404, { error: 'Introuvable' });
    } catch (err) {
      return send(res, 400, { error: err.message });
    }
  }

  return {
    fingerprint,
    start() {
      if (httpsServer) return Promise.resolve();
      httpsServer = https.createServer({ key: tls.key, cert: tls.cert }, onRequest);
      httpsServer.on('error', (e) => console.error('[Poste principal] serveur :', e.message));
      httpsServer.listen(port, '0.0.0.0');

      udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      udp.on('message', (msg, rinfo) => {
        if (msg.toString() !== DISCOVER_MESSAGE) return;
        // id : un même Poste principal répond sur chacune de ses cartes réseau.
        const reply = Buffer.from(JSON.stringify({ app: 'stockflow', id: fingerprint.slice(0, 23), name: principalName(), port, version: appVersion }));
        udp.send(reply, rinfo.port, rinfo.address);
      });
      udp.on('error', (e) => console.error('[Poste principal] découverte :', e.message));
      udp.bind(discoveryPort);
      console.log(`[Poste principal] À l'écoute (HTTPS ${port}, découverte ${discoveryPort})`);
      return new Promise((resolve) => httpsServer.once('listening', resolve));
    },
    stop() {
      httpsServer?.close(); httpsServer = null;
      udp?.close(); udp = null;
    },
    /** Nouveau code d'appairage (remplace le précédent). */
    startPairing() {
      pairing = P.createPairingSession();
      return { code: pairing.code, expiresAt: pairing.expiresAt };
    },
    cancelPairing() { pairing = null; },
    /** Dernière caisse appairée (l'écran « Caisses » ferme le code et l'annonce). */
    lastPaired() { return lastPaired; },
  };
}

module.exports = { createPrincipalServer, DISCOVER_MESSAGE };
