# Caisses reliées : un seul logiciel, un Poste principal qui détient le moteur

Pour qu'un magasin ait plusieurs caisses (vocabulaire : CONTEXT.md), StockFlow reste **un seul logiciel** dont le **rôle du poste** est choisi à l'installation (Poste unique, Poste principal, Caisse reliée), plutôt qu'un logiciel « caisse » séparé : un seul installateur et une seule mise à jour, et une petite boutique passe de Poste unique à Poste principal sans réinstaller ni migrer ses données. Le Poste principal détient la **seule base** et le moteur ; une Caisse reliée n'a pas de données propres : les demandes de son interface (les canaux IPC habituels) partent par le **réseau local** vers le moteur du Poste principal, qui les exécute avec les mêmes contrôles (licence, fonctionnalités). Le gérant voit ainsi chaque vente au moment où elle se fait, sans synchronisation ; en contrepartie, une Caisse reliée ne vend pas quand le Poste principal est injoignable (mode hors ligne écarté en première version : deux caisses pourraient vendre le même dernier article).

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
