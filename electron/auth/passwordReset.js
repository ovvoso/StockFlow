/**
 * Mot de passe oublié, réinitialisé par le Super Admin lui-même grâce à un code
 * reçu sur son adresse e-mail (docs/adr/0004). Aussi : vérification de l'adresse.
 *
 * Le code (6 chiffres) n'est jamais conservé en clair : seule son empreinte l'est.
 * Il expire après 15 minutes et 5 essais ; un nouvel envoi attend 60 secondes.
 */
const crypto = require('crypto');

const CODE_TTL_MS = 15 * 60 * 1000;
const RESEND_DELAY_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const MIN_PASSWORD = 6;

const hash = (code, salt) => crypto.createHash('sha256').update(`${salt}:${code}`).digest('hex');

function maskEmail(email) {
  const [name, domain] = String(email).split('@');
  return `${name.slice(0, 1)}${'•'.repeat(Math.max(2, name.length - 1))}@${domain}`;
}

function createPasswordReset({ db, sendMail, shopName = () => '', now = () => Date.now() }) {
  const load = (key) => {
    try { return JSON.parse(db.getSetting(key) || 'null'); } catch { return null; }
  };
  const store = (key, v) => db.setSetting(key, v ? JSON.stringify(v) : '');

  async function sendCode(key, user, template) {
    const prev = load(key);
    if (prev && prev.userId === user.id && now() - prev.sentAt < RESEND_DELAY_MS) {
      return { success: false, error: 'Un code vient d\'être envoyé. Patientez une minute avant d\'en redemander un.' };
    }
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const salt = crypto.randomBytes(8).toString('hex');
    const sent = await sendMail({ to: user.email, template, code, shopName: shopName() });
    if (!sent.success) return sent;
    store(key, { userId: user.id, salt, hash: hash(code, salt), sentAt: now(), attempts: 0 });
    return { success: true, maskedEmail: maskEmail(user.email) };
  }

  function checkCode(key, code, userId) {
    const p = load(key);
    if (!p || (userId != null && p.userId !== userId)) return { success: false, error: 'Demandez d\'abord un code.' };
    if (now() - p.sentAt > CODE_TTL_MS) { store(key, null); return { success: false, error: 'Ce code a expiré. Demandez-en un nouveau.' }; }
    if (p.attempts >= MAX_ATTEMPTS) { store(key, null); return { success: false, error: 'Trop d\'essais. Demandez un nouveau code.' }; }
    const given = Buffer.from(hash(String(code || '').trim(), p.salt));
    if (!crypto.timingSafeEqual(given, Buffer.from(p.hash))) {
      store(key, { ...p, attempts: p.attempts + 1 });
      return { success: false, error: 'Code incorrect.' };
    }
    store(key, null);
    return { success: true, userId: p.userId };
  }

  /** Mot de passe oublié : code envoyé à l'adresse du Super Admin. */
  async function start(identifier) {
    const user = db.findUserForReset(identifier);
    if (!user || user.role !== 'superadmin') {
      return { success: false, error: 'Seul le Super Admin réinitialise son mot de passe par e-mail. Admins et Utilisateurs : demandez-lui de le changer.' };
    }
    if (!user.email) {
      return { success: false, error: 'Aucune adresse e-mail n\'est enregistrée pour ce compte.' };
    }
    return sendCode('password_reset', user, 'reset');
  }

  function finish(code, password) {
    if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
      return { success: false, error: `Mot de passe : ${MIN_PASSWORD} caractères minimum.` };
    }
    const c = checkCode('password_reset', code);
    if (!c.success) return c;
    const user = db.getUserById(c.userId);
    db.changePassword(user.id, password);
    // Le code est arrivé dans la boîte : l'adresse est donc la bonne.
    db.markEmailVerified(user.id);
    return { success: true, username: user.username };
  }

  /** Vérification de l'adresse saisie (Paramètres › Sécurité). */
  async function verifyStart(userId) {
    const user = db.getUserById(userId);
    if (!user?.email) return { success: false, error: 'Enregistrez d\'abord une adresse e-mail.' };
    return sendCode('email_verify', user, 'verify');
  }

  function verifyFinish(userId, code) {
    const c = checkCode('email_verify', code, userId);
    if (c.success) db.markEmailVerified(userId);
    return c.success ? { success: true } : c;
  }

  return { start, finish, verifyStart, verifyFinish };
}

module.exports = { createPasswordReset, maskEmail };
