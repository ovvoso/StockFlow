/**
 * Installations de StockFlow sur ce PC (docs/adr/0005).
 *
 * Chaque installation a son propre dossier : base, rôle du poste, licence, copie
 * locale et ventes en attente d'une caisse… Un petit fichier (installations.json)
 * désigne l'installation active ; StockFlow ne lit que son dossier. Changer
 * d'installation, c'est changer une ligne : rien n'est déplacé, rien n'est mélangé.
 *
 * Règles : une caisse peut repartir de zéro une seule fois (pour devenir Poste
 * principal ou Poste unique) ; au-delà, seul « Tout effacer et repartir à neuf »
 * (Super Admin) est possible. La première installation est le dossier d'origine.
 */
const fs = require('fs');
const path = require('path');

const META = 'installations.json';
const SUBDIR = 'installations';
const ROOT = 'root';
// Données métier d'une installation (copiées par la sauvegarde avant effacement).
const BUSINESS = ['stockflow.db', 'station.json', 'license-state.json', 'offline', 'archives', 'backups', 'station'];

function dirSize(p) {
  try {
    const st = fs.statSync(p);
    if (!st.isDirectory()) return st.size;
    return fs.readdirSync(p).reduce((n, f) => n + dirSize(path.join(p, f)), 0);
  } catch {
    return 0;
  }
}

function createInstallations(baseDir, { now = () => new Date() } = {}) {
  const metaFile = path.join(baseDir, META);
  const read = () => {
    try { return JSON.parse(fs.readFileSync(metaFile, 'utf8')); } catch { return null; }
  };
  const write = (meta) => {
    fs.mkdirSync(baseDir, { recursive: true });
    const tmp = `${metaFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(meta, null, 2));
    fs.renameSync(tmp, metaFile); // un seul changement, jamais à moitié écrit
  };
  // Installation existante d'avant cette version : son dossier est celui d'origine.
  const meta = () => read() || { active: ROOT, changeUsed: false, list: [{ id: ROOT, createdAt: null }] };
  const dirOf = (id) => (id === ROOT ? baseDir : path.join(baseDir, SUBDIR, id));

  /** Résumé lisible d'une installation : rôle et Poste principal (caisse). */
  function summary(id) {
    const dir = dirOf(id);
    let station = {};
    try { station = JSON.parse(fs.readFileSync(path.join(dir, 'station.json'), 'utf8')); } catch { /* aucun rôle */ }
    let pending = 0;
    try { pending = JSON.parse(fs.readFileSync(path.join(dir, 'offline', 'outbox.json'), 'utf8')).length; } catch { /* aucune */ }
    const entry = meta().list.find((x) => x.id === id) || { id };
    const size = id === ROOT
      ? fs.readdirSync(baseDir).filter((f) => f !== META && f !== SUBDIR).reduce((n, f) => n + dirSize(path.join(baseDir, f)), 0)
      : dirSize(dir);
    return {
      id, createdAt: entry.createdAt, role: station.role || null,
      registerCode: station.register?.code || null, principalName: station.principal?.name || null,
      hasDatabase: fs.existsSync(path.join(dir, 'stockflow.db')), pendingSales: pending, size,
    };
  }

  function newId(m) {
    let n = m.list.length + 1;
    while (m.list.some((x) => x.id === `installation-${n}`)) n += 1;
    return `installation-${n}`;
  }

  return {
    activeId: () => meta().active,
    activeDir: () => dirOf(meta().active),
    changeUsed: () => meta().changeUsed === true,
    current: () => summary(meta().active),
    previous: () => meta().list.filter((x) => x.id !== meta().active).map((x) => summary(x.id)),

    /** Une caisse peut repartir de zéro une seule fois. */
    canStartFresh() {
      return !this.changeUsed() && summary(meta().active).role === 'register';
    },

    /** Nouvelle installation vide, active au prochain démarrage ; l'ancienne reste intacte. */
    startFresh() {
      if (!this.canStartFresh()) throw new Error('START_FRESH_NOT_ALLOWED');
      const m = meta();
      const id = newId(m);
      fs.mkdirSync(dirOf(id), { recursive: true });
      write({ ...m, active: id, changeUsed: true, list: [...m.list, { id, createdAt: now().toISOString() }] });
      return id;
    },

    /** Effacement complet demandé : exécuté au prochain démarrage, avant d'ouvrir quoi que ce soit. */
    requestWipe() {
      write({ ...meta(), pendingWipe: true });
    },

    /**
     * Au démarrage : efface toutes les installations si c'était demandé, et repart sur
     * une installation neuve. Renvoie true si l'effacement a eu lieu.
     */
    performPendingWipe() {
      const m = read();
      if (!m?.pendingWipe) return false;
      for (const f of fs.readdirSync(baseDir)) {
        if (f === META) continue;
        try { fs.rmSync(path.join(baseDir, f), { recursive: true, force: true }); } catch (err) {
          console.error(`[Installations] ${f} non effacé :`, err.message);
        }
      }
      const id = 'installation-1';
      fs.mkdirSync(dirOf(id), { recursive: true });
      write({ active: id, changeUsed: false, wipedAt: now().toISOString(), list: [{ id, createdAt: now().toISOString() }] });
      return true;
    },

    /**
     * Réinstallation manuelle (et non mise à jour) d'une caisse qui peut encore
     * repartir de zéro : StockFlow demande « Reprendre » ou « Repartir de zéro ».
     * stamp : date du fichier laissé par l'installateur (null : pas de réinstallation).
     */
    reinstallPrompt(stamp) {
      if (!stamp) return false;
      const m = meta();
      if (m.installStamp === stamp) return false;
      return this.canStartFresh();
    },
    /** La réinstallation a été traitée (reprise ou nouveau départ). */
    acknowledgeInstall(stamp) {
      if (stamp) write({ ...meta(), installStamp: stamp });
    },

    /** Dossiers à copier dans la sauvegarde faite avant un effacement complet. */
    businessFiles() {
      return meta().list.flatMap((x) => BUSINESS
        .map((f) => ({ installation: x.id, name: f, path: path.join(dirOf(x.id), f) }))
        .filter((f) => fs.existsSync(f.path)));
    },
  };
}

module.exports = { createInstallations, ROOT };
