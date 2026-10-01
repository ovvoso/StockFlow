/**
 * Caisse reliée : trouve le Poste principal sur le réseau local, s'y appaire, puis
 * lui transmet les actions de caisse (docs/adr/0003).
 */
const https = require('https');
const dgram = require('dgram');
const os = require('os');
const P = require('./pairing');
const { DISCOVERY_PORT } = require('./config');
const { DISCOVER_MESSAGE } = require('./server');

const RPC_TIMEOUT_MS = 8000;

/** Adresses de diffusion de chaque carte réseau (plus fiable que 255.255.255.255 seul). */
function broadcastAddresses() {
  const out = new Set(['255.255.255.255']);
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      const ip = i.address.split('.').map(Number);
      const mask = i.netmask.split('.').map(Number);
      out.add(ip.map((b, k) => (b & mask[k]) | (~mask[k] & 255)).join('.'));
    }
  }
  return [...out];
}

/** Réseaux IPv4 de ce poste : [adresse, masque] en entiers. */
function localSubnets() {
  const toInt = (ip) => ip.split('.').reduce((n, b) => ((n << 8) | Number(b)) >>> 0, 0);
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) out.push([toInt(i.address), toInt(i.netmask)]);
  }
  return { out, toInt };
}

/** Un même Poste principal répond sur chaque carte réseau : on garde l'adresse de notre réseau. */
function pickAddress(addresses) {
  const { out, toInt } = localSubnets();
  const sameNet = addresses.find((a) => out.some(([ip, mask]) => ((toInt(a) & mask) >>> 0) === ((ip & mask) >>> 0) && toInt(a) !== ip));
  return sameNet || addresses[0];
}

/** Postes principaux qui répondent sur le réseau local (un par poste). */
function discover(timeoutMs = 2500, port = DISCOVERY_PORT) {
  return new Promise((resolve) => {
    const found = new Map(); // id → { info, addresses }
    const sock = dgram.createSocket('udp4');
    sock.on('message', (msg, rinfo) => {
      try {
        const info = JSON.parse(msg.toString());
        if (info.app !== 'stockflow') return;
        const key = info.id || rinfo.address;
        const entry = found.get(key) || { info, addresses: [] };
        if (!entry.addresses.includes(rinfo.address)) entry.addresses.push(rinfo.address);
        found.set(key, entry);
      } catch { /* réponse étrangère : ignorée */ }
    });
    sock.on('error', () => {});
    sock.bind(() => {
      sock.setBroadcast(true);
      for (const addr of broadcastAddresses()) sock.send(DISCOVER_MESSAGE, port, addr);
    });
    setTimeout(() => {
      sock.close();
      resolve([...found.values()].map(({ info, addresses }) => ({ ...info, host: pickAddress(addresses), addresses })));
    }, timeoutMs);
  });
}

function request({ host, port, path, method = 'POST', body, headers = {}, ca, pin, timeoutMs = RPC_TIMEOUT_MS }) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = https.request({
      host, port, path, method,
      headers: { ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}), ...headers },
      // Avant appairage : on lit le certificat présenté (pin = false). Après : seul le
      // certificat épinglé est accepté (ca) ; le nom d'hôte est une adresse IP locale.
      ...(pin ? { ca, checkServerIdentity: () => undefined } : { rejectUnauthorized: false }),
      // Connexion neuve à chaque échange : après une coupure réseau, aucune connexion
      // « morte » gardée en réserve ne peut être réutilisée.
      agent: false,
      timeout: timeoutMs,
    }, (res) => {
      // Lu tout de suite : la connexion est libérée à la fin de la réponse.
      const cert = res.socket?.getPeerCertificate?.(true);
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        let json = {};
        try { json = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { /* corps non JSON */ }
        resolve({ status: res.statusCode, json, certRaw: cert?.raw });
      });
    });
    req.on('timeout', () => req.destroy(new Error('TIMEOUT')));
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

function derToPem(raw) {
  const b64 = raw.toString('base64').match(/.{1,64}/g).join('\n');
  return `-----BEGIN CERTIFICATE-----\n${b64}\n-----END CERTIFICATE-----\n`;
}

/**
 * Appairage avec le code affiché sur le Poste principal.
 * @returns {{ principal, register, token }} à mémoriser (config.savePairing)
 */
async function pair({ host, port, code, name, machineId, version }) {
  // 1. Certificat présenté par le poste joint.
  const ping = await request({ host, port, path: '/ping', method: 'GET' });
  if (ping.json.app !== 'stockflow' || !ping.certRaw) throw new Error('Ce poste n\'est pas un Poste principal StockFlow.');
  const certPem = derToPem(ping.certRaw);
  const fingerprint = P.certFingerprint(certPem);

  // 2. Preuve liée à ce certificat, envoyée sur une connexion qui n'accepte que lui.
  const nonce = P.newNonce();
  const r = await request({
    host, port, path: '/pair', ca: certPem, pin: true,
    body: { nonce, proof: P.caisseProof(code, nonce, fingerprint), name, machineId, version },
  });
  if (r.status !== 200) throw new Error(r.json.error || 'Appairage refusé.');

  // 3. Le Poste principal prouve à son tour qu'il connaît le code.
  if (!P.safeEqual(r.json.principalProof, P.principalProof(code, nonce, fingerprint))) {
    throw new Error('Le poste joint n\'a pas pu prouver son identité. Appairage annulé.');
  }
  return {
    principal: { host, port, name: r.json.principalName, certPem, fingerprint },
    register: r.json.register,
    token: r.json.token,
  };
}

/**
 * Transmet une action au Poste principal. Les erreurs réseau sont signalées par
 * err.code = 'PRINCIPAL_UNREACHABLE' (l'interface affiche « Poste principal injoignable »).
 */
async function rpc(pairing, version, channel, args, user = null) {
  let r;
  try {
    r = await request({
      host: pairing.principal.host,
      port: pairing.principal.port,
      path: '/rpc',
      ca: pairing.principal.certPem,
      pin: true,
      headers: {
        Authorization: `Bearer ${pairing.token}`,
        'X-StockFlow-Version': version,
        ...(user ? { 'X-StockFlow-User': encodeURIComponent(user) } : {}),
      },
      body: { channel, args },
    });
  } catch (err) {
    const e = new Error('PRINCIPAL_UNREACHABLE');
    e.detail = err.message;
    throw e;
  }
  if (r.status !== 200 || r.json.error) {
    throw new Error(r.json.code || r.json.error || `Erreur ${r.status}`);
  }
  return r.json.result;
}

/** Mise à jour déposée sur le Poste principal : { version, size, sha256 } ou null. */
async function updateInfo(pairing) {
  const r = await request({
    host: pairing.principal.host, port: pairing.principal.port, path: '/update/info', method: 'GET',
    ca: pairing.principal.certPem, pin: true, headers: { Authorization: `Bearer ${pairing.token}` },
  });
  return r.status === 200 ? r.json.result : null;
}

/**
 * Télécharge l'installateur depuis le Poste principal (liaison épinglée) et vérifie
 * son empreinte : un fichier altéré en route n'est jamais lancé.
 */
function downloadUpdate(pairing, dest, expected, onProgress = () => {}) {
  const fs = require('fs');
  const crypto = require('crypto');
  return new Promise((resolve, reject) => {
    const req = https.request({
      host: pairing.principal.host, port: pairing.principal.port, path: '/update/download', method: 'GET',
      ca: pairing.principal.certPem, checkServerIdentity: () => undefined,
      headers: { Authorization: `Bearer ${pairing.token}` },
    }, (res) => {
      if (res.statusCode !== 200) { res.resume(); reject(new Error('Mise à jour indisponible sur le Poste principal.')); return; }
      const hash = crypto.createHash('sha256');
      const out = fs.createWriteStream(dest);
      let received = 0;
      res.on('data', (chunk) => { hash.update(chunk); received += chunk.length; onProgress(received / expected.size); });
      res.pipe(out);
      out.on('finish', () => {
        if (hash.digest('hex') !== expected.sha256) {
          fs.rmSync(dest, { force: true });
          reject(new Error('Fichier de mise à jour altéré : installation annulée.'));
        } else resolve(dest);
      });
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end();
  });
}

module.exports = { discover, pair, rpc, updateInfo, downloadUpdate, broadcastAddresses };
