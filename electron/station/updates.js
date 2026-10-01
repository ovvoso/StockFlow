/**
 * Installateur mis à disposition des Caisses reliées par le Poste principal
 * (docs/adr/0003) : une seule mise à jour à faire dans le magasin, sans Internet.
 *
 * Le Super Admin désigne l'installateur de la version du Poste principal ; il est
 * copié dans le dossier du poste avec sa taille et son empreinte SHA-256. Une caisse
 * le télécharge sur la liaison chiffrée et épinglée, et vérifie l'empreinte.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const FILE = 'StockFlow-Setup.exe';
const META = 'update.json';

function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
  });
}

/** « StockFlow-Setup-3.0.0.exe » → « 3.0.0 » */
function versionFromName(name) {
  return path.basename(name).match(/(\d+\.\d+\.\d+)/)?.[1] || null;
}

function createUpdateStore(dir) {
  const file = path.join(dir, FILE);
  const metaFile = path.join(dir, META);

  return {
    /** { version, size, sha256, fileName } ou null */
    info() {
      try {
        const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
        return fs.existsSync(file) ? meta : null;
      } catch { return null; }
    },

    filePath() { return file; },

    /** Dépose l'installateur choisi ; il doit être de la version du Poste principal. */
    async publish(sourcePath, appVersion) {
      const version = versionFromName(sourcePath);
      if (!version) return { success: false, error: 'Choisissez un installateur « StockFlow-Setup-X.Y.Z.exe ».' };
      if (version !== appVersion) {
        return { success: false, error: `Cet installateur est en version ${version}, ce poste en version ${appVersion}. Les caisses doivent avoir la même version que le Poste principal.` };
      }
      fs.mkdirSync(dir, { recursive: true });
      fs.copyFileSync(sourcePath, file);
      const meta = { version, size: fs.statSync(file).size, sha256: await sha256File(file), fileName: path.basename(sourcePath) };
      fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2));
      return { success: true, update: meta };
    },
  };
}

module.exports = { createUpdateStore, sha256File, versionFromName };
