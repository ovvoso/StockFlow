import React, { useState } from 'react';
import { Package, Receipt, Truck, Users } from 'lucide-react';
import * as XLSX from 'xlsx';
import { money, currencySymbol } from '../utils/money';

// ── Utilitaires CSV ──────────────────────────────────────────
function toCSV(rows, columns) {
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = columns.map(c => esc(c.label)).join(',');
  const lines  = rows.map(row => columns.map(c => esc(row[c.key])).join(','));
  return [header, ...lines].join('\r\n');
}

function downloadCSV(csv, filename) {
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a); URL.revokeObjectURL(url);
}

// ── Utilitaires Excel ────────────────────────────────────────
function downloadXLSX(rows, columns, sheetName, filename) {
  const aoa = [
    columns.map(c => c.label),
    ...rows.map(row => columns.map(c => row[c.key] ?? '')),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Largeurs de colonnes automatiques
  ws['!cols'] = columns.map(col => ({
    wch: Math.max(col.label.length + 4, 14),
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, filename);
}

// ── Helpers ──────────────────────────────────────────────────
function todayStr() { return new Date().toISOString().slice(0, 10); }
function monthStr() { return new Date().toISOString().slice(0, 7); }

function makeFilename(title, period, month, ext) {
  const suffix = period === 'month' ? `_${month}` : `_${todayStr()}`;
  return `StockFlow_${title}${suffix}.${ext}`;
}

// ── Définition des exports ───────────────────────────────────
const EXPORTS = [
  {
    key:       'products',
    icon:      Package,
    title:     'Produits',
    sheetName: 'Produits',
    desc:      'Catalogue complet : prix, stock et catégories.',
    filtered:  false,
    columns: [
      { key: 'barcode',         label: 'Code-barres'       },
      { key: 'name',            label: 'Nom'                },
      { key: 'category_name',   label: 'Catégorie'          },
      { key: 'price',           get label() { return `Prix de vente (${currencySymbol()})`; } },
      { key: 'cost_price',      get label() { return `Prix d'achat (${currencySymbol()})`; } },
      { key: 'quantity',        label: 'Stock actuel'       },
      { key: 'alert_threshold', label: "Seuil d'alerte"     },
    ],
  },
  {
    key:       'clients',
    icon:      Users,
    title:     'Clients',
    sheetName: 'Clients',
    desc:      'Liste complète des clients avec coordonnées.',
    filtered:  false,
    columns: [
      { key: 'name',       label: 'Nom'                 },
      { key: 'phone',      label: 'Téléphone'            },
      { key: 'email',      label: 'Email'                },
      { key: 'address',    label: 'Adresse'              },
      { key: 'created_at', label: "Date d'inscription"   },
    ],
  },
  {
    key:       'sales',
    icon:      Receipt,
    title:     'Ventes',
    sheetName: 'Ventes',
    desc:      'Historique des ventes selon la période.',
    filtered:  true,
    columns: [
      { key: 'id',              label: 'N° Vente'      },
      { key: 'date',            label: 'Date'           },
      { key: 'client_name',     label: 'Client'         },
      { key: 'store_name',      label: 'Boutique'       },
      { key: 'total_amount',    get label() { return `Total (${currencySymbol()})`; } },
      { key: 'discount_amount', get label() { return `Réductions (${currencySymbol()})`; } },
      { key: 'created_by_name', label: 'Caissier'       },
    ],
  },
  {
    key:       'purchases',
    icon:      Truck,
    title:     'Achats',
    sheetName: 'Achats',
    desc:      'Historique des achats selon la période.',
    filtered:  true,
    columns: [
      { key: 'id',              label: 'N° Achat'    },
      { key: 'date',            label: 'Date'         },
      { key: 'supplier_name',   label: 'Fournisseur'  },
      { key: 'store_name',      label: 'Boutique'     },
      { key: 'total',           get label() { return `Total (${currencySymbol()})`; } },
      { key: 'notes',           label: 'Notes'        },
      { key: 'created_by_name', label: 'Créé par'     },
    ],
  },
];

// ── Fetchers ─────────────────────────────────────────────────
async function fetchData(key, filters) {
  switch (key) {
    case 'products':  return window.api.products.getAll();
    case 'clients':   return window.api.clients.getAll();
    case 'sales':     return window.api.sales.getAll(filters);
    case 'purchases': return window.api.purchases.getAll(filters);
    default: return [];
  }
}

// ── Page ─────────────────────────────────────────────────────
export default function ExportsPage({ showToast }) {
  const [period,  setPeriod]  = useState('all');
  const [month,   setMonth]   = useState(monthStr);
  const [loading, setLoading] = useState({});

  function getFilters() {
    return period === 'month' ? { period: 'month', month } : {};
  }

  function setLoad(loadingKey, val) {
    setLoading(l => ({ ...l, [loadingKey]: val }));
  }

  async function handleExport(exp, format) {
    const loadingKey = `${exp.key}_${format}`;
    setLoad(loadingKey, true);
    try {
      const rows = await fetchData(exp.key, getFilters());
      if (!rows || rows.length === 0) {
        showToast('Aucune donnée à exporter', 'info');
        return;
      }
      if (format === 'csv') {
        const csv = toCSV(rows, exp.columns);
        downloadCSV(csv, makeFilename(exp.title, period, month, 'csv'));
      } else {
        downloadXLSX(rows, exp.columns, exp.sheetName, makeFilename(exp.title, period, month, 'xlsx'));
      }
      const label = format === 'csv' ? 'CSV' : 'Excel';
      showToast(`${rows.length} ligne(s) exportée(s) en ${label} — ${exp.title}`, 'success');
    } catch (err) {
      showToast("Erreur lors de l'export", 'error');
    } finally {
      setLoad(loadingKey, false);
    }
  }

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Exports</h1>
          <p className="page__sub">Téléchargez vos données en CSV ou Excel (.xlsx) — compatibles LibreOffice & Excel</p>
        </div>
      </div>

      {/* ── Filtre de période ── */}
      <div className="export-period-bar">
        <span className="export-period-bar__label">
          Période <span className="export-period-bar__scope">(Ventes &amp; Achats uniquement)</span>
        </span>
        <div className="filters-bar__group">
          <button
            className={`filter-btn ${period === 'all' ? 'filter-btn--active' : ''}`}
            onClick={() => setPeriod('all')}
          >
            Tout
          </button>
          <button
            className={`filter-btn ${period === 'month' ? 'filter-btn--active' : ''}`}
            onClick={() => setPeriod('month')}
          >
            Par mois
          </button>
        </div>
        {period === 'month' && (
          <input
            type="month"
            className="filter-input"
            value={month}
            onChange={e => setMonth(e.target.value)}
          />
        )}
      </div>

      {/* ── Grille des exports ── */}
      <div className="exports-grid">
        {EXPORTS.map(exp => (
          <div key={exp.key} className="export-card">
            <div className="export-card__header">
              <span className="export-card__icon"><exp.icon size={24} aria-hidden="true" /></span>
              <div className="export-card__meta">
                <h3 className="export-card__title">{exp.title}</h3>
                <p className="export-card__desc">{exp.desc}</p>
              </div>
            </div>

            <div className="export-card__cols">
              {exp.columns.map(col => (
                <span key={col.key} className="export-card__col-chip">{col.label}</span>
              ))}
            </div>

            {exp.filtered && period === 'month' && (
              <div className="export-card__period-badge">
                Période : {month}
              </div>
            )}

            <div className="export-card__actions">
              <button
                className="export-card__btn export-card__btn--csv"
                onClick={() => handleExport(exp, 'csv')}
                disabled={loading[`${exp.key}_csv`] || loading[`${exp.key}_xlsx`]}
                title="Télécharger en CSV (compatible tous tableurs)"
              >
                {loading[`${exp.key}_csv`] ? '…' : '↓ CSV'}
              </button>
              <button
                className="export-card__btn export-card__btn--xlsx"
                onClick={() => handleExport(exp, 'xlsx')}
                disabled={loading[`${exp.key}_csv`] || loading[`${exp.key}_xlsx`]}
                title="Télécharger en Excel .xlsx"
              >
                {loading[`${exp.key}_xlsx`] ? '…' : '↓ Excel'}
              </button>
            </div>
          </div>
        ))}
      </div>

    </div>
  );
}
