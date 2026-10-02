// Super Admin : adresse e-mail et mot de passe oublié (electron/auth/passwordReset.js).
const { createPasswordReset } = require('../auth/passwordReset');

module.exports = function register(ipcMain, db, log, mailer) {
  const reset = createPasswordReset({
    db,
    sendMail: mailer.send,
    shopName: () => db.getCompany()?.name || '',
  });

  ipcMain.handle('recovery:start', (_e, identifier) => reset.start(identifier));

  ipcMain.handle('recovery:finish', (_e, code, password) => {
    const r = reset.finish(code, password);
    if (r.success) log('update', 'auth', `Mot de passe du Super Admin « ${r.username} » réinitialisé par e-mail`, null, r.username);
    return r;
  });

  ipcMain.handle('auth:getEmail', (_e, userId) => {
    const u = db.getUserById(userId);
    return u ? { email: u.email, verified: !!u.email_verified } : null;
  });

  ipcMain.handle('auth:setEmail', (_e, userId, email) => {
    const r = db.setUserEmail(userId, email);
    if (r.success) log('update', 'auth', 'Adresse e-mail de récupération modifiée', userId);
    return r;
  });

  ipcMain.handle('auth:verifyEmailStart', (_e, userId) => reset.verifyStart(userId));
  ipcMain.handle('auth:verifyEmailFinish', (_e, userId, code) => reset.verifyFinish(userId, code));
};
