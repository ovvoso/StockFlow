import React, { useState, useEffect, useCallback } from 'react';
import { BadgePercent, CalendarDays, Package, ShoppingCart, Tag, Truck, Undo2, Users, Wallet } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts';
import StatCard from '../components/StatCard';
import { money, currencySymbol } from '../utils/money';
import { useDataRefresh } from '../context/DataRefreshContext';
import { useTheme } from '../context/ThemeContext';
import { useFeature } from '../context/LicenseContext';

// Palette de secours pour les catégories sans couleur définie
const CHART_PALETTE = [
  '#3b82f6', '#3dd68c', '#e8a838', '#ef5350',
  '#f0b429', '#e040fb', '#26c6da', '#ff7043', '#ab47bc', '#66bb6a',
];

// Lit une variable CSS au moment du rendu (réactif au changement de thème)
function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function fmtDay(day) {
  return new Date(day + 'T00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}
function fmtDayLong(day) {
  return new Date(day + 'T00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
}

export default function DashboardPage({ showToast, storeId, stores }) {
  const [d, setD] = useState(null);
  const promotions = useFeature('promotions');
  useTheme(); // couleurs des graphiques relues au changement de thème
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setD(await window.api.dashboard.get(storeId || null));
    setLoading(false);
  }, [storeId]);

  useEffect(() => { load(); }, [load]);
  useDataRefresh(load);

  async function handleSeed() {
    const r = await window.api.app.seed();
    if (r.success) { showToast('Données démo ajoutées', 'success'); load(); }
    else showToast(r.error, 'error');
  }

  if (loading) return <div className="page-loader">Chargement…</div>;

  const f = n => Number(n).toLocaleString('fr-FR');
  const storeName = storeId ? (stores || []).find(s => s.id === storeId)?.name : null;

  // ── Comparaison M vs M-1 ────────────────────────────────────
  const prevTotal = d.prevMonthSales?.total || 0;
  const evolution = prevTotal > 0
    ? Number(((d.monthSales.total - prevTotal) / prevTotal * 100).toFixed(1))
    : null;
  const evoUp = evolution !== null && evolution >= 0;

  // ── Couleurs recharts (lues depuis le thème actif) ──────────
  const accentColor = cssVar('--accent')  || '#3b82f6';
  const borderColor = cssVar('--border')  || '#2a3048';
  const text3Color  = cssVar('--text-3')  || '#6a7394';
  const tooltipStyle = {
    background: 'var(--bg-2)',
    border: '1px solid var(--border)',
    borderRadius: '8px',
    fontSize: '13px',
    color: 'var(--text-1)',
  };

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Dashboard</h1>
          <p className="page__sub">
            {storeName ? `Boutique : ${storeName}` : 'Toutes les boutiques'}
          </p>
        </div>
        {process.env.NODE_ENV !== 'production' && d.totalProducts === 0 && (
          <button className="btn btn--ghost" onClick={handleSeed}>Charger données démo</button>
        )}
      </div>

      {/* ── Stat cards ─────────────────────────────────────────── */}
      <div className="stats-grid stats-grid--6">
        <StatCard icon={<Package size={22} aria-hidden="true" />} label="Produits"      value={f(d.totalProducts)} />
        <StatCard icon={<ShoppingCart size={22} aria-hidden="true" />} label="Ventes"        value={f(d.totalSales)}    subtitle={`${money(d.revenue)}`} />
        <StatCard icon={<Truck size={22} aria-hidden="true" />} label="Achats"        value={f(d.totalPurchases)} subtitle={`${money(d.totalPurchasesCost)}`} />
        <StatCard icon={<Wallet size={22} aria-hidden="true" />} label="Bénéfice brut"
          value={`${money(d.revenue - d.totalCostSold)}`}
          subtitle={d.revenue > 0 ? `Marge : ${((d.revenue - d.totalCostSold) / d.revenue * 100).toFixed(1)}%` : ''}
          accent />
        <StatCard icon={<CalendarDays size={22} aria-hidden="true" />} label="Ventes du jour" value={f(d.todaySales.count)} subtitle={`${money(d.todaySales.total)}`} />
        <StatCard icon={<Users size={22} aria-hidden="true" />} label="Clients"        value={f(d.totalClients)} />
        {d.totalDiscounts > 0 && (
          <StatCard icon={<Tag size={22} aria-hidden="true" />} label="Remises" value={`${money(d.totalDiscounts)}`} />
        )}
        {d.totalReturns > 0 && (
          <StatCard icon={<Undo2 size={22} aria-hidden="true" />} label="Retours" value={f(d.totalReturns)} subtitle={`${money(d.totalReturnsCost)} avoirs`} />
        )}
        {promotions && d.activePromotions > 0 && (
          <StatCard icon={<BadgePercent size={22} aria-hidden="true" />} label="Promotions" value={f(d.activePromotions)} subtitle="actives" />
        )}
      </div>

      <div className="dashboard-grid">

        {/* ── BarChart — Ventes 30 derniers jours (pleine largeur) ── */}
        <div className="card dash-card--wide">
          <h2 className="card__title">Ventes des 30 derniers jours</h2>
          {d.dailyStats.length === 0 ? (
            <p className="card__empty">Aucune vente sur cette période</p>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={d.dailyStats} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={borderColor} vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 10, fill: text3Color }}
                  tickFormatter={fmtDay}
                  interval={4}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis hide />
                <Tooltip
                  formatter={v => [money(v), 'Total']}
                  labelFormatter={fmtDayLong}
                  contentStyle={tooltipStyle}
                  labelStyle={{ color: text3Color, marginBottom: 4 }}
                  itemStyle={{ color: accentColor }}
                  cursor={{ fill: borderColor, opacity: .5 }}
                />
                <Bar isAnimationActive={false} dataKey="total" fill={accentColor} radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* ── Comparaison M vs M-1 ── */}
        <div className="card">
          <h2 className="card__title">Comparaison mensuelle</h2>
          <div className="month-comparison">
            <div className="month-col">
              <div className="month-col__label">Ce mois</div>
              <div className="month-col__value">{money(d.monthSales.total)}</div>
              <div className="month-col__count">{f(d.monthSales.count)} vente{d.monthSales.count > 1 ? 's' : ''}</div>
            </div>
            <div className="month-col__sep">VS</div>
            <div className="month-col month-col--prev">
              <div className="month-col__label">Mois dernier</div>
              <div className="month-col__value">{money(prevTotal)}</div>
              <div className="month-col__count">{f(d.prevMonthSales.count)} vente{d.prevMonthSales.count > 1 ? 's' : ''}</div>
            </div>
          </div>
          {evolution !== null ? (
            <div className={`month-evolution ${evoUp ? 'month-evolution--up' : 'month-evolution--down'}`}>
              {evoUp ? '▲' : '▼'} {Math.abs(evolution)}% par rapport au mois dernier
            </div>
          ) : (
            <div className="month-evolution month-evolution--neutral">
              Pas de données le mois dernier
            </div>
          )}
        </div>

        {/* ── PieChart — Répartition des ventes par catégorie ── */}
        <div className="card">
          <h2 className="card__title">Ventes par catégorie</h2>
          {(!d.salesByCategory || d.salesByCategory.length === 0) ? (
            <p className="card__empty">Aucune vente catégorisée</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie
                  isAnimationActive={false}
                  data={d.salesByCategory}
                  dataKey="total_revenue"
                  nameKey="name"
                  cx="50%" cy="46%"
                  outerRadius={82}
                  innerRadius={36}
                  paddingAngle={2}
                >
                  {d.salesByCategory.map((entry, i) => (
                    <Cell
                      key={i}
                      fill={entry.color || CHART_PALETTE[i % CHART_PALETTE.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v, name) => [money(v), name]}
                  contentStyle={tooltipStyle}
                  itemStyle={{ color: 'var(--text-1)' }}
                />
                <Legend
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: '12px', color: 'var(--text-2)', paddingTop: 8 }}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* ── Top 10 produits vendus ── */}
        <div className="card">
          <h2 className="card__title">Top 10 produits vendus</h2>
          {d.topProducts.length === 0 ? (
            <p className="card__empty">Aucune vente</p>
          ) : (
            <div className="table-wrap">
              <table className="table table--compact">
                <thead>
                  <tr>
                    <th style={{ width: 28 }}>#</th>
                    <th>Produit</th>
                    <th className="num">Qté</th>
                    <th className="num">CA ({currencySymbol()})</th>
                  </tr>
                </thead>
                <tbody>
                  {d.topProducts.map((p, i) => (
                    <tr key={i}>
                      <td className="muted mono">{i + 1}</td>
                      <td className="td-bold">{p.name}</td>
                      <td className="num mono">{f(p.total_qty)}</td>
                      <td className="num mono">{f(p.total_revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── Stock par catégorie (valeur inventaire) ── */}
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
                    <span className="mono td-bold">{money(c.total_value)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Marges les plus faibles ── */}
        <div className="card">
          <h2 className="card__title">Marges les plus faibles</h2>
          {(!d.marginProducts || d.marginProducts.length === 0) ? (
            <p className="card__empty">Aucun prix d'achat renseigné</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>Produit</th><th className="num">Achat</th><th className="num">Vente</th><th className="num">Marge</th></tr>
                </thead>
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

        {/* ── Stock faible ── */}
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
                      <td>{p.name}</td>
                      <td className="num mono">{p.quantity}</td>
                      <td className="num mono muted">{p.alert_threshold}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── Ventes récentes ── */}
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
                      <td className="num mono">{money(s.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── Derniers achats ── */}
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
                      <td className="num mono">{money(p.total)}</td>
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
