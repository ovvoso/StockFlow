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

**Verrou d'inactivité**:
Blocage de la session après une période sans activité ; l'utilisateur connecté retape son mot de passe pour reprendre.
_Avoid_: écran de verrouillage (ambigu avec licence expirée), mise en veille

**Super Admin**:
Premier compte créé à l'installation, propriétaire du logiciel ; il configure le système et crée les Admins.
_Avoid_: premier administrateur, propriétaire, root

**Admin**:
Compte de gestion complète de la boutique, créé par le Super Admin.
_Avoid_: gérant, manager

**Utilisateur**:
Compte limité aux opérations courantes, typiquement un caissier.
_Avoid_: caissier, employé, opérateur

**CGU**:
Conditions générales d'utilisation de StockFlow, acceptées une fois par installation puis à nouveau quand leur version change.
_Avoid_: conditions d'utilisation, contrat de licence, EULA

**Profil entreprise**:
Identité de la boutique (nom, coordonnées, logo, devise) reprise sur les reçus et documents.
_Avoid_: paramètres société, infos boutique
