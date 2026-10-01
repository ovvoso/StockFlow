// Lance les tests de base de données (*.dbtest.js) dans le Node embarqué d'Electron :
// better-sqlite3 est compilé pour Electron, pas pour le Node du système.
const { spawnSync } = require('child_process');
const electron = require('electron');

const r = spawnSync(electron, ['--test', 'electron/database/'], {
  stdio: 'inherit',
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
});
process.exit(r.status ?? 1);
