const { getDb, save, queryAll, queryOne, run, lastId } = require('./db');

function getAllCategories() {
  return queryAll(`
    SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) as product_count
    FROM categories c ORDER BY c.name
  `);
}

function createCategory({ name, color }) {
  try {
    getDb().run('INSERT INTO categories (name, color) VALUES (?, ?)', [name, color || '#6a7394']);
    save();
    return { success: true, id: lastId() };
  } catch (e) {
    return { success: false, error: e.message.includes('UNIQUE') ? 'Cette catégorie existe déjà' : e.message };
  }
}

function updateCategory(id, { name, color }) {
  try {
    run('UPDATE categories SET name = ?, color = ? WHERE id = ?', [name, color || '#6a7394', id]);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message.includes('UNIQUE') ? 'Ce nom existe déjà' : e.message };
  }
}

function deleteCategory(id) {
  run('UPDATE products SET category_id = NULL WHERE category_id = ?', [id]);
  run('DELETE FROM categories WHERE id = ?', [id]);
  return { success: true };
}

module.exports = { getAllCategories, createCategory, updateCategory, deleteCategory };
