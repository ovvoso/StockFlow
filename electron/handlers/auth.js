module.exports = function register(ipcMain, db, log, getLicenseStatus) {
  ipcMain.handle('setup:needsSetup', () => db.needsSetup());
  ipcMain.handle('setup:createSuperAdmin', (_e, u, p, email) => {
    const r = db.createSuperAdmin(u, p, email);
    if (r.success) log('create', 'auth', `Super Admin "${u}" créé (setup initial)`, r.id, u);
    return r;
  });

  ipcMain.handle('auth:login', (_e, u, p) => {
    const r = db.login(u, p);
    if (r.success) log('login', 'auth', `Connexion de "${r.user.username}"`, r.user.id, r.user.username);
    else {
      // 3 échecs d'affilée ou plus : à surveiller (mot de passe deviné, compte partagé…).
      const n = db.recentLoginFailures(String(u || '')) + 1;
      log('login_fail', 'auth', `Échec de connexion pour "${u}"${n > 1 ? ` (${n} essais d'affilée)` : ''}`, null, String(u || ''), { alert: n >= 3 });
    }
    return r;
  });
  ipcMain.handle('auth:createUser', (_e, u, p, r) => {
    // Nombre de comptes limité selon la licence (docs/licences-fonctionnalites.md).
    const max = getLicenseStatus().license?.maxUsers ?? Infinity;
    if (db.getAllUsers().length >= max) {
      return { success: false, error: `Votre licence permet ${max} comptes utilisateurs au maximum. Passez à un niveau supérieur pour en ajouter.` };
    }
    const res = db.createUser(u, p, r);
    if (res.success) log('create', 'user', `Compte "${u}" créé (rôle: ${r})`);
    return res;
  });
  ipcMain.handle('auth:getUsers', () => db.getAllUsers());
  ipcMain.handle('auth:deleteUser', (_e, id) => {
    const u = db.getAllUsers().find(x => x.id === id);
    const res = db.deleteUser(id);
    if (res.success) log('delete', 'user', `Compte "${u?.username}" supprimé`);
    return res;
  });
  ipcMain.handle('auth:toggleActive', (_e, id) => {
    const res = db.toggleUserActive(id);
    if (res.success) {
      const u = db.getAllUsers().find(x => x.id === id);
      log('update', 'user', `Compte "${u?.username}" ${res.active ? 'activé' : 'désactivé'}`, null, null, {
        meta: { changes: [{ label: 'Compte', before: res.active ? 'désactivé' : 'actif', after: res.active ? 'actif' : 'désactivé' }] },
      });
    }
    return res;
  });
  ipcMain.handle('auth:changePassword', (_e, id, p) => {
    const u = db.getAllUsers().find(x => x.id === id);
    const res = db.changePassword(id, p);
    if (res.success) log('update', 'user', `Mot de passe changé pour "${u?.username}"`);
    return res;
  });
  // Vérifie le mot de passe sans logguer (utilisé par le verrou d'inactivité)
  ipcMain.handle('auth:verifyPassword', (_e, username, password) => {
    const r = db.login(username, password);
    return { success: r.success };
  });
};
