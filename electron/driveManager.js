// ============================================================
//  StockFlow — Google Drive Backup Manager
//  Credentials intégrés — l'utilisateur se connecte avec son Gmail
// ============================================================
const https = require('https');
const http  = require('http');
const fs    = require('fs');
const { BrowserWindow } = require('electron');

// ── Credentials OAuth2 intégrés (Desktop App) ────────────────
const { CLIENT_ID, CLIENT_SECRET } = require('./config/gdriveCredentials');

const REDIRECT_PORT = 42813;
const REDIRECT_URI  = `http://127.0.0.1:${REDIRECT_PORT}/oauth2callback`;
const SCOPES        = 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.metadata.readonly';
const FOLDER_NAME   = 'StockFlow Backups';
const MAX_BACKUPS   = 30;

// ── Requête HTTPS JSON ────────────────────────────────────────
function httpsApi(options, body) {
  return new Promise((resolve, reject) => {
    const req = https.request(options, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString();
        try { resolve({ status: res.statusCode, data: JSON.parse(raw) }); }
        catch { resolve({ status: res.statusCode, data: raw }); }
      });
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

// ── Téléchargement binaire vers fichier ──────────────────────
function httpsDownload(options, destPath) {
  return new Promise((resolve, reject) => {
    const req = https.request(options, res => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`HTTP ${res.statusCode}`)); }
      const ws = fs.createWriteStream(destPath);
      res.pipe(ws);
      ws.on('finish', () => ws.close(resolve));
      ws.on('error', reject);
    });
    req.on('error', reject);
    req.end();
  });
}

// ── URL d'autorisation ────────────────────────────────────────
function buildAuthUrl() {
  const p = new URLSearchParams({
    client_id: CLIENT_ID, redirect_uri: REDIRECT_URI,
    response_type: 'code', scope: SCOPES,
    access_type: 'offline', prompt: 'consent',
  });
  return `https://accounts.google.com/o/oauth2/auth?${p}`;
}

// ── Échange code → tokens ─────────────────────────────────────
async function exchangeCode(code) {
  const body = new URLSearchParams({
    client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
    code, redirect_uri: REDIRECT_URI, grant_type: 'authorization_code',
  }).toString();
  const res = await httpsApi({
    hostname: 'oauth2.googleapis.com', path: '/token', method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body) },
  }, body);
  if (res.status !== 200) throw new Error(res.data?.error_description || 'Échange de code échoué');
  return res.data;
}

// ── Rafraîchir le token ───────────────────────────────────────
async function doRefreshToken(refreshTok) {
  const body = new URLSearchParams({
    client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
    refresh_token: refreshTok, grant_type: 'refresh_token',
  }).toString();
  const res = await httpsApi({
    hostname: 'oauth2.googleapis.com', path: '/token', method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body) },
  }, body);
  if (res.status !== 200) throw new Error('Impossible de rafraîchir le token Google');
  return res.data;
}

// ── Obtenir un access token valide ───────────────────────────
async function getValidToken(getSetting, setSetting) {
  const refresh = getSetting('drive_refresh_token');
  if (!refresh) throw new Error('Non connecté à Google Drive');
  const expiry  = Number(getSetting('drive_token_expiry') || 0);
  let   access  = getSetting('drive_access_token');
  if (!access || Date.now() >= expiry - 300_000) {
    const tokens = await doRefreshToken(refresh);
    access = tokens.access_token;
    setSetting('drive_access_token', access);
    setSetting('drive_token_expiry', String(Date.now() + tokens.expires_in * 1000));
  }
  return access;
}

// ── Trouver ou créer le dossier StockFlow ────────────────────
async function ensureFolder(token) {
  const params = new URLSearchParams({
    q: `name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    fields: 'files(id)',
  });
  const res = await httpsApi({
    hostname: 'www.googleapis.com',
    path: `/drive/v3/files?${params}`,
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.data.files?.length > 0) return res.data.files[0].id;
  const body = JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' });
  const r = await httpsApi({
    hostname: 'www.googleapis.com', path: '/drive/v3/files', method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
  }, body);
  return r.data.id;
}

// ── Nettoyage : garde max MAX_BACKUPS ─────────────────────────
async function cleanupOldBackups(token, folderId) {
  const params = new URLSearchParams({
    q:       `'${folderId}' in parents and trashed=false`,
    orderBy: 'createdTime asc',
    fields:  'files(id,name,createdTime)',
    pageSize: '100',
  });
  const res = await httpsApi({
    hostname: 'www.googleapis.com',
    path: `/drive/v3/files?${params}`,
    headers: { Authorization: `Bearer ${token}` },
  });
  const files = res.data.files || [];
  if (files.length <= MAX_BACKUPS) return;
  const toDelete = files.slice(0, files.length - MAX_BACKUPS);
  for (const f of toDelete) {
    await httpsApi({
      hostname: 'www.googleapis.com', path: `/drive/v3/files/${f.id}`, method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
  }
}

// ─────────────────────────────────────────────────────────────
//  CONNEXION (OAuth2 — BrowserWindow + serveur local)
// ─────────────────────────────────────────────────────────────
function connect(getSetting, setSetting) {
  return new Promise((resolve, reject) => {
    let authWin = null;
    let settled = false;

    const done = (result, err) => {
      if (settled) return; settled = true;
      try { server.close(); } catch {}
      try { if (authWin && !authWin.isDestroyed()) authWin.destroy(); } catch {}
      if (err) reject(err); else resolve(result);
    };

    const server = http.createServer(async (req, res) => {
      const url   = new URL(req.url, `http://127.0.0.1:${REDIRECT_PORT}`);
      if (!url.pathname.includes('oauth2callback')) { res.end(); return; }
      const code  = url.searchParams.get('code');
      const error = url.searchParams.get('error');

      const html = ok => `<html><body style="font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#0f1118;color:#eaedf5">
        <div style="text-align:center">
          <div style="font-size:48px">${ok ? '✅' : '❌'}</div>
          <h2 style="margin:16px 0 8px">${ok ? 'Connexion réussie !' : 'Connexion annulée'}</h2>
          <p style="color:#6a7394">Vous pouvez fermer cette fenêtre.</p>
        </div><script>setTimeout(()=>window.close(),2000)</script></body></html>`;

      if (error) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html(false));
        done(null, new Error('Connexion annulée'));
        return;
      }

      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html(true));

      try {
        const tokens = await exchangeCode(code);
        const expiry  = Date.now() + tokens.expires_in * 1000;
        setSetting('drive_access_token',  tokens.access_token);
        setSetting('drive_refresh_token', tokens.refresh_token);
        setSetting('drive_token_expiry',  String(expiry));

        const me = await httpsApi({
          hostname: 'www.googleapis.com', path: '/oauth2/v2/userinfo',
          headers: { Authorization: `Bearer ${tokens.access_token}` },
        });
        const email = me.data.email || '';
        if (email) setSetting('drive_user_email', email);

        done({ success: true, email });
      } catch (err) { done(null, err); }
    });

    server.on('error', err => done(null, new Error(`Port ${REDIRECT_PORT} déjà utilisé`)));
    server.listen(REDIRECT_PORT, '127.0.0.1', () => {
      authWin = new BrowserWindow({
        width: 500, height: 680, title: 'Connexion Google Drive',
        webPreferences: { nodeIntegration: false, contextIsolation: true },
      });
      authWin.loadURL(buildAuthUrl());
      authWin.on('closed', () => done(null, new Error('Fenêtre fermée')));
    });
  });
}

// ─────────────────────────────────────────────────────────────
//  DÉCONNEXION
// ─────────────────────────────────────────────────────────────
function disconnect(setSetting) {
  ['drive_access_token','drive_refresh_token','drive_token_expiry',
   'drive_user_email','drive_last_upload','drive_last_upload_status'].forEach(k => setSetting(k,''));
}

// ─────────────────────────────────────────────────────────────
//  STATUT
// ─────────────────────────────────────────────────────────────
function getStatus(getSetting) {
  const refresh    = getSetting('drive_refresh_token');
  const lastUpload = getSetting('drive_last_upload');
  const lastStatus = getSetting('drive_last_upload_status') || 'success';
  return {
    connected:  !!refresh,
    email:      getSetting('drive_user_email') || null,
    lastUpload,
    lastUploadFormatted: lastUpload
      ? new Date(lastUpload).toLocaleDateString('fr-FR', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit', second:'2-digit' })
      : null,
    lastUploadStatus: lastStatus,
    autoBackup: getSetting('drive_auto_backup') || '0',
    autoBackupFreq: getSetting('drive_auto_backup_freq') || 'daily',
  };
}

// ─────────────────────────────────────────────────────────────
//  QUOTA DE STOCKAGE
// ─────────────────────────────────────────────────────────────
async function getStorageQuota(getSetting, setSetting) {
  const token = await getValidToken(getSetting, setSetting);
  const res   = await httpsApi({
    hostname: 'www.googleapis.com',
    path: '/drive/v3/about?fields=storageQuota',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status !== 200) throw new Error('Impossible de lire le quota Drive');
  const q = res.data.storageQuota || {};
  const used  = Number(q.usage || 0);
  const limit = Number(q.limit || 0);
  return {
    used, limit,
    usedFormatted:  fmtSize(used),
    limitFormatted: fmtSize(limit),
    percent: limit > 0 ? Math.min(100, Math.round(used / limit * 100)) : 0,
  };
}

// ─────────────────────────────────────────────────────────────
//  UPLOAD
// ─────────────────────────────────────────────────────────────
async function uploadBackup(dbPath, getSetting, setSetting) {
  if (!fs.existsSync(dbPath)) throw new Error('Fichier BDD introuvable');

  const token    = await getValidToken(getSetting, setSetting);
  const folderId = await ensureFolder(token);
  const ts       = new Date().toISOString().slice(0,19).replace(/:/g,'-');
  const fileName = `stockflow_backup_${ts}.db`;
  const content  = fs.readFileSync(dbPath);

  const boundary = 'SF_' + Date.now();
  const meta     = JSON.stringify({ name: fileName, parents: [folderId] });
  const body     = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`),
    Buffer.from(meta),
    Buffer.from(`\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`),
    content,
    Buffer.from(`\r\n--${boundary}--`),
  ]);

  const res = await httpsApi({
    hostname: 'www.googleapis.com',
    path: '/upload/drive/v3/files?uploadType=multipart&fields=id,name',
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
      'Content-Length': body.length,
    },
  }, body);

  if (res.status !== 200) throw new Error(`Erreur upload: ${res.status}`);

  const now = new Date().toISOString();
  setSetting('drive_last_upload', now);
  setSetting('drive_last_upload_status', 'success');

  // Nettoyage : garde max 30 backups
  try { await cleanupOldBackups(token, folderId); } catch {}

  return {
    success: true, fileName,
    uploadedAtFormatted: new Date(now).toLocaleDateString('fr-FR', {
      day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit', second:'2-digit',
    }),
  };
}

// ─────────────────────────────────────────────────────────────
//  LISTER LES BACKUPS (30 derniers)
// ─────────────────────────────────────────────────────────────
async function listBackups(getSetting, setSetting) {
  const token    = await getValidToken(getSetting, setSetting);
  const folderId = await ensureFolder(token);
  const params   = new URLSearchParams({
    q:       `'${folderId}' in parents and trashed=false`,
    orderBy: 'createdTime desc',
    fields:  'files(id,name,size,createdTime)',
    pageSize: '30',
  });
  const res = await httpsApi({
    hostname: 'www.googleapis.com',
    path: `/drive/v3/files?${params}`,
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status !== 200) throw new Error('Impossible de lister les fichiers Drive');
  const files = (res.data.files || []).map(f => ({
    id: f.id, name: f.name,
    size: Number(f.size || 0),
    sizeFormatted: fmtSize(Number(f.size || 0)),
    createdAt: f.createdTime,
    createdAtFormatted: new Date(f.createdTime).toLocaleDateString('fr-FR', {
      day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit', second:'2-digit',
    }),
  }));
  return { success: true, files };
}

// ─────────────────────────────────────────────────────────────
//  TÉLÉCHARGER + RESTAURER
// ─────────────────────────────────────────────────────────────
async function downloadAndRestore(fileId, dbPath, reloadDbFn, getSetting, setSetting, autoBackupFn) {
  const token   = await getValidToken(getSetting, setSetting);
  const tmpPath = dbPath + '.drive_tmp';
  if (autoBackupFn) autoBackupFn(dbPath);

  await httpsDownload({
    hostname: 'www.googleapis.com',
    path: `/drive/v3/files/${fileId}?alt=media`,
    headers: { Authorization: `Bearer ${token}` },
  }, tmpPath);

  const buf = fs.readFileSync(tmpPath);
  if (!buf.slice(0,15).toString('ascii').startsWith('SQLite format 3')) {
    fs.unlinkSync(tmpPath);
    throw new Error('Fichier Drive invalide');
  }
  fs.renameSync(tmpPath, dbPath);
  await reloadDbFn();
  return { success: true };
}

// ── Helper taille ─────────────────────────────────────────────
function fmtSize(b) {
  if (b < 1024)       return b + ' o';
  if (b < 1048576)    return (b / 1024).toFixed(1) + ' Ko';
  if (b < 1073741824) return (b / 1048576).toFixed(2) + ' Mo';
  return (b / 1073741824).toFixed(2) + ' Go';
}

// ─────────────────────────────────────────────────────────────
//  AUTO-BACKUP : vérifie si un backup est nécessaire
// ─────────────────────────────────────────────────────────────
async function checkAutoBackup(dbPath, getSetting, setSetting) {
  if (getSetting('drive_auto_backup') !== '1') return;
  const refresh = getSetting('drive_refresh_token');
  if (!refresh) return;

  const lastUpload = getSetting('drive_last_upload');
  const freq       = getSetting('drive_auto_backup_freq') || 'daily';
  const interval   = freq === 'weekly' ? 7 * 86400_000 : 86400_000;

  if (lastUpload && Date.now() - new Date(lastUpload).getTime() < interval) return;

  try {
    await uploadBackup(dbPath, getSetting, setSetting);
    console.log('[Drive] Auto-backup effectué');
  } catch (err) {
    setSetting('drive_last_upload_status', 'error');
    console.error('[Drive] Auto-backup échoué:', err.message);
  }
}

module.exports = {
  getStatus, connect, disconnect,
  uploadBackup, listBackups, downloadAndRestore,
  getStorageQuota, checkAutoBackup,
};
