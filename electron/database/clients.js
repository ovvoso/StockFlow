const { getDb, save, queryAll, queryOne, run, lastId } = require('./db');

function getAllClients() {
  return queryAll('SELECT * FROM clients ORDER BY name');
}

function getClientById(id) {
  return queryOne('SELECT * FROM clients WHERE id = ?', [id]);
}

function createClient({ name, phone }) {
  getDb().run('INSERT INTO clients (name, phone) VALUES (?, ?)', [name, phone || '']);
  save();
  return { success: true, id: lastId() };
}

function updateClient(id, { name, phone }) {
  run('UPDATE clients SET name = ?, phone = ? WHERE id = ?', [name, phone || '', id]);
  return { success: true };
}

function deleteClient(id) {
  run('DELETE FROM clients WHERE id = ?', [id]);
  return { success: true };
}

function getClientsForExport() {
  return queryAll('SELECT * FROM clients ORDER BY name');
}

module.exports = { getAllClients, getClientById, createClient, updateClient, deleteClient, getClientsForExport };
