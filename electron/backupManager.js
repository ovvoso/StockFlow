// ============================================================
//  StockFlow — Gestionnaire de Sauvegardes
//  Backup vers fichier, restauration, auto-backup, historique
// ============================================================
const path = require('path');
const fs = require('fs');
const { app, dialog } = require('electron');

// Dossier par défaut pour les auto-backups
function getAutoBackupDir() {
  const dir = path.join(app.getPath('userData'), 'backups');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// ── Timestamp pour les noms de fichiers ──────────────────────
function timestamp() {
  const d = new Date();
  return d.toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

// ── Taille fichier lisible ───────────────────────────────────
function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' o';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' Ko';
  return (bytes / 1048576).toFixed(1) + ' Mo';
}

// ── Info sur la BDD actuelle ─────────────────────────────────
function getDbInfo(dbPath) {
  if (!dbPath || !fs.existsSync(dbPath)) return null;
  const stats = fs.statSync(dbPath);
  return {
    path: dbPath,
    size: stats.size,
    sizeFormatted: formatSize(stats.size),
    lastModified: stats.mtime.toISOString(),
    lastModifiedFormatted: stats.mtime.toLocaleDateString('fr-FR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    }),
  };
}

// =============================================================
//  SAUVEGARDE MANUELLE (choix de l'emplacement)
// =============================================================
async function backupToFile(dbPath) {
  if (!dbPath || !fs.existsSync(dbPath)) {
    return { success: false, error: 'Base de données introuvable' };
  }

  const defaultName = `StockFlow_Backup_${timestamp()}.db`;

  const { filePath } = await dialog.showSaveDialog({
    title: 'Enregistrer la sauvegarde',
    defaultPath: defaultName,
    filters: [
      { name: 'Base de données SQLite', extensions: ['db'] },
      { name: 'Tous les fichiers', extensions: ['*'] },
    ],
    properties: ['createDirectory'],
  });

  if (!filePath) return { success: false, error: 'Annulé' };

  try {
    fs.copyFileSync(dbPath, filePath);
    const info = fs.statSync(filePath);
    return {
      success: true,
      path: filePath,
      size: formatSize(info.size),
    };
  } catch (err) {
    return { success: false, error: `Erreur de copie: ${err.message}` };
  }
}

// =============================================================
//  SAUVEGARDE AUTOMATIQUE (dans le dossier userData/backups)
// =============================================================
function autoBackup(dbPath) {
  if (!dbPath || !fs.existsSync(dbPath)) return { success: false };

  const dir = getAutoBackupDir();
  const fileName = `auto_${timestamp()}.db`;
  const destPath = path.join(dir, fileName);

  try {
    fs.copyFileSync(dbPath, destPath);

    // Garder maximum 10 auto-backups (supprimer les plus anciens)
    const files = fs.readdirSync(dir)
      .filter(f => f.startsWith('auto_') && f.endsWith('.db'))
      .sort()
      .reverse();

    if (files.length > 10) {
      for (const old of files.slice(10)) {
        try { fs.unlinkSync(path.join(dir, old)); } catch {}
      }
    }

    console.log(`[StockFlow Backup] Auto-backup → ${destPath}`);
    return { success: true, path: destPath };
  } catch (err) {
    console.error('[StockFlow Backup] Erreur auto-backup:', err.message);
    return { success: false, error: err.message };
  }
}

// =============================================================
//  LISTER LES SAUVEGARDES AUTOMATIQUES
// =============================================================
function listAutoBackups() {
  const dir = getAutoBackupDir();
  try {
    const files = fs.readdirSync(dir)
      .filter(f => f.endsWith('.db'))
      .map(f => {
        const fullPath = path.join(dir, f);
        const stats = fs.statSync(fullPath);
        // Extraire la date du nom du fichier
        const dateMatch = f.match(/(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2})/);
        let dateStr = stats.mtime.toISOString();
        if (dateMatch) {
          dateStr = dateMatch[1].replace(/T/, ' ').replace(/-/g, (m, offset) => offset > 9 ? ':' : '-');
        }
        return {
          name: f,
          path: fullPath,
          size: stats.size,
          sizeFormatted: formatSize(stats.size),
          date: stats.mtime.toISOString(),
          dateFormatted: stats.mtime.toLocaleDateString('fr-FR', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit',
          }),
          isAuto: f.startsWith('auto_'),
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    return { success: true, backups: files };
  } catch (err) {
    return { success: true, backups: [] };
  }
}

// =============================================================
//  RESTAURATION DEPUIS UN FICHIER
// =============================================================
async function restoreFromFile(dbPath, reloadDbFn) {
  const { filePaths } = await dialog.showOpenDialog({
    title: 'Sélectionner une sauvegarde à restaurer',
    filters: [
      { name: 'Base de données SQLite', extensions: ['db'] },
      { name: 'Tous les fichiers', extensions: ['*'] },
    ],
    properties: ['openFile'],
  });

  if (!filePaths || filePaths.length === 0) {
    return { success: false, error: 'Annulé' };
  }

  const sourcePath = filePaths[0];

  // Vérifier que c'est un fichier valide
  try {
    const buf = fs.readFileSync(sourcePath);
    // Vérifier la signature SQLite (16 premiers octets)
    const header = buf.slice(0, 16).toString('ascii');
    if (!header.startsWith('SQLite format 3')) {
      return { success: false, error: 'Ce fichier n\'est pas une base de données SQLite valide' };
    }
  } catch (err) {
    return { success: false, error: `Impossible de lire le fichier: ${err.message}` };
  }

  // Créer un backup automatique avant restauration
  autoBackup(dbPath);

  try {
    // Copier le fichier de restauration
    fs.copyFileSync(sourcePath, dbPath);

    // Recharger la BDD en mémoire
    await reloadDbFn();

    const info = fs.statSync(dbPath);
    return {
      success: true,
      size: formatSize(info.size),
      source: path.basename(sourcePath),
    };
  } catch (err) {
    return { success: false, error: `Erreur de restauration: ${err.message}` };
  }
}

// =============================================================
//  RESTAURATION DEPUIS UN AUTO-BACKUP
// =============================================================
async function restoreFromAutoBackup(backupPath, dbPath, reloadDbFn) {
  if (!fs.existsSync(backupPath)) {
    return { success: false, error: 'Fichier de sauvegarde introuvable' };
  }

  // Backup avant restauration
  autoBackup(dbPath);

  try {
    fs.copyFileSync(backupPath, dbPath);
    await reloadDbFn();

    return {
      success: true,
      source: path.basename(backupPath),
    };
  } catch (err) {
    return { success: false, error: `Erreur: ${err.message}` };
  }
}

// =============================================================
//  SUPPRIMER UN BACKUP
// =============================================================
function deleteBackup(backupPath) {
  try {
    if (fs.existsSync(backupPath)) {
      fs.unlinkSync(backupPath);
    }
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

module.exports = {
  getDbInfo,
  backupToFile,
  autoBackup,
  listAutoBackups,
  restoreFromFile,
  restoreFromAutoBackup,
  deleteBackup,
};
