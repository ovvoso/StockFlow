const { queryAll, queryOne } = require('./db');
const { getActivePromotions } = require('./promotions');

function getDashboard(storeId) {
  const sf = storeId ? ' AND store_id = ' + Number(storeId) : '';
  const pf = storeId ? ' WHERE store_id = ' + Number(storeId) : '';

  const today = new Date().toISOString().slice(0, 10);
  const thisMonth = new Date().toISOString().slice(0, 7);

  const sjoin  = storeId ? ` JOIN sales sa ON si.sale_id = sa.id AND sa.store_id = ${Number(storeId)}` : '';
  const scjoin = storeId ? ` JOIN sales sc ON si.sale_id = sc.id AND sc.store_id = ${Number(storeId)}` : '';
  const prevMonth = (() => {
    const d = new Date(); d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 7);
  })();

  return {
    totalProducts: queryOne('SELECT COUNT(*) as c FROM products')?.c || 0,
    totalSales: queryOne('SELECT COUNT(*) as c FROM sales WHERE 1=1' + sf)?.c || 0,
    revenue: queryOne('SELECT COALESCE(SUM(total), 0) as t FROM sales WHERE 1=1' + sf)?.t || 0,
    lowStock: queryAll('SELECT * FROM products WHERE quantity <= alert_threshold ORDER BY quantity'),
    recentSales: queryAll(`
      SELECT s.id, s.date, s.total, c.name as client_name
      FROM sales s LEFT JOIN clients c ON s.client_id = c.id
      WHERE 1=1${sf.replace('store_id', 's.store_id')}
      ORDER BY s.date DESC LIMIT 7
    `),
    totalClients: queryOne('SELECT COUNT(*) as c FROM clients')?.c || 0,
    todaySales: (() => {
      const r = queryOne("SELECT COUNT(*) as c, COALESCE(SUM(total),0) as t FROM sales WHERE date(date) = ?" + sf, [today]);
      return { count: r?.c || 0, total: r?.t || 0 };
    })(),
    monthSales: (() => {
      const r = queryOne("SELECT COUNT(*) as c, COALESCE(SUM(total),0) as t FROM sales WHERE strftime('%Y-%m', date) = ?" + sf, [thisMonth]);
      return { count: r?.c || 0, total: r?.t || 0 };
    })(),
    dailyStats: queryAll(`
      SELECT date(date) as day, COUNT(*) as count, COALESCE(SUM(total),0) as total
      FROM sales WHERE date >= date('now', '-29 days')${sf}
      GROUP BY date(date) ORDER BY day
    `),
    topProducts: queryAll(`
      SELECT p.name, SUM(si.quantity) as total_qty, SUM(si.quantity * si.unit_price) as total_revenue
      FROM sale_items si JOIN products p ON si.product_id = p.id${sjoin}
      GROUP BY si.product_id ORDER BY total_qty DESC LIMIT 10
    `),
    salesByCategory: queryAll(`
      SELECT c.name, c.color,
             COALESCE(SUM(si.quantity * si.unit_price), 0) as total_revenue
      FROM categories c
      JOIN products p  ON p.category_id = c.id
      JOIN sale_items si ON si.product_id = p.id${scjoin}
      GROUP BY c.id
      HAVING total_revenue > 0
      ORDER BY total_revenue DESC
    `),
    prevMonthSales: (() => {
      const r = queryOne("SELECT COUNT(*) as c, COALESCE(SUM(total),0) as t FROM sales WHERE strftime('%Y-%m', date) = ?" + sf, [prevMonth]);
      return { count: r?.c || 0, total: r?.t || 0 };
    })(),
    totalDiscounts: queryOne('SELECT COALESCE(SUM(discount_amount), 0) as d FROM sales WHERE 1=1' + sf)?.d || 0,
    categoryStats: queryAll(`
      SELECT c.name, c.color, COUNT(p.id) as count, COALESCE(SUM(p.quantity), 0) as total_stock,
             COALESCE(SUM(p.price * p.quantity), 0) as total_value
      FROM categories c LEFT JOIN products p ON p.category_id = c.id
      GROUP BY c.id ORDER BY total_value DESC
    `),
    totalSuppliers: queryOne('SELECT COUNT(*) as c FROM suppliers')?.c || 0,
    totalPurchases: queryOne('SELECT COUNT(*) as c FROM purchases' + pf)?.c || 0,
    totalPurchasesCost: queryOne('SELECT COALESCE(SUM(total), 0) as t FROM purchases' + pf)?.t || 0,
    recentPurchases: queryAll(`
      SELECT p.id, p.date, p.total, s.name as supplier_name
      FROM purchases p LEFT JOIN suppliers s ON p.supplier_id = s.id
      ${pf} ORDER BY p.date DESC LIMIT 5
    `),
    totalReturns: queryOne('SELECT COUNT(*) as c FROM returns' + (storeId ? ' WHERE store_id = ' + Number(storeId) : ''))?.c || 0,
    totalReturnsCost: queryOne('SELECT COALESCE(SUM(total), 0) as t FROM returns' + (storeId ? ' WHERE store_id = ' + Number(storeId) : ''))?.t || 0,
    stockValueCost: queryOne('SELECT COALESCE(SUM(cost_price * quantity), 0) as v FROM products')?.v || 0,
    stockValueSell: queryOne('SELECT COALESCE(SUM(price * quantity), 0) as v FROM products')?.v || 0,
    totalCostSold: queryOne(`
      SELECT COALESCE(SUM(si.quantity * p.cost_price), 0) as c
      FROM sale_items si JOIN products p ON si.product_id = p.id${sjoin}
    `)?.c || 0,
    marginProducts: queryAll(`
      SELECT p.name, p.price, p.cost_price,
        CASE WHEN p.price > 0 THEN ROUND((p.price - p.cost_price) * 100.0 / p.price, 1) ELSE 0 END as margin_pct,
        (p.price - p.cost_price) as margin_unit
      FROM products p WHERE p.cost_price > 0 ORDER BY margin_pct ASC LIMIT 5
    `),
    activePromotions: getActivePromotions().length,
    storeId: storeId || null,
  };
}

module.exports = { getDashboard };
