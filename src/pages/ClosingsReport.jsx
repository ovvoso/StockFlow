import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { money } from '../utils/money';
import { useDataRefresh } from '../context/DataRefreshContext';

// Rapports › Clôtures : historique des sessions de caisse et écarts (pour le gérant).
const iso = (d) => d.toISOString().slice(0, 10);

function fmt(sqlDate) {
  if (!sqlDate) return '';
  return new Date(`${sqlDate.replace(' ', 'T')}Z`).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export default function ClosingsReport() {
  const [from, setFrom] = useState(iso(new Date(Date.now() - 6 * 86400000)));
  const [to, setTo] = useState(iso(new Date()));
  const [register, setRegister] = useState('');
  const [seller, setSeller] = useState('');
  const [rows, setRows] = useState([]);

  const load = useCallback(async () => setRows(await window.api.cash.listSessions({ from, to })), [from, to]);
  useEffect(() => { load(); }, [load]);
  useDataRefresh(load);

  const registers = useMemo(() => [...new Set(rows.map((r) => r.register_code))].sort(), [rows]);
  const sellers = useMemo(() => [...new Set(rows.map((r) => r.username).filter(Boolean))].sort(), [rows]);
  const shown = rows.filter((r) => (!register || r.register_code === register) && (!seller || r.username === seller));
  const withDiff = shown.filter((r) => Math.abs(r.difference) > 0);
  const totalDiff = shown.reduce((n, r) => n + (r.difference || 0), 0);

  return (
    <div className="rpt-content">
      <div className="rpt-controls">
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rpt-date-input" />
        <span className="muted">→</span>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rpt-date-input" />
        <select value={register} onChange={(e) => setRegister(e.target.value)} className="rpt-date-input">
          <option value="">Toutes les caisses</option>
          {registers.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={seller} onChange={(e) => setSeller(e.target.value)} className="rpt-date-input">
          <option value="">Tous les caissiers</option>
          {sellers.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
      </div>

      <div className="reg-kpis">
        <div className="reg-kpi"><span className="reg-kpi__value">{shown.length}</span><span className="reg-kpi__label">{shown.length > 1 ? 'clôtures' : 'clôture'}</span></div>
        <div className="reg-kpi"><span className="reg-kpi__value">{withDiff.length}</span><span className="reg-kpi__label">avec écart</span></div>
        <div className="reg-kpi">
          <span className={`reg-kpi__value ${totalDiff < 0 ? 'diff--neg' : totalDiff > 0 ? 'diff--pos' : ''}`}>{money(totalDiff)}</span>
          <span className="reg-kpi__label">écart total</span>
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table className="table table--compact">
            <thead>
              <tr>
                <th>Clôture</th><th>Caisse</th><th>Caissier</th><th>Ouverture → clôture</th>
                <th className="num">Fond</th><th className="num">Espèces</th><th className="num">Mobile</th><th className="num">Carte</th>
                <th className="num">Attendu</th><th className="num">Compté</th><th className="num">Écart</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && <tr><td colSpan={11} className="muted">Aucune clôture sur cette période.</td></tr>}
              {shown.map((r) => (
                <tr key={r.id}>
                  <td className="mono muted">n°{r.id}</td>
                  <td className="mono td-bold">{r.register_code}</td>
                  <td>{r.username || '—'}</td>
                  <td className="muted">{fmt(r.opened_at)} → {fmt(r.closed_at).slice(-5)}</td>
                  <td className="num mono">{money(r.opening_float)}</td>
                  <td className="num mono">{money(r.sales_cash)}</td>
                  <td className="num mono">{money(r.sales_mobile)}</td>
                  <td className="num mono">{money(r.sales_card)}</td>
                  <td className="num mono">{money(r.expected_cash)}</td>
                  <td className="num mono">{money(r.counted_cash)}</td>
                  <td className={`num mono td-bold ${r.difference < 0 ? 'diff--neg' : r.difference > 0 ? 'diff--pos' : 'diff--ok'}`}>
                    {r.difference > 0 ? '+' : ''}{money(r.difference)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
