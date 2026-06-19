const bcrypt = require('bcryptjs');
const { getDb, save, queryAll, queryOne, run, lastId } = require('./db');

function isSetupComplete() {
  const s = queryOne("SELECT value FROM settings WHERE key = 'setup_complete'");
  return s && s.value === 'true';
}

function needsSetup() {
  return queryAll("SELECT id FROM users WHERE role = 'superadmin'").length === 0;
}

function completeSetup() {
  getDb().run("INSERT OR REPLACE INTO settings (key, value) VALUES ('setup_complete', 'true')");
  save();
}

function createSuperAdmin(username, password) {
  try {
    const hash = bcrypt.hashSync(password, 10);
    getDb().run("INSERT INTO users (username, password_hash, role, active) VALUES (?, ?, 'superadmin', 1)",
      [username, hash]);
    save();
    completeSetup();
    return { success: true, id: lastId() };
  } catch (e) {
    return { success: false, error: e.message.includes('UNIQUE') ? 'Ce nom existe déjà' : e.message };
  }
}

function login(username, password) {
  const user = queryOne('SELECT * FROM users WHERE username = ?', [username]);
  if (!user) return { success: false, error: 'Utilisateur introuvable' };
  if (!user.active) return { success: false, error: 'Compte désactivé. Contactez un administrateur.' };
  if (!bcrypt.compareSync(password, user.password_hash))
    return { success: false, error: 'Mot de passe incorrect' };
  return {
    success: true,
    user: { id: user.id, username: user.username, role: user.role },
  };
}

function createUser(username, password, role) {
  try {
    if (!['admin', 'user'].includes(role)) role = 'user';
    const hash = bcrypt.hashSync(password, 10);
    getDb().run('INSERT INTO users (username, password_hash, role, active) VALUES (?, ?, ?, 1)',
      [username, hash, role]);
    save();
    return { success: true, id: lastId() };
  } catch (e) {
    return { success: false, error: e.message.includes('UNIQUE') ? 'Ce nom existe déjà' : e.message };
  }
}

function getAllUsers() {
  return queryAll('SELECT id, username, role, active, created_at FROM users ORDER BY role, username');
}

function toggleUserActive(id) {
  const user = queryOne('SELECT role, active FROM users WHERE id = ?', [id]);
  if (!user) return { success: false, error: 'Utilisateur introuvable' };
  if (user.role === 'superadmin') return { success: false, error: 'Impossible de modifier le Super Admin' };
  run('UPDATE users SET active = ? WHERE id = ?', [user.active ? 0 : 1, id]);
  return { success: true, active: !user.active };
}

function deleteUser(id) {
  const user = queryOne('SELECT role FROM users WHERE id = ?', [id]);
  if (!user) return { success: false, error: 'Introuvable' };
  if (user.role === 'superadmin') return { success: false, error: 'Impossible de supprimer le Super Admin' };
  run('DELETE FROM users WHERE id = ?', [id]);
  return { success: true };
}

function changePassword(id, newPassword) {
  const hash = bcrypt.hashSync(newPassword, 10);
  run('UPDATE users SET password_hash = ? WHERE id = ?', [hash, id]);
  return { success: true };
}

module.exports = {
  needsSetup, isSetupComplete, completeSetup, createSuperAdmin,
  login, createUser, getAllUsers, toggleUserActive, deleteUser, changePassword,
};
