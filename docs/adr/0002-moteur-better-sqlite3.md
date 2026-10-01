# Moteur de base de données : better-sqlite3 à la place de sql.js

sql.js gardait toute la base en mémoire et ne réécrivait le fichier que 2 secondes après une opération : une coupure de courant pouvait perdre la dernière vente, et un seul processus pouvait utiliser la base, ce qui ferme la porte aux caisses reliées. better-sqlite3 écrit directement dans le même fichier SQLite (aucune conversion des bases existantes), en journal classique et synchronisation complète. Le code métier garde l'interface de sql.js (`getDb().run(sql, params)`) grâce à un adaptateur dans `electron/database/db.js`, et les opérations en plusieurs écritures (vente, achat, retour…) sont regroupées en transactions dans `electron/database/index.js`.

## Consequences

- better-sqlite3 est un module natif compilé pour Electron : `npm install` le recompile (`postinstall`), et ses tests tournent dans le Node d'Electron (`npm run test:db`).
- better-sqlite3 lie tout nombre JS en REAL : l'adaptateur lie les entiers en INTEGER, sinon un `1` rangé dans une colonne texte (réglages) deviendrait `"1.0"`.
- Toute nouvelle opération qui enchaîne plusieurs écritures s'ajoute à la liste `TRANSACTIONAL`.
