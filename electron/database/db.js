// Shared DB state and helpers — imported by all domain modules
const fs = require('fs');

let db = null;
let dbPath = null;
let saveTimer = null;

function setDb(instance, path) {
  db = instance;
  dbPath = path;
}

function getDb() { return db; }

// Immediate flush — used during init, reload, and app quit
function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (!db) return;
  fs.writeFileSync(dbPath, Buffer.from(db.export()));
}

// Debounced save — batches rapid writes (POS operations)
function save() {
  if (!db) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 2000);
}

function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length) stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function queryOne(sql, params = []) {
  return queryAll(sql, params)[0] || null;
}

function run(sql, params = []) {
  db.run(sql, params);
  save();
  return db.getRowsModified();
}

function lastId() {
  return db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
}

module.exports = { setDb, getDb, save, saveNow, queryAll, queryOne, run, lastId };
