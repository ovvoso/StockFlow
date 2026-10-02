import React, { useState, useEffect, useCallback } from 'react';
import { CalendarDays, ChartColumn, Package, ShoppingCart, Target, Wallet } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  LineChart, Line, CartesianGrid,
} from 'recharts';
import { money, currencySymbol } from '../utils/money';
import { useDataRefresh } from '../context/DataRefreshContext';
import { useTheme } from '../context/ThemeContext';
import ClosingsReport from './ClosingsReport';
import { useFeature } from '../context/LicenseContext';
import UpgradeModal, { TierBadge } from '../components/license/UpgradeModal';

// Clôtures : Argent en caisse, licence Entreprise.
const TABS = ['Journalier', 'Mensuel', 'Annuel', 'Clôtures'];
const MONTHS_SHORT = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
const MONTHS_FULL  = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const DAYS_FR      = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

function fNum(n) { return Number(n || 0).toLocaleString('fr-FR'); }
function fCompact(v) {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M ${currencySymbol()}`;
  if (v >= 1_000)     return `${(v / 1_000).toFixed(0)}k ${currencySymbol()}`;
  return money(v);
}
function fAxis(v) {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000)     return `${(v / 1_000).toFixed(0)}k`;
  return v;
}

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rpt-tooltip">
      <div className="rpt-tooltip__label">{label}</div>
      <div className="rpt-tooltip__value">{money(payload[0].value)}</div>
      {payload[1] && <div className="rpt-tooltip__sub">{payload[1].name} : {fNum(payload[1].value)}</div>}
    </div>
  );
}

export default function ReportsPage({ showToast }) {
  const [tab, setTab] = useState(0);
  const cashSessions = useFeature('cashSessions');
  const [upgrade, setUpgrade] = useState(false);
  const [loading, setLoading] = useState(false);

  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);

  // Journalier
  const [selDate, setSelDate] = useState(todayStr);
  const [daily, setDaily] = useState(null);

  // Mensuel
  const [selYear,  setSelYear]  = useState(today.getFullYear());
  const [selMonth, setSelMonth] = useState(today.getMonth() + 1);
  const [monthly,  setMonthly]  = useState(null);

  // Annuel
  const [selAnnual, setSelAnnual] = useState(today.getFullYear());
  const [annual,    setAnnual]    = useState(null);

  const loadDaily = useCallback(async () => {
    setLoading(true);
    const res = await window.api.reports.daily({ date: selDate });
    if (res.success) setDaily(res);
    else showToast('Erreur chargement rapport', 'error');
    setLoading(false);
  }, [selDate]);

  const loadMonthly = useCallback(async () => {
    setLoading(true);
    const res = await window.api.reports.monthly({ year: selYear, month: selMonth });
    if (res.success) setMonthly(res);
    else showToast('Erreur chargement rapport', 'error');
    setLoading(false);
  }, [selYear, selMonth]);

  const loadAnnual = useCallback(async () => {
    setLoading(true);
    const res = await window.api.reports.annual({ year: selAnnual });
    if (res.success) setAnnual(res);
    else showToast('Erreur chargement rapport', 'error');
    setLoading(false);
  }, [selAnnual]);

  useEffect(() => { if (tab === 0) loadDaily(); },   [tab, loadDaily]);
  useEffect(() => { if (tab === 1) loadMonthly(); }, [tab, loadMonthly]);
  useEffect(() => { if (tab === 2) loadAnnual(); },  [tab, loadAnnual]);
  // Temps réel : l'onglet ouvert se met à jour à chaque vente, y compris des caisses reliées.
  useDataRefresh(() => [loadDaily, loadMonthly, loadAnnual][tab]?.());

  useTheme(); // couleurs des graphiques relues au changement de thème
  const accentColor = cssVar('--accent') || '#3b82f6';
  const borderColor = cssVar('--border') || '#2a3048';
  const text3Color  = cssVar('--text-3') || '#6a7394';

  const tooltipStyle = {
    background: 'var(--bg-2)', border: '1px solid var(--border)',
    borderRadius: '10px', fontSize: '13px', color: 'var(--text-1)',
  };

  // Computed label for selected date
  const dateLabelLong = (() => {
    const d = new Date(selDate + 'T12:00:00');
    return `${DAYS_FR[d.getDay()]} ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`;
  })();

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Rapports de ventes</h1>
          <p className="page__sub">Ventes et clôtures de caisse</p>
        </div>
      </div>

      {/* ── Onglets ── */}
      <div className="rpt-tabs">
        {TABS.map((t, i) => {
          const locked = i === 3 && !cashSessions;
          return (
            <button
              key={i}
              className={`rpt-tab ${tab === i ? 'rpt-tab--active' : ''} ${locked ? 'locked-action' : ''}`}
              onClick={() => (locked ? setUpgrade(true) : setTab(i))}
            >
              {t}{locked && <TierBadge featureKey="cashSessions" />}
            </button>
          );
        })}
      </div>

      {/* Barre de chargement */}
      {loading && <div className="rpt-loading-bar" />}

      {/* ═══ JOURNALIER ═══ */}
      {tab === 0 && (
        <div className="rpt-content">
          <div className="rpt-controls">
            <input
              type="date"
              value={selDate}
              max={todayStr}
              onChange={e => setSelDate(e.target.value)}
              className="rpt-date-input"
            />
            <span className="rpt-date-label">{dateLabelLong}</span>
          </div>

          {daily && (
            <>
              <div className="rpt-kpi-grid">
                <div className="rpt-kpi">
                  <span className="rpt-kpi__icon"><ShoppingCart size={20} aria-hidden="true" /></span>
                  <div>
                    <div className="rpt-kpi__label">Ventes</div>
                    <div className="rpt-kpi__value">{fNum(daily.summary.total_sales)}</div>
                  </div>
                </div>
                <div className="rpt-kpi rpt-kpi--accent">
                  <span className="rpt-kpi__icon"><Wallet size={20} aria-hidden="true" /></span>
                  <div>
                    <div className="rpt-kpi__label">CA du jour</div>
                    <div className="rpt-kpi__value">{money(daily.summary.ca)}</div>
                  </div>
                </div>
                <div className="rpt-kpi rpt-kpi--success">
                  <span className="rpt-kpi__icon"><Package size={20} aria-hidden="true" /></span>
                  <div>
                    <div className="rpt-kpi__label">Articles vendus</div>
                    <div className="rpt-kpi__value">{fNum(daily.summary.total_items)}</div>
                  </div>
                </div>
                <div className="rpt-kpi rpt-kpi--info">
                  <span className="rpt-kpi__icon"><Target size={20} aria-hidden="true" /></span>
                  <div>
                    <div className="rpt-kpi__label">Panier moyen</div>
                    <div className="rpt-kpi__value">
                      {daily.summary.total_sales > 0
                        ? `${money(Math.round(daily.summary.ca / daily.summary.total_sales))}`
                        : '— F'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Graphique par heure */}
              {daily.hourly?.length > 0 && (
                <div className="card rpt-chart-card">
                  <h3 className="card__title">Ventes par heure</h3>
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={daily.hourly} margin={{ top: 4, right: 8, left: 4, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={borderColor} vertical={false} />
                      <XAxis
                        dataKey="hour"
                        tickFormatter={h => `${h}h`}
                        tick={{ fontSize: 11, fill: text3Color }}
                        axisLine={false} tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: text3Color }}
                        axisLine={false} tickLine={false}
                        tickFormatter={fAxis}
                      />
                      <Tooltip
                        formatter={v => [`${money(v)}`, 'Total']}
                        labelFormatter={h => `${h}h00`}
                        contentStyle={tooltipStyle}
                        labelStyle={{ color: text3Color }}
                        itemStyle={{ color: accentColor }}
                        cursor={{ fill: borderColor, opacity: .4 }}
                      />
                      <Bar isAnimationActive={false} dataKey="revenue" fill={accentColor} radius={[5, 5, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Top produits */}
              {daily.topProducts?.length > 0 && (
                <div className="card">
                  <h3 className="card__title">Produits les plus vendus</h3>
                  <div className="table-wrap">
                    <table className="table table--compact">
                      <thead>
                        <tr>
                          <th style={{ width: 36 }}>#</th>
                          <th>Produit</th>
                          <th className="num">Qté</th>
                          <th className="num">CA</th>
                        </tr>
                      </thead>
                      <tbody>
                        {daily.topProducts.map((p, i) => (
                          <tr key={i}>
                            <td className="rpt-rank">#{i + 1}</td>
                            <td className="td-bold">{p.name}</td>
                            <td className="num mono">{fNum(p.qty_sold)}</td>
                            <td className="num mono rpt-amount">{money(p.revenue)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {daily.summary.total_sales === 0 && (
                <div className="card">
                  <p className="card__empty">Aucune vente ce jour-là</p>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ═══ MENSUEL ═══ */}
      {tab === 1 && (
        <div className="rpt-content">
          <div className="rpt-controls">
            <select
              value={selMonth}
              onChange={e => setSelMonth(Number(e.target.value))}
              className="rpt-select"
            >
              {MONTHS_FULL.map((m, i) => (
                <option key={i} value={i + 1}>{m}</option>
              ))}
            </select>
            <select
              value={selYear}
              onChange={e => setSelYear(Number(e.target.value))}
              className="rpt-select"
            >
              {[today.getFullYear(), today.getFullYear() - 1, today.getFullYear() - 2].map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          {monthly && (
            <>
              <div className="rpt-kpi-grid">
                <div className="rpt-kpi">
                  <span className="rpt-kpi__icon"><ShoppingCart size={20} aria-hidden="true" /></span>
                  <div>
                    <div className="rpt-kpi__label">Total ventes</div>
                    <div className="rpt-kpi__value">{fNum(monthly.summary.total_sales)}</div>
                  </div>
                </div>
                <div className="rpt-kpi rpt-kpi--accent">
                  <span className="rpt-kpi__icon"><Wallet size={20} aria-hidden="true" /></span>
                  <div>
                    <div className="rpt-kpi__label">CA du mois</div>
                    <div className="rpt-kpi__value">{money(monthly.summary.ca)}</div>
                  </div>
                </div>
                <div className="rpt-kpi rpt-kpi--success">
                  <span className="rpt-kpi__icon"><Package size={20} aria-hidden="true" /></span>
                  <div>
                    <div className="rpt-kpi__label">Articles vendus</div>
                    <div className="rpt-kpi__value">{fNum(monthly.summary.total_items)}</div>
                  </div>
                </div>
                <div className="rpt-kpi rpt-kpi--info">
                  <span className="rpt-kpi__icon"><Target size={20} aria-hidden="true" /></span>
                  <div>
                    <div className="rpt-kpi__label">Panier moyen</div>
                    <div className="rpt-kpi__value">
                      {monthly.summary.total_sales > 0
                        ? `${money(Math.round(monthly.summary.ca / monthly.summary.total_sales))}`
                        : '— F'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Courbe CA par jour */}
              <div className="card rpt-chart-card">
                <h3 className="card__title">
                  CA par jour — {MONTHS_FULL[selMonth - 1]} {selYear}
                </h3>
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={monthly.daily} margin={{ top: 4, right: 12, left: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={borderColor} vertical={false} />
                    <XAxis
                      dataKey="day"
                      tickFormatter={d => `${d}`}
                      tick={{ fontSize: 11, fill: text3Color }}
                      axisLine={false} tickLine={false}
                      interval={3}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: text3Color }}
                      axisLine={false} tickLine={false}
                      tickFormatter={fAxis}
                    />
                    <Tooltip
                      formatter={v => [`${money(v)}`, 'CA']}
                      labelFormatter={d => `Jour ${d}`}
                      contentStyle={tooltipStyle}
                      labelStyle={{ color: text3Color }}
                      itemStyle={{ color: accentColor }}
                    />
                    <Line
                      isAnimationActive={false}
                      type="monotone"
                      dataKey="revenue"
                      stroke={accentColor}
                      strokeWidth={2.5}
                      dot={{ fill: accentColor, r: 3, strokeWidth: 0 }}
                      activeDot={{ r: 5, strokeWidth: 0 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              {/* Top produits + Top clients */}
              <div className="rpt-split-grid">
                <div className="card">
                  <h3 className="card__title">Top produits</h3>
                  <div className="table-wrap">
                    <table className="table table--compact">
                      <thead>
                        <tr><th>Produit</th><th className="num">Qté</th><th className="num">CA</th></tr>
                      </thead>
                      <tbody>
                        {monthly.topProducts?.map((p, i) => (
                          <tr key={i}>
                            <td className="td-bold">{p.name}</td>
                            <td className="num mono">{fNum(p.qty_sold)}</td>
                            <td className="num mono rpt-amount">{money(p.revenue)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="card">
                  <h3 className="card__title">Top clients</h3>
                  <div className="table-wrap">
                    <table className="table table--compact">
                      <thead>
                        <tr><th>Client</th><th className="num">Ventes</th><th className="num">Total</th></tr>
                      </thead>
                      <tbody>
                        {monthly.topClients?.map((c, i) => (
                          <tr key={i}>
                            <td className="td-bold">{c.name}</td>
                            <td className="num mono">{c.total_sales}</td>
                            <td className="num mono rpt-amount">{money(c.total_amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══ ANNUEL ═══ */}
      {tab === 2 && (
        <div className="rpt-content">
          <div className="rpt-controls">
            <select
              value={selAnnual}
              onChange={e => setSelAnnual(Number(e.target.value))}
              className="rpt-select"
            >
              {[today.getFullYear(), today.getFullYear() - 1, today.getFullYear() - 2].map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          {annual && (
            <>
              <div className="rpt-kpi-grid">
                <div className="rpt-kpi">
                  <span className="rpt-kpi__icon"><ShoppingCart size={20} aria-hidden="true" /></span>
                  <div>
                    <div className="rpt-kpi__label">Total ventes</div>
                    <div className="rpt-kpi__value">{fNum(annual.summary.total_sales)}</div>
                  </div>
                </div>
                <div className="rpt-kpi rpt-kpi--accent">
                  <span className="rpt-kpi__icon"><Wallet size={20} aria-hidden="true" /></span>
                  <div>
                    <div className="rpt-kpi__label">CA annuel</div>
                    <div className="rpt-kpi__value">{money(annual.summary.ca)}</div>
                  </div>
                </div>
                <div className="rpt-kpi rpt-kpi--success">
                  <span className="rpt-kpi__icon"><CalendarDays size={20} aria-hidden="true" /></span>
                  <div>
                    <div className="rpt-kpi__label">Meilleur mois</div>
                    <div className="rpt-kpi__value">
                      {annual.bestMonth
                        ? MONTHS_SHORT[annual.bestMonth.month - 1]
                        : '—'}
                    </div>
                  </div>
                </div>
                <div className="rpt-kpi rpt-kpi--info">
                  <span className="rpt-kpi__icon"><ChartColumn size={20} aria-hidden="true" /></span>
                  <div>
                    <div className="rpt-kpi__label">Moy. mensuelle</div>
                    <div className="rpt-kpi__value">{money(annual.summary.monthly_avg)}</div>
                  </div>
                </div>
              </div>

              {/* BarChart CA mensuel */}
              <div className="card rpt-chart-card">
                <h3 className="card__title">CA mensuel — {selAnnual}</h3>
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart
                    data={MONTHS_SHORT.map((m, i) => {
                      const found = annual.monthly?.find(x => x.month === i + 1);
                      return { month: m, revenue: found?.revenue || 0, count: found?.count || 0 };
                    })}
                    margin={{ top: 4, right: 8, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={borderColor} vertical={false} />
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 12, fill: text3Color }}
                      axisLine={false} tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: text3Color }}
                      axisLine={false} tickLine={false}
                      tickFormatter={fAxis}
                    />
                    <Tooltip
                      formatter={(v, name) => name === 'revenue' ? [`${money(v)}`, 'CA'] : [v, 'Ventes']}
                      contentStyle={tooltipStyle}
                      labelStyle={{ color: text3Color }}
                      itemStyle={{ color: accentColor }}
                      cursor={{ fill: borderColor, opacity: .4 }}
                    />
                    <Bar isAnimationActive={false} dataKey="revenue" fill={accentColor} radius={[5, 5, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Top produits annuel */}
              <div className="card">
                <h3 className="card__title">Meilleurs produits de l'année</h3>
                <div className="table-wrap">
                  <table className="table table--compact">
                    <thead>
                      <tr>
                        <th style={{ width: 36 }}>#</th>
                        <th>Produit</th>
                        <th className="num">Qté vendue</th>
                        <th className="num">CA</th>
                      </tr>
                    </thead>
                    <tbody>
                      {annual.topProducts?.map((p, i) => (
                        <tr key={i}>
                          <td className="rpt-rank">#{i + 1}</td>
                          <td className="td-bold">{p.name}</td>
                          <td className="num mono">{fNum(p.qty_sold)}</td>
                          <td className="num mono rpt-amount">{money(p.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══ CLÔTURES ═══ */}
      {tab === 3 && cashSessions && <ClosingsReport />}
      {upgrade && <UpgradeModal featureKey="cashSessions" onClose={() => setUpgrade(false)} />}
    </div>
  );
}
