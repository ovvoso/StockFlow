/**
 * Appairage d'une Caisse reliée à un Poste principal (docs/adr/0003).
 *
 * Le code temporaire affiché sur le Poste principal ne circule jamais sur le réseau.
 * Chaque côté prouve qu'il le connaît par un HMAC qui lie aussi l'empreinte du
 * certificat TLS réellement vue par la caisse :
 *  - un faux Poste principal (autre certificat) ne peut pas produire la preuve attendue ;
 *  - un intermédiaire qui relaie la connexion présente son propre certificat : la preuve
 *    de la caisse, calculée sur cette empreinte-là, est rejetée par le vrai Poste principal.
 * Code de 8 caractères (~40 bits), valable 10 minutes, 5 essais.
 */

const crypto = require('crypto');

// Sans caractères ambigus (0/O, 1/I/L) : le code se recopie sans erreur.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const CODE_LENGTH = 8;
const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function generatePairingCode() {
  const bytes = crypto.randomBytes(CODE_LENGTH);
  let raw = '';
  for (const b of bytes) raw += ALPHABET[b % ALPHABET.length];
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

/** « k7p2 9qxm » → « K7P29QXM » */
function normalizeCode(code) {
  return String(code || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
}

function proof(role, code, nonce, fingerprint) {
  return crypto.createHmac('sha256', normalizeCode(code))
    .update(`${role}|${nonce}|${fingerprint}`)
    .digest('hex');
}

const caisseProof = (code, nonce, fp) => proof('caisse', code, nonce, fp);
const principalProof = (code, nonce, fp) => proof('principal', code, nonce, fp);

function safeEqual(a, b) {
  const x = Buffer.from(String(a), 'utf8');
  const y = Buffer.from(String(b), 'utf8');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function newNonce() { return crypto.randomBytes(16).toString('hex'); }
function newToken() { return crypto.randomBytes(32).toString('hex'); }
function hashToken(token) { return crypto.createHash('sha256').update(String(token)).digest('hex'); }

/** Empreinte SHA-256 d'un certificat PEM, au format de tls (« AB:CD:… »). */
function certFingerprint(pem) {
  return new crypto.X509Certificate(pem).fingerprint256;
}

/** Code d'appairage en cours sur le Poste principal : un seul à la fois. */
function createPairingSession(now = Date.now()) {
  return { code: generatePairingCode(), expiresAt: now + CODE_TTL_MS, attempts: 0 };
}

/**
 * Vérifie la preuve d'une caisse contre la session en cours.
 * @returns {{ ok: true } | { ok: false, error: string }}
 */
function checkCaissePairing(session, { nonce, proof: given }, fingerprint, now = Date.now()) {
  if (!session) return { ok: false, error: 'Aucun appairage en cours sur le Poste principal.' };
  if (now > session.expiresAt) return { ok: false, error: 'Le code a expiré. Générez-en un nouveau sur le Poste principal.' };
  if (session.attempts >= MAX_ATTEMPTS) return { ok: false, error: 'Trop d\'essais. Générez un nouveau code sur le Poste principal.' };
  session.attempts += 1;
  if (!nonce || !safeEqual(caisseProof(session.code, nonce, fingerprint), given)) {
    return { ok: false, error: 'Code incorrect.' };
  }
  return { ok: true };
}

module.exports = {
  ALPHABET, CODE_TTL_MS, MAX_ATTEMPTS,
  generatePairingCode, normalizeCode, caisseProof, principalProof, safeEqual,
  newNonce, newToken, hashToken, certFingerprint, createPairingSession, checkCaissePairing,
};
