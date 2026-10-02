/**
 * Envoi des e-mails de StockFlow (code de réinitialisation du mot de passe,
 * vérification de l'adresse) — docs/adr/0004.
 *
 * StockFlow ne contient aucun identifiant d'envoi : il demande au relais d'e-mails
 * d'OVOSO TECH (tools/mail-relay) d'envoyer un modèle fixe (« reset » ou « verify »)
 * avec un code. La clé du service d'envoi reste sur le relais.
 *
 * Développement : STOCKFLOW_MAIL_OUTBOX=<dossier> écrit les e-mails dans ce dossier
 * au lieu de les envoyer.
 */
const fs = require('fs');
const path = require('path');
const { MAIL_RELAY_URL } = require('../config/mail');

const TIMEOUT_MS = 15000;

function createMailer({ isDev, appVersion }) {
  const outbox = isDev ? process.env.STOCKFLOW_MAIL_OUTBOX : null;
  const relay = (isDev && process.env.STOCKFLOW_MAIL_RELAY_URL) || MAIL_RELAY_URL;

  /** @returns {Promise<{success: boolean, error?: string}>} */
  async function send({ to, template, code, shopName }) {
    const mail = { product: 'stockflow', version: appVersion, to, template, code, shopName: shopName || '' };
    if (outbox) {
      fs.mkdirSync(outbox, { recursive: true });
      fs.writeFileSync(path.join(outbox, `${Date.now()}-${template}.json`), JSON.stringify(mail, null, 2));
      return { success: true };
    }
    if (!relay) return { success: false, error: "L'envoi d'e-mails n'est pas encore disponible sur cette version." };
    try {
      const res = await fetch(relay, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mail),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.status === 429) return { success: false, error: 'Trop de demandes. Réessayez dans quelques minutes.' };
      if (!res.ok) return { success: false, error: "L'e-mail n'a pas pu être envoyé. Réessayez plus tard." };
      return { success: true };
    } catch {
      return { success: false, error: "Pas de connexion Internet : l'e-mail n'a pas pu être envoyé." };
    }
  }

  return { send };
}

module.exports = { createMailer };
