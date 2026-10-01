# StockFlow

Logiciel desktop (Electron + React) de gestion de stock et de caisse, édité par OVOSO TECH. Interface et documentation en français.

## Avant de modifier

- **Ajout ou changement de fonctionnalité** : classe-la dans [docs/licences-fonctionnalites.md](docs/licences-fonctionnalites.md) (incluse partout, ou réservée à Pro / Entreprise). Une fonctionnalité réservée prend aussi sa clé dans `shared/features.js` ; `npm test` échoue si les deux divergent.
- **Vocabulaire du domaine** (Licence, Essai, Boutique, Profil entreprise…) : [CONTEXT.md](CONTEXT.md). Emploie ces termes dans le code, l'interface et les messages.
- **Décisions d'architecture** déjà prises et leurs raisons : [docs/adr/](docs/adr/).

## Commits et versions

- Messages de commit : `feat: …` (fonctionnalité), `fix: …` (correction), `feat!: …` ou pied `BREAKING CHANGE: …` (casse l'existant pour l'utilisateur). Ils décident du numéro de version.
- `npm run build` publie la version si des commits le justifient (`scripts/release.js` : package.json, CHANGELOG.md, étiquette `vX.Y.Z`) ; les Caisses reliées exigent la même version que le Poste principal.

## Repères

- Moteur Electron dans `electron/`, interface React dans `src/`, code partagé entre les deux dans `shared/` (embarqué dans l'exe via `build.files` de `package.json`).
- Chaque canal IPC passe par le garde de licence (`electron/license/ipcGuard.js`) : une fonctionnalité réservée se contrôle côté moteur, l'interface ne fait qu'afficher.
- Base de données : better-sqlite3 derrière l'interface de `electron/database/db.js` ([ADR 0002](docs/adr/0002-moteur-better-sqlite3.md)). Une opération qui enchaîne plusieurs écritures s'ajoute à `TRANSACTIONAL` dans `electron/database/index.js`. Tests : `npm test` (licence + base).
- Montants : `money()` (`src/utils/money.js`) dans l'interface, `formatMoney()` (`shared/currency.js`) dans le moteur ; jamais de devise écrite en dur.
- Identifiants Google Drive : `electron/config/gdriveCredentials.js`, exclu de Git (modèle : `gdriveCredentials.example.js`). Aucun secret dans le code versionné : GitHub bloque le push.
- Instance isolée pour tester l'installation sans toucher aux données habituelles : variable d'environnement `STOCKFLOW_USER_DATA` (mode dev uniquement).
- Projet frère de référence (même modèle de licence, CGU, icônes) : FacturePro, `C:\dev\Projet-FacturePro`.
