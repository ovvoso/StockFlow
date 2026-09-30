// ============================================================
//  StockFlow — Rapports de ventes (journalier / mensuel / annuel)
//  Adapté au schéma StockFlow : sales.date, sales.total, sale_items
// ============================================================
const { queryAll, queryOne } = require('../database/db');

module.exports = function register(ipcMain) {

  // ── Rapport journalier ─────────────────────────────────────
  ipcMain.handle('reports:daily', async (_e, { date }) => {
    try {
      const summary = queryOne(`
        SELECT
          COUNT(DISTINCT s.id) AS total_sales,
          COALESCE(SUM(DISTINCT s.total), 0) AS ca,
          COALESCE(SUM(si.quantity), 0) AS total_items
        FROM sales s
        LEFT JOIN sale_items si ON si.sale_id = s.id
        WHERE date(s.date) = ?
      `, [date]);

      const hourly = queryAll(`
        SELECT
          CAST(strftime('%H', s.date) AS INTEGER) AS hour,
          COUNT(*) AS count,
          COALESCE(SUM(s.total), 0) AS revenue
        FROM sales s
        WHERE date(s.date) = ?
        GROUP BY hour
        ORDER BY hour
      `, [date]);

      const topProducts = queryAll(`
        SELECT
          p.name,
          SUM(si.quantity) AS qty_sold,
          SUM(si.quantity * si.unit_price) AS revenue
        FROM sale_items si
        JOIN products p ON si.product_id = p.id
        JOIN sales s ON si.sale_id = s.id
        WHERE date(s.date) = ?
        GROUP BY si.product_id
        ORDER BY qty_sold DESC
        LIMIT 10
      `, [date]);

      return { success: true, date, summary, hourly, topProducts };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // ── Rapport mensuel ────────────────────────────────────────
  ipcMain.handle('reports:monthly', async (_e, { year, month }) => {
    try {
      const monthStr = `${year}-${String(month).padStart(2, '0')}`;

      const summary = queryOne(`
        SELECT
          COUNT(DISTINCT s.id) AS total_sales,
          COALESCE(SUM(DISTINCT s.total), 0) AS ca,
          COALESCE(SUM(si.quantity), 0) AS total_items
        FROM sales s
        LEFT JOIN sale_items si ON si.sale_id = s.id
        WHERE strftime('%Y-%m', s.date) = ?
      `, [monthStr]);

      const daily = queryAll(`
        SELECT
          CAST(strftime('%d', s.date) AS INTEGER) AS day,
          COUNT(*) AS count,
          COALESCE(SUM(s.total), 0) AS revenue
        FROM sales s
        WHERE strftime('%Y-%m', s.date) = ?
        GROUP BY day
        ORDER BY day
      `, [monthStr]);

      const topProducts = queryAll(`
        SELECT
          p.name,
          SUM(si.quantity) AS qty_sold,
          SUM(si.quantity * si.unit_price) AS revenue
        FROM sale_items si
        JOIN products p ON si.product_id = p.id
        JOIN sales s ON si.sale_id = s.id
        WHERE strftime('%Y-%m', s.date) = ?
        GROUP BY si.product_id
        ORDER BY revenue DESC
        LIMIT 10
      `, [monthStr]);

      const topClients = queryAll(`
        SELECT
          COALESCE(c.name, 'Client comptoir') AS name,
          COUNT(s.id) AS total_sales,
          COALESCE(SUM(s.total), 0) AS total_amount
        FROM sales s
        LEFT JOIN clients c ON s.client_id = c.id
        WHERE strftime('%Y-%m', s.date) = ?
        GROUP BY s.client_id
        ORDER BY total_amount DESC
        LIMIT 8
      `, [monthStr]);

      return { success: true, year, month, summary, daily, topProducts, topClients };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // ── Rapport annuel ─────────────────────────────────────────
  ipcMain.handle('reports:annual', async (_e, { year }) => {
    try {
      const yearStr = String(year);

      const rawSummary = queryOne(`
        SELECT
          COUNT(*) AS total_sales,
          COALESCE(SUM(total), 0) AS ca
        FROM sales s
        WHERE strftime('%Y', s.date) = ?
      `, [yearStr]);

      const monthly = queryAll(`
        SELECT
          CAST(strftime('%m', s.date) AS INTEGER) AS month,
          COUNT(*) AS count,
          COALESCE(SUM(s.total), 0) AS revenue
        FROM sales s
        WHERE strftime('%Y', s.date) = ?
        GROUP BY month
        ORDER BY month
      `, [yearStr]);

      // Meilleur mois
      const bestMonth = monthly.length > 0
        ? monthly.reduce((best, m) => m.revenue > (best?.revenue || 0) ? m : best, null)
        : null;

      // Moyenne mensuelle (sur mois avec ventes)
      const monthly_avg = monthly.length > 0
        ? Math.round(rawSummary.ca / 12)
        : 0;

      const topProducts = queryAll(`
        SELECT
          p.name,
          SUM(si.quantity) AS qty_sold,
          SUM(si.quantity * si.unit_price) AS revenue
        FROM sale_items si
        JOIN products p ON si.product_id = p.id
        JOIN sales s ON si.sale_id = s.id
        WHERE strftime('%Y', s.date) = ?
        GROUP BY si.product_id
        ORDER BY revenue DESC
        LIMIT 10
      `, [yearStr]);

      const summary = { ...rawSummary, monthly_avg };

      return { success: true, year, summary, monthly, bestMonth, topProducts };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });
};
