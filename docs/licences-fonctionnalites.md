# Fonctionnalités par licence — StockFlow

Référence de ce que débloque chaque type de licence. Vocabulaire : voir [CONTEXT.md](../CONTEXT.md).

**Tenir ce document à jour.** Toute fonctionnalité ajoutée ou modifiée est classée ici dans le même changement :
- incluse partout → ligne dans « Incluses dans toutes les licences » ;
- réservée → ligne dans « Réservées », **et** entrée dans `shared/features.js` avec la même clé.

`shared/features.js` fait foi dans le code ; `npm test` échoue si ce tableau et le code divergent.

## Incluses dans toutes les licences

| Fonctionnalité |
|---|
| Ventes (écran Ventes) : scan, remise, ticket imprimé ou PDF |
| Impression directe du ticket après la vente, imprimante propre à chaque poste |
| Produits, catégories, codes-barres, étiquettes code-barres (PDF) |
| Achats, retours et avoirs |
| Clients, fournisseurs |
| Dashboard, alertes de stock faible |
| TVA |
| Sauvegarde locale manuelle et automatique, restauration |
| Rôles Super Admin / Admin / Utilisateur |
| Verrou d'inactivité, verrouillage immédiat |
| Mot de passe du Super Admin oublié : code envoyé à l'E-mail de récupération |
| Ce poste : repartir de zéro (caisse, une fois), tout effacer et repartir à neuf (Super Admin) |
| Profil entreprise, devise, logo sur les tickets et PDF |

## Réservées

| Clé | Fonctionnalité | Standard | Pro | Entreprise |
|---|---|:-:|:-:|:-:|
| `posMode` | Mode Caisse : encaissement plein écran, moyens de paiement | — | ✅ | ✅ |
| `inventory` | Inventaire physique par scan | — | ✅ | ✅ |
| `reports` | Rapports (jour, mois, année) | — | ✅ | ✅ |
| `exports` | Exports CSV, Excel et PDF | — | ✅ | ✅ |
| `promotions` | Promotions | — | ✅ | ✅ |
| `activityLog` | Journal d'activité (par poste, détail, « à surveiller ») | — | ✅ | ✅ |
| `driveBackup` | Sauvegarde Google Drive | — | ✅ | ✅ |
| `multiStore` | Multi-boutiques | — | — | ✅ |
| `linkedRegisters` | Caisses reliées à un Poste principal | — | — | ✅ |
| `cashSessions` | Argent en caisse : fond de caisse, espèces, clôture, ticket Z | — | — | ✅ |

Le Journal d'activité est toujours enregistré, quelle que soit la licence ; seule sa consultation est réservée. Son export CSV relève des Exports.

Argent en caisse comprend aussi l'onglet Rapports › Clôtures (écarts de caisse) et ses réglages (seuil d'alerte).

Le Mode Caisse est un écran : ses ventes passent par le même moteur que l'écran Ventes, inclus partout. Le moteur contrôle en revanche tout ce qui touche à l'Argent en caisse.

Le nombre maximal de Caisses reliées est inscrit dans la licence Entreprise (champ signé, saisi dans License Manager). Une licence qui n'en porte pas en autorise 2.

## Utilisateurs

| | Standard | Pro | Entreprise |
|---|:-:|:-:|:-:|
| Comptes utilisateurs maximum | 3 | 10 | illimité |

Aucune limite sur les produits ni sur les ventes : bloquer une vente bloquerait le commerce du client.

## Essais

| Type de licence | Durée | Donne accès à |
|---|---|---|
| Essai simple (`trial_simple`) | 7 jours | Pro |
| Essai Entreprise (`trial_entreprise`) | 3 jours | Entreprise |

## Règles de comportement

- **Fonctionnalité non incluse** : visible pour le Super Admin et les Admins, avec une couronne (bleue : Pro, violette : Entreprise ; le nom du niveau au survol). Un clic explique la licence à prendre et invite à contacter OVOSO TECH. Les Utilisateurs (caisse) ne la voient pas. Paramètres › Licence liste ce que débloque chaque niveau.
- **Passage à une licence inférieure** : les données sont conservées mais inactives (promotions non appliquées en caisse, boutiques secondaires non sélectionnables, journal non consultable mais toujours enregistré). Tout revient au retour au niveau supérieur ; rien n'est supprimé.
- **Contrôle côté moteur** : une fonctionnalité non incluse est refusée par le moteur lui-même, pas seulement masquée dans l'interface (voir `electron/license/ipcGuard.js`).
