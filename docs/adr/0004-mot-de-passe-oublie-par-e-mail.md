# Mot de passe du Super Admin oublié : code par e-mail, via un relais d'OVOSO TECH

Le Super Admin est le seul à pouvoir changer les mots de passe : s'il oublie le sien, personne n'administre plus le logiciel. Il le réinitialise **lui-même**, sans intervention d'OVOSO TECH : StockFlow envoie un code à 6 chiffres à son **E-mail de récupération** (saisi à l'installation, vérifiable dans Paramètres › Sécurité), et le code permet de choisir un nouveau mot de passe.

StockFlow n'envoie pas l'e-mail lui-même : il appelle un **relais** d'OVOSO TECH (tools/mail-relay, Cloudflare Worker) qui détient la clé du service d'envoi (Brevo) et n'expédie que des modèles fixes contenant un code.

## Considered Options

- **Code signé par OVOSO TECH à la demande** : OVOSO devrait intervenir à chaque oubli, chez chaque client. Écarté.
- **Identifiants SMTP ou clé d'API dans l'exe** : un secret distribué avec le logiciel peut être extrait et servir à envoyer du spam au nom d'OVOSO ; GitHub bloque aussi les secrets dans le dépôt. Écarté.
- **SMTP propre à chaque client** (sa boîte Gmail) : réglage technique hors de portée d'un commerçant. Écarté.
- **Relais d'OVOSO TECH avec modèles fixes** : aucun secret dans l'exe, gratuit, et le relais ne peut servir qu'à envoyer un code StockFlow. Retenu.

## Consequences

- Il faut **Internet** au moment de la réinitialisation (pas pour le reste du logiciel).
- Le code n'est conservé que sous forme d'empreinte ; il expire après 15 minutes et 5 essais ; un nouvel envoi attend 60 secondes ; le relais limite aussi les envois par adresse et par poste.
- Seul le Super Admin se réinitialise par e-mail ; il change lui-même les mots de passe des Admins et Utilisateurs.
- Une Caisse reliée n'affiche pas le lien : les comptes sont sur le Poste principal.
- Un Super Admin créé avant cette version voit un rappel tant qu'il n'a pas d'adresse.
