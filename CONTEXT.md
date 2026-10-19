# StockFlow

Logiciel de gestion de stock et de caisse pour PME, édité par OVOSO TECH, installé en monoposte et débloqué par une licence émise avec OVOSO License Manager.

## Language

### Licence

**Licence**:
Fichier signé par OVOSO TECH qui autorise un poste précis à utiliser StockFlow, pour un type de licence donné.
_Avoid_: clé, clé de licence, code d'activation

**Type de licence**:
Niveau commercial d'une licence : Essai simple, Essai Entreprise, Standard, Pro ou Entreprise. Il détermine les fonctionnalités accessibles.
_Avoid_: plan, offre, édition

**Essai**:
Licence de type Essai simple (7 jours) ou Essai Entreprise (3 jours), émise par OVOSO TECH pour un poste ; elle n'est jamais générée automatiquement par le logiciel.
_Avoid_: trial, version d'évaluation, démo

**Licence limitée**:
Licence Standard, Pro ou Entreprise qui porte une date de fin ; sans date de fin, elle est **illimitée**. Un essai est toujours limité.
_Avoid_: abonnement, licence temporaire

**Identifiant machine**:
Empreinte du poste, communiquée par le client à OVOSO TECH pour qu'une licence soit émise pour ce poste.
_Avoid_: machine ID, numéro de série, empreinte

**Activation**:
Import d'une licence valide sur le poste auquel elle est destinée.
_Avoid_: enregistrement, inscription

**Licence expirée**:
État d'une licence limitée dont la date de fin est passée ; le logiciel est alors bloqué jusqu'à l'import d'une nouvelle licence.
_Avoid_: écran de verrouillage (réservé au verrou d'inactivité)

**Renouvellement**:
Import d'une nouvelle licence pour le même poste, qui remplace immédiatement la précédente ; il sert aussi à changer de type de licence.
_Avoid_: réactivation, mise à niveau, upgrade

**Date incohérente**:
État où l'horloge du poste est revenue en arrière par rapport à la date la plus récente vue par StockFlow ; le logiciel est bloqué jusqu'à ce que la date soit corrigée.
_Avoid_: fraude, manipulation de date

### Accès

**Journal d'activité**:
Trace de ce qui a été fait, par qui, quand et depuis quel poste (Poste principal ou Caisse reliée), y compris les opérations faites hors ligne. Il ne s'efface pas : au-delà d'un an, il est archivé.
_Avoid_: historique, logs, audit

**À surveiller**:
Marque d'une entrée du Journal d'activité qui demande l'attention du gérant (échecs de connexion répétés, vente annulée, écart de caisse, sortie d'espèces, vente au-delà du stock, changement de prix, opération hors ligne refusée, caisse révoquée).
_Avoid_: alerte, suspect, anomalie

**Verrou d'inactivité**:
Blocage de la session après une période sans activité ; l'utilisateur connecté retape son mot de passe pour reprendre.
_Avoid_: écran de verrouillage (ambigu avec licence expirée), mise en veille

**Super Admin**:
Premier compte créé à l'installation, propriétaire du logiciel ; il configure le système et crée les Admins.
_Avoid_: premier administrateur, propriétaire, root

**E-mail de récupération**:
Adresse du Super Admin, saisie à l'installation, où StockFlow envoie un code à 6 chiffres pour réinitialiser son mot de passe oublié.
_Avoid_: e-mail de secours, mail admin

**Admin**:
Compte de gestion complète de la boutique, créé par le Super Admin.
_Avoid_: gérant, manager

**Utilisateur**:
Compte limité aux opérations courantes, typiquement un caissier.
_Avoid_: caissier, employé, opérateur

**CGU**:
Conditions générales d'utilisation de StockFlow, acceptées une fois par installation puis à nouveau quand leur version change.
_Avoid_: conditions d'utilisation, contrat de licence, EULA

### Entreprise

**Profil entreprise**:
Identité unique de l'entité commerciale qui utilise StockFlow : raison sociale, logo, identifiants légaux, devise et message des reçus.
_Avoid_: infos boutique, paramètres société, magasin

**Boutique**:
Point de vente de l'entreprise, avec son propre nom, adresse et téléphone ; une entreprise peut en avoir plusieurs, la première étant la Boutique principale.
_Avoid_: magasin, succursale, point de vente, store

**Caisse**:
Poste qui encaisse les ventes, identifié par un code court (C1, C2…) et un nom ; chaque installation de StockFlow est une caisse.
_Avoid_: terminal, point d'encaissement, POS

**Rôle du poste**:
Façon dont une installation de StockFlow participe au magasin, choisie à l'installation : Poste unique, Poste principal ou Caisse reliée. Un même logiciel tient les trois rôles.
_Avoid_: mode d'installation, type de poste, édition

**Poste unique**:
Installation autonome qui garde ses propres données et sert de caisse ; le cas de la petite boutique.
_Avoid_: mode local, standalone

**Poste principal**:
Installation qui garde les données de tout le magasin, porte la licence et d'où le Super Admin paramètre et suit les caisses ; elle peut aussi être une caisse.
_Avoid_: serveur, maître, poste central, back-office

**Caisse reliée**:
Installation sans données propres qui vend en passant par le Poste principal du même réseau local.
_Avoid_: client, terminal, esclave, caisse secondaire

**Vente hors ligne**:
Vente faite par une Caisse reliée pendant que le Poste principal est injoignable ; gardée sur la caisse puis envoyée au retour de la connexion.
_Avoid_: mode dégradé, vente différée

**Appairage**:
Rattachement d'une Caisse reliée à un Poste principal au moyen d'un code temporaire affiché sur le Poste principal.
_Avoid_: jumelage, connexion, enregistrement

**Installation**:
Ensemble des données de StockFlow propres à un rôle de poste sur un PC (base, rôle, licence, copie locale d'une caisse). Un PC peut garder une ancienne installation de côté ; une seule est active.
_Avoid_: profil, session, instance

**Repartir de zéro**:
Pour une Caisse reliée, démarrer une Installation neuve en gardant l'ancienne de côté ; possible une seule fois par PC (par exemple pour devenir Poste principal).
_Avoid_: réinitialiser, remettre à zéro, formater

**Tout effacer et repartir à neuf**:
Suppression de toutes les Installations d'un PC par le Super Admin, après une sauvegarde complète proposée ; seul moyen de changer de nouveau le rôle d'un poste.
_Avoid_: formatage, purge, réinitialisation d'usine

### Stock

**Inventaire**:
Comptage physique des articles en rayon (un scan = une unité, ou quantité saisie) ; sa validation aligne le stock sur le compté et conserve les écarts. Les produits non comptés gardent leur stock.
_Avoid_: recensement, comptage de stock

### Argent en caisse

**Session de caisse**:
Service d'un caissier sur une caisse, de son ouverture (avec un fond de caisse) à sa clôture ; chaque vente du Mode Caisse appartient à une session.
_Avoid_: service, shift, journée de caisse

**Fond de caisse**:
Espèces déposées dans le tiroir à l'ouverture d'une session pour rendre la monnaie.
_Avoid_: fonds de roulement, monnaie de départ

**Moyen de paiement**:
Façon dont le client règle une vente : Espèces, Mobile Money ou Carte ; seules les espèces se retrouvent dans le tiroir.
_Avoid_: mode de règlement, type de paiement

**Mouvement d'espèces**:
Entrée ou sortie d'espèces du tiroir hors vente (dépôt banque, dépense, apport de monnaie), avec un motif, enregistrée par un Admin.
_Avoid_: opération de caisse, décaissement

**Clôture**:
Fin d'une session : le caissier compte son tiroir à l'aveugle et saisit le montant ; StockFlow calcule l'attendu et l'écart.
_Avoid_: fermeture de caisse, arrêté de caisse

**Écart de caisse**:
Différence entre les espèces comptées et les espèces attendues à la clôture ; au-delà d'un seuil, le gérant est prévenu.
_Avoid_: manque, différence, erreur de caisse

**Ticket Z**:
Récapitulatif imprimé d'une session clôturée : fond, ventes par moyen de paiement, mouvements, espèces comptées.
_Avoid_: rapport Z, ticket de clôture

**Numéro de ticket**:
Code de la caisse suivi d'un compteur propre à cette caisse (C1-000042) ; jamais réutilisé, même pour une vente annulée.
_Avoid_: numéro de reçu, numéro de vente, ID de vente

**Devise**:
Monnaie dans laquelle tous les montants de l'entreprise sont exprimés ; choisie à l'installation, elle ne change plus dès la première vente.
_Avoid_: monnaie, currency
