# Relais d'e-mails StockFlow

Envoie les codes « mot de passe oublié » et « vérification de l'adresse » du Super Admin
(voir [ADR 0004](../../docs/adr/0004-mot-de-passe-oublie-par-e-mail.md)). À installer **une
seule fois** par OVOSO TECH ; ensuite chaque client réinitialise son mot de passe seul.

Coût : gratuit (Cloudflare Workers : 100 000 requêtes/jour ; Brevo : 300 e-mails/jour).

## 1. Brevo (service d'envoi)

1. Créer un compte sur brevo.com.
2. **Expéditeurs** : ajouter et vérifier l'adresse d'envoi (ex. `no-reply@ovoso.tech`, ou une
   adresse Gmail d'OVOSO TECH si le domaine n'est pas encore prêt).
3. **SMTP & API › Clés API** : créer une clé. Ne la mettre **jamais** dans le code.

## 2. Cloudflare (relais)

Depuis ce dossier, avec Node installé :

```bash
npx wrangler login
npx wrangler deploy
npx wrangler secret put BREVO_API_KEY
npx wrangler secret put SENDER_EMAIL
```

`deploy` affiche l'adresse du relais, par exemple
`https://stockflow-mail-relay.ovoso.workers.dev`. Les deux `secret put` demandent la valeur
à coller (elle n'est ni affichée ni enregistrée dans un fichier).

Changer d'expéditeur plus tard (ex. adresse professionnelle) : la vérifier dans Brevo, puis
`npx wrangler secret put SENDER_EMAIL`. Aucune mise à jour de StockFlow n'est nécessaire.

## 3. StockFlow

Inscrire cette adresse dans `electron/config/mail.js` (`MAIL_RELAY_URL`), puis publier une
version. Ce n'est pas un secret : le relais n'envoie que des codes StockFlow, sur des modèles
fixes, avec une limite par adresse et par poste.

## Tester sans relais (développement)

`STOCKFLOW_MAIL_OUTBOX=<dossier>` : StockFlow écrit les e-mails dans ce dossier au lieu de
les envoyer. `STOCKFLOW_MAIL_RELAY_URL` : utiliser un autre relais (développement uniquement).
