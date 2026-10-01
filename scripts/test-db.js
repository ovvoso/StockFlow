// Lance les tests de base de données (*.dbtest.js) dans le Node embarqué d'Electron :
// better-sqlite3 est compilé pour Electron, pas pour le Node du système.
const { spawnSync } = require('child_process');
const electron = require('electron');

// Limites de temps : une suite bloquée échoue au lieu de tourner indéfiniment.
const r = spawnSync(electron, ['--test', '--test-timeout=30000', 'electron/database/', 'electron/station/network.test.js'], {
  stdio: 'inherit',
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
  timeout: 120000,
  killSignal: 'SIGKILL',
});
if (r.error) console.error('[test:db] interrompu :', r.error.message);
process.exit(r.status ?? 1);
