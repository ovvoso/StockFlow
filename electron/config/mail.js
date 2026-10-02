// Adresse du relais d'e-mails d'OVOSO TECH (tools/mail-relay). Ce n'est pas un
// secret : la clé du service d'envoi reste sur le relais, jamais dans l'exe.
// Vide tant que le relais n'est pas déployé : StockFlow l'indique à l'utilisateur.
module.exports = { MAIL_RELAY_URL: '' };
