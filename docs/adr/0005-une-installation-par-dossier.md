# Un dossier par installation : changer le rôle d'un poste sans mélanger les données

Désinstaller StockFlow garde ses données (une désinstallation par erreur ne doit jamais faire perdre des ventes). Un PC réinstallé reprend donc son ancien rôle : une caisse réinstallée pour devenir Poste principal redevenait caisse, et changer le rôle sur place aurait mélangé l'ancienne caisse (copie locale, ventes en attente) avec le nouveau poste.

Chaque **installation** a désormais son propre dossier ; un fichier `installations.json` désigne l'active, et StockFlow ne lit que son dossier (le dossier de données est choisi au tout début du démarrage). Repartir de zéro, c'est créer un dossier vide et changer une ligne : rien n'est déplacé ni effacé, le changement est indivisible (une coupure laisse l'ancien ou le nouveau, jamais un mélange), et un fichier ajouté plus tard est isolé sans y penser. La première installation d'un PC est le dossier d'origine, pour que les installations existantes n'aient rien à déplacer.

## Considered Options

- **Changer le rôle sur place** (ce que faisait « Relier à un autre Poste principal ») : l'ancienne copie locale et les ventes en attente restaient, et pouvaient partir vers un autre Poste principal. Écarté.
- **Déplacer les fichiers de l'ancien rôle dans une archive** : une coupure au milieu laisse un mélange, et chaque nouveau fichier doit être ajouté à la liste. Écarté.
- **Effacer les données à la désinstallation** : un clic malheureux ferait perdre les ventes d'un client. Écarté.

## Consequences

- **Une seule fois en libre-service** : une Caisse reliée peut repartir de zéro (pour devenir Poste principal ou Poste unique, ou se relier à un autre Poste principal). L'ancienne caisse est gardée de côté. Au-delà, seul « Supprimer toutes les données et repartir à neuf » est possible : Super Admin, mot de passe, nom de l'entreprise, sauvegarde complète proposée avant ; l'effacement a lieu au démarrage suivant, avant d'ouvrir la base.
- **Ventes en attente** : une caisse qui a encore des opérations hors ligne non envoyées ne repart pas de zéro, sauf forçage par un Admin avec export CSV à ressaisir.
- **Le Poste principal libère la place** de la caisse qui repart de zéro (si elle le joint ; sinon l'Admin la révoque).
- **Réinstallation manuelle** : l'installateur dépose `installed.stamp` à côté de l'exe (pas lors d'une mise à jour automatique, lancée avec `--updated`) ; une caisse qui peut encore repartir de zéro demande alors « Reprendre » ou « Repartir de zéro ».
- Un PC qui devient Poste principal a besoin de **sa propre licence** (la licence est liée à l'identifiant machine).
