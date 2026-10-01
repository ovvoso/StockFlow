/**
 * Rôle du poste (CONTEXT.md) et, pour une Caisse reliée, son rattachement au
 * Poste principal. Fichier local station.json : une Caisse reliée n'a pas de base.
 * La clé secrète de la caisse est chiffrée par Windows (safeStorage / DPAPI).
 */
const fs = require('fs');
const path = require('path');

const HTTPS_PORT = 47800;
const DISCOVERY_PORT = 47801;
const ROLES = ['single', 'principal', 'register'];

function createStationConfig({ userDataDir, safeStorage }) {
  const file = path.join(userDataDir, 'station.json');

  function read() {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; }
  }
  function write(data) {
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
  }

  function encrypt(text) {
    if (safeStorage?.isEncryptionAvailable()) return { enc: safeStorage.encryptString(text).toString('base64') };
    return { plain: text };
  }
  function decrypt(stored) {
    if (!stored) return null;
    if (stored.enc) return safeStorage.decryptString(Buffer.from(stored.enc, 'base64'));
    return stored.plain || null;
  }

  return {
    /** Rôle à redemander au démarrage (caisse désappairée), même si une base existe. */
    isRoleChoicePending() { return read().roleChoicePending === true; },

    /** null : installation neuve, rôle encore à choisir. */
    getRole() { return ROLES.includes(read().role) ? read().role : null; },

    setRole(role) {
      if (!ROLES.includes(role)) throw new Error(`Rôle inconnu : ${role}`);
      const data = read();
      data.role = role;
      delete data.roleChoicePending;
      if (role !== 'register') { delete data.principal; delete data.register; delete data.token; }
      write(data);
    },

    /** Rattachement d'une Caisse reliée, après un appairage réussi. */
    savePairing({ principal, register, token }) {
      write({ ...read(), role: 'register', principal, register, token: encrypt(token) });
    },

    /** Caisse révoquée ou déplacée : retour au choix du rôle. */
    forgetPairing() {
      const { local } = read();
      write({ ...(local ? { local } : {}), roleChoicePending: true });
    },

    /** Le Poste principal a changé d'adresse sur le réseau (ex. après une coupure). */
    updatePrincipalHost(host) {
      const data = read();
      if (data.principal) { data.principal.host = host; write(data); }
    },

    getPairing() {
      const data = read();
      if (data.role !== 'register' || !data.principal || !data.token) return null;
      return { principal: data.principal, register: data.register, token: decrypt(data.token) };
    },

    /** Préférences propres au poste (ex. thème) : jamais envoyées au Poste principal. */
    getLocal(key) { return read().local?.[key] ?? null; },
    setLocal(key, value) {
      const data = read();
      data.local = { ...(data.local || {}), [key]: value };
      write(data);
    },
  };
}

module.exports = { createStationConfig, HTTPS_PORT, DISCOVERY_PORT, ROLES };
