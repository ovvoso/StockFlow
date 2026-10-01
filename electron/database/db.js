// Shared DB state and helpers — imported by all domain modules.
//
// Moteur : better-sqlite3. Chaque écriture est enregistrée sur le disque
// immédiatement (l'ancien moteur, sql.js, gardait la base en mémoire et ne
// l'écrivait que 2 s plus tard : une coupure de courant pouvait perdre la
// dernière vente). Le fichier reste au format SQLite standard.
//
// Le code métier utilise l'interface historique de sql.js — getDb().run(sql, params) —
// que l'adaptateur ci-dessous reproduit, pour ne rien changer ailleurs.

let conn = null;   // connexion better-sqlite3
let adapter = null;
let lastChanges = 0;

// Paramètres traités comme sql.js le faisait :
// - undefined → NULL et booléens → 0/1 (better-sqlite3 les refuse) ;
// - entiers liés comme INTEGER : better-sqlite3 lie tout nombre JS en REAL,
//   si bien qu'un 1 rangé dans une colonne texte (réglages) deviendrait « 1.0 ».
function normalize(params) {
  if (!Array.isArray(params)) return [];
  return params.map((v) => {
    if (v === undefined) return null;
    if (typeof v === 'boolean') return v ? 1n : 0n;
    if (typeof v === 'number' && Number.isSafeInteger(v)) return BigInt(v);
    return v;
  });
}

function runStatement(sql, params = []) {
  const values = normalize(params);
  let stmt;
  try {
    stmt = conn.prepare(sql);
  } catch (err) {
    // Plusieurs instructions d'un coup (scripts de création) : exécution directe.
    if (values.length === 0 && /more than one statement/i.test(err.message)) {
      conn.exec(sql);
      lastChanges = 0;
      return;
    }
    throw err;
  }
  lastChanges = stmt.reader ? 0 : stmt.run(values).changes;
  if (stmt.reader) stmt.all(values); // ex. PRAGMA qui renvoie une valeur
}

function setDb(connection) {
  conn = connection;
  adapter = connection && {
    run: (sql, params) => { runStatement(sql, params); return adapter; },
  };
}

function getDb() { return adapter; }

function closeDb() {
  if (conn) conn.close();
  setDb(null);
}

// Conservés pour compatibilité : l'écriture est désormais immédiate.
function saveNow() {}
function save() {}

function queryAll(sql, params = []) {
  return conn.prepare(sql).all(normalize(params));
}

function queryOne(sql, params = []) {
  return queryAll(sql, params)[0] || null;
}

function run(sql, params = []) {
  runStatement(sql, params);
  return lastChanges;
}

function lastId() {
  return conn.prepare('SELECT last_insert_rowid() AS id').get().id;
}

/**
 * Exécute fn en tout-ou-rien : si une étape échoue (ou le courant coupe),
 * rien n'est enregistré. Indispensable pour une vente : en-tête, lignes et stock.
 */
function transaction(fn) {
  return conn.transaction(fn)();
}

module.exports = { setDb, getDb, closeDb, save, saveNow, queryAll, queryOne, run, lastId, transaction };
