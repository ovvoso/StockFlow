# Caisses reliées : un seul logiciel, un Poste principal qui détient le moteur

Pour qu'un magasin ait plusieurs caisses (vocabulaire : CONTEXT.md), StockFlow reste **un seul logiciel** dont le **rôle du poste** est choisi à l'installation (Poste unique, Poste principal, Caisse reliée), plutôt qu'un logiciel « caisse » séparé : un seul installateur et une seule mise à jour, et une petite boutique passe de Poste unique à Poste principal sans réinstaller ni migrer ses données. Le Poste principal détient la **seule base** et le moteur ; une Caisse reliée n'a pas de données propres : les demandes de son interface (les canaux IPC habituels) partent par le **réseau local** vers le moteur du Poste principal, qui les exécute avec les mêmes contrôles (licence, fonctionnalités). Le gérant voit ainsi chaque vente au moment où elle se fait, sans synchronisation ; quand le Poste principal est injoignable, la caisse passe en **vente hors ligne** (révision ci-dessous).

## Considered Options

- **Logiciel « caisse » séparé** : deux produits à maintenir et à distribuer ; écarté.
- **Synchronisation par Internet via un serveur en ligne** : nécessaire pour plusieurs magasins, mais dépend de la connexion et d'un hébergement ; reporté à une phase ultérieure.
- **Base sur chaque caisse, synchronisée** : conflits de stock et complexité ; écarté.

## Consequences

- **Sécurité du réseau.** Échanges chiffrés (TLS, certificat propre au Poste principal). À l'Appairage, la caisse prouve qu'elle connaît le code temporaire sans le transmettre, et le Poste principal prouve la même chose en liant sa preuve à l'empreinte de son certificat : un intermédiaire ne peut ni se faire passer pour l'un ni pour l'autre. La caisse épingle ensuite cette empreinte et reçoit une clé secrète propre (stockée chiffrée par Windows), révocable par le Super Admin.
- **Une caisse n'a droit qu'aux actions de caisse** : le Poste principal applique une liste d'actions autorisées, et une liste de réglages lisibles (aucun jeton Google Drive ni réglage de licence ne sort).
- **Versions identiques exigées** entre Poste principal et caisses.
- **Licence portée par le Poste principal** ; les caisses reliées sont une fonctionnalité Entreprise, leur nombre maximal sera inscrit dans la licence.
- **L'impression du ticket reste locale** à la caisse : elle demande les données de la vente au Poste principal puis imprime sur son imprimante.

## Révision : vente hors ligne (version 3.3)

Écartée en première version, la vente hors ligne est adoptée : une coupure du réseau ne doit pas arrêter les encaissements.

- En ligne, la caisse garde une **copie locale** de ce qu'elle reçoit (catalogue, réglages, profil entreprise, caissiers qui se sont connectés sur ce poste, avec une empreinte de leur mot de passe).
- Hors ligne, elle répond à partir de cette copie et met ses ventes **en file d'attente** sur le disque, numérotées à la suite de son dernier ticket. Seuls les caissiers déjà connectés sur ce poste peuvent ouvrir une session ; ouverture, entrées / sorties d'espèces et clôture attendent le retour du réseau.
- Au retour, les ventes partent **dans l'ordre** ; tant que la file n'est pas vide, les nouvelles ventes s'y ajoutent, pour garder la suite des numéros de ticket.
- Le Poste principal accepte une vente hors ligne même si le stock affiché est épuisé (elle a eu lieu) et signale un stock incohérent ; il garde son numéro de ticket et son heure. Un **identifiant unique** par vente garantit qu'un envoi répété n'est jamais compté deux fois. Une vente refusée pour une raison métier est mise de côté sur la caisse (`rejected.json`), jamais perdue.
- Risque accepté : deux caisses coupées peuvent vendre le même dernier article.
