import React, { useState, useEffect, useCallback } from 'react';
import StatCard from '../components/StatCard';

export default function DashboardPage({ showToast, storeId, stores }) {
  const [d, setD] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setD(await window.api.dashboard.get(storeId || null));
    setLoading(false);
  }, [storeId]);

  useEffect(() => { load(); }, [load]);

  async function handleSeed() {
    const r = await window.api.app.seed();
    if (r.success) { showToast('Données démo ajoutées', 'success'); load(); }
    else showToast(r.error, 'error');
  }

  if (loading) return <div className="page-loader">Chargement…</div>;

  const f = n => Number(n).toLocaleString('fr-FR');
  const maxDaily = Math.max(...(d.dailyStats.map(s => s.total)), 1);
  const storeName = storeId ? (stores || []).find(s => s.id === storeId)?.name : null;

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Dashboard</h1>
          <p className="page__sub">
            {storeName ? `Boutique : ${storeName}` : 'Toutes les boutiques'}
          </p>
        </div>
        <button className="btn btn--ghost" onClick={handleSeed}>Charger données démo</button>
      </div>

      {/* Stats principales */}
      <div className="stats-grid stats-grid--6">
        <StatCard icon="📦" label="Produits" value={f(d.totalProducts)} />
        <StatCard icon="🛒" label="Ventes" value={f(d.totalSales)}
          subtitle={`${f(d.revenue)} F`} />
        <StatCard icon="▽" label="Achats" value={f(d.totalPurchases)}
          subtitle={`${f(d.totalPurchasesCost)} F`} />
        <StatCard icon="💰" label="Bénéfice brut"
          value={`${f(d.revenue - d.totalCostSold)} F`}
          subtitle={d.revenue > 0 ? `Marge: ${((d.revenue - d.totalCostSold) / d.revenue * 100).toFixed(1)}%` : ''}
          accent />
        <StatCard icon="📅" label="Ventes du jour" value={f(d.todaySales.count)}
          subtitle={`${f(d.todaySales.total)} F`} />
        <StatCard icon="👥" label="Clients" value={f(d.totalClients)} />
        {d.totalDiscounts > 0 && (
          <StatCard icon="🏷️" label="Remises" value={`${f(d.totalDiscounts)} F`} />
        )}
        {d.totalReturns > 0 && (
          <StatCard icon="↩" label="Retours" value={f(d.totalReturns)}
            subtitle={`${f(d.totalReturnsCost)} F avoirs`} />
        )}
        {d.activePromotions > 0 && (
          <StatCard icon="★" label="Promotions" value={f(d.activePromotions)}
            subtitle="actives" />
        )}
      </div>

      <div className="dashboard-grid">
        {/* Graphique barres 7 jours */}
        <div className="card">
          <h2 className="card__title">Ventes des 7 derniers jours</h2>
          {d.dailyStats.length === 0 ? (
            <p className="card__empty">Aucune donnée</p>
          ) : (
            <div className="bar-chart">
              {d.dailyStats.map(s => (
                <div key={s.day} className="bar-chart__col">
                  <div className="bar-chart__value">{f(s.total)}</div>
                  <div className="bar-chart__bar-wrap">
                    <div className="bar-chart__bar"
                      style={{ height: `${Math.max((s.total / maxDaily) * 100, 4)}%` }} />
                  </div>
                  <div className="bar-chart__label">{new Date(s.day + 'T00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top produits */}
        <div className="card">
          <h2 className="card__title">Top produits vendus</h2>
          {d.topProducts.length === 0 ? (
            <p className="card__empty">Aucune vente</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Produit</th><th className="num">Qté vendue</th><th className="num">CA (F)</th></tr></thead>
                <tbody>
                  {d.topProducts.map((p, i) => (
                    <tr key={i}><td className="td-bold">{p.name}</td>
                      <td className="num mono">{f(p.total_qty)}</td>
                      <td className="num mono">{f(p.total_revenue)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Répartition par catégorie */}
        <div className="card">
          <h2 className="card__title">Stock par catégorie</h2>
          {(!d.categoryStats || d.categoryStats.length === 0) ? (
            <p className="card__empty">Aucune catégorie</p>
          ) : (
            <div className="cat-stats">
              {d.categoryStats.map((c, i) => (
                <div key={i} className="cat-stat-row">
                  <div className="cat-stat-row__info">
                    <span className="cat-badge" style={{ background: `${c.color}20`, color: c.color, borderColor: `${c.color}40` }}>
                      <span className="cat-badge__dot" style={{ background: c.color }} />
                      {c.name}
                    </span>
                    <span className="muted">{c.count} produit{c.count > 1 ? 's' : ''}</span>
                  </div>
                  <div className="cat-stat-row__values">
                    <span className="mono">{f(c.total_stock)} unités</span>
                    <span className="mono td-bold">{f(c.total_value)} F</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Marges les plus faibles */}
        <div className="card">
          <h2 className="card__title">Marges les plus faibles</h2>
          {(!d.marginProducts || d.marginProducts.length === 0) ? (
            <p className="card__empty">Aucun prix d'achat renseigné</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Produit</th><th className="num">Achat</th><th className="num">Vente</th><th className="num">Marge</th></tr></thead>
                <tbody>
                  {d.marginProducts.map((p, i) => (
                    <tr key={i}>
                      <td className="td-bold">{p.name}</td>
                      <td className="num mono muted">{f(p.cost_price)}</td>
                      <td className="num mono">{f(p.price)}</td>
                      <td className="num">
                        <span className={`margin-badge ${p.margin_pct >= 20 ? 'margin--good' : p.margin_pct >= 10 ? 'margin--ok' : 'margin--low'}`}>
                          {p.margin_pct}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Stock faible */}
        <div className="card">
          <h2 className="card__title">
            Stock faible
            {d.lowStock.length > 0 && <span className="badge badge--warning">{d.lowStock.length}</span>}
          </h2>
          {d.lowStock.length === 0 ? (
            <p className="card__empty">Tous les stocks sont bons</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Produit</th><th className="num">Stock</th><th className="num">Seuil</th></tr></thead>
                <tbody>
                  {d.lowStock.slice(0, 10).map(p => (
                    <tr key={p.id} className="row--warning">
                      <td>{p.name}</td><td className="num mono">{p.quantity}</td><td className="num mono muted">{p.alert_threshold}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Ventes récentes */}
        <div className="card">
          <h2 className="card__title">Ventes récentes</h2>
          {d.recentSales.length === 0 ? (
            <p className="card__empty">Aucune vente</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Date</th><th>Client</th><th className="num">Total</th></tr></thead>
                <tbody>
                  {d.recentSales.map(s => (
                    <tr key={s.id}>
                      <td className="mono">{new Date(s.date).toLocaleDateString('fr-FR')}</td>
                      <td>{s.client_name || '—'}</td>
                      <td className="num mono">{f(s.total)} F</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Derniers achats */}
        <div className="card">
          <h2 className="card__title">Derniers achats</h2>
          {(!d.recentPurchases || d.recentPurchases.length === 0) ? (
            <p className="card__empty">Aucun achat enregistré</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Date</th><th>Fournisseur</th><th className="num">Coût</th></tr></thead>
                <tbody>
                  {d.recentPurchases.map(p => (
                    <tr key={p.id}>
                      <td className="mono">{new Date(p.date).toLocaleDateString('fr-FR')}</td>
                      <td>{p.supplier_name || '—'}</td>
                      <td className="num mono">{f(p.total)} F</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
