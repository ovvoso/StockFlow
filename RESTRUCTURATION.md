# StockFlow — Plan de Restructuration

> Analyse complète du projet, problèmes identifiés et plan d'action par étape.

---

## 1. Analyse de la Structure Actuelle

```
stockflow/
├── electron/
│   ├── database/index.js      # 1 seul fichier (~1000+ lignes)
│   ├── main.js                # IPC handlers + création fenêtre (~400 lignes)
│   ├── pdfGenerator.js
│   ├── receiptGenerator.js
│   ├── backupManager.js
│   └── preload.js
├── src/
│   ├── components/            # Modal, Sidebar, Toast, StatCard, NotificationPanel, Pagination
│   ├── context/               # AuthContext, ThemeContext
│   ├── pages/                 # 12 pages monolithiques (200–450 lignes chacune)
│   ├── styles/global.css      # 1 seul fichier CSS (~1800+ lignes)
│   ├── App.jsx
│   └── index.jsx
├── public/index.html
├── package.json
└── webpack.config.js
```

---

## 2. Problèmes de Performance Critiques

### 2.1 Requêtes Inefficaces dans `electron/main.js`

**Problème grave — charge TOUT pour trouver UN élément :**

```js
// AVANT (main.js ligne ~356) — charge toutes les ventes juste pour en trouver une
ipcMain.handle('receipt:print', async (_e, saleId) => {
  const sales = db.getSales();              // charge TOUTES les ventes
  const sale = sales.find(s => s.id === saleId); // cherche 1 seul ID
  ...
});

// AVANT (main.js lignes ~105, 113) — même problème pour produits/clients/fournisseurs
ipcMain.handle('products:update', (_e, id, d) => {
  const prods = db.getAllProducts();       // charge TOUS les produits
  const p = prods.find(x => x.id === id); // juste pour le nom dans le log
  ...
});
```

**Solution recommandée :**
```js
// Ajouter dans database/index.js :
function getSaleById(id) {
  return queryOne('SELECT * FROM sales WHERE id = ?', [id]);
}
function getProductById(id) {
  return queryOne('SELECT * FROM products WHERE id = ?', [id]);
}
// etc.
```

### 2.2 Chargement Inutile dans `ReturnsPage.jsx`

```js
// AVANT — charge TOUTES les ventes pour en trouver une par ID
const allSales = await window.api.sales.getAll({});
const sale = allSales.find(s => s.id === id);

// APRES — ajouter un endpoint dédié
const sale = await window.api.sales.getById(id);
```

### 2.3 Absence de Pagination Côté Base de Données

Toutes les tables sont chargées intégralement à chaque visite de page.
Avec 1000 produits, le transfert IPC (Electron main → renderer) est inutilement lourd.

**Solution : pagination LIMIT/OFFSET dans les requêtes SQL**
```sql
-- Au lieu de : SELECT * FROM products
-- Utiliser :
SELECT * FROM products LIMIT ? OFFSET ?
```

### 2.4 Absence de `useMemo` sur les Filtres

Dans chaque page, les listes filtrées sont recalculées à chaque rendu React :
```js
// AVANT — recalculé à chaque render
const filtered = products.filter(p => ...);

// APRES — mémoïsé, recalculé seulement si dépendances changent
const filtered = useMemo(() =>
  products.filter(p => ...),
  [products, search, filterCat]
);
```

### 2.5 Sauvegarde de la BD à Chaque Écriture

Dans `database/index.js`, `save()` appelle `fs.writeFileSync` à chaque opération.
Pour les sauvegardes fréquentes (ventes POS rapides), cela bloque le thread.

**Solution :** utiliser une sauvegarde en différé (debounce de 2-3 secondes).

---

## 3. Problèmes de Qualité de Code

### 3.1 Duplication de la Fonction de Formatage

```js
// Présent dans CHAQUE page (ProductsPage, SalesPage, ClientsPage, etc.)
const f = n => Number(n).toLocaleString('fr-FR');
```

**Solution :** créer `src/utils/format.js`
```js
export const fCurrency = n => Number(n).toLocaleString('fr-FR');
export const fDate = d => new Date(d).toLocaleDateString('fr-FR');
export const fDateTime = d => new Date(d).toLocaleString('fr-FR');
```

### 3.2 Logique de Filtres Date Dupliquée

`filterMode / filterDate / filterMonth` + `getFilters()` sont copiés-collés dans :
- `SalesPage.jsx`
- `PurchasesPage.jsx`
- `ReturnsPage.jsx`

**Solution :** créer `src/hooks/useDateFilter.js`
```js
export function useDateFilter() {
  const [filterMode, setFilterMode] = useState('all');
  const [filterDate, setFilterDate] = useState(today());
  const [filterMonth, setFilterMonth] = useState(thisMonth());
  const getFilters = useCallback(() => { ... }, [...]);
  return { filterMode, setFilterMode, filterDate, setFilterDate, filterMonth, setFilterMonth, getFilters };
}
```

### 3.3 `confirm()` Natif pour les Suppressions

Utiliser `window.confirm()` bloque le thread et n'est pas stylisable.
**Solution :** créer un composant `ConfirmModal` réutilisable.

### 3.4 `database/index.js` Monolithique (1000+ lignes)

Un seul fichier contient toutes les opérations DB.
**Solution :** découper par domaine :
```
electron/database/
├── index.js          # init, save, migrations
├── products.js       # CRUD produits + catégories
├── sales.js          # CRUD ventes + items
├── purchases.js      # CRUD achats
├── clients.js        # CRUD clients
├── suppliers.js      # CRUD fournisseurs
├── promotions.js     # CRUD promotions
├── activityLog.js    # journal + stats
└── settings.js       # settings + stores
```

### 3.5 Styles CSS Monolithiques

`global.css` contient plus de 1800 lignes.
**Solution :** découper par composant/page :
```
src/styles/
├── base.css          # variables, reset, typo
├── layout.css        # sidebar, main-content, page
├── components.css    # boutons, badges, modals, tables
├── forms.css         # inputs, selects, form-groups
└── pages/
    ├── products.css
    ├── sales.css
    └── ...
```

### 3.6 Absence de Loading States

Seul `ActivityLogPage` a un état de chargement.
Les autres pages affichent un tableau vide pendant le fetch IPC.
**Solution :** ajouter `const [loading, setLoading] = useState(true)` dans chaque page.

### 3.7 Gestion d'Erreurs Incomplète

Dans `ClientsPage` et `SuppliersPage`, les erreurs de `update/delete` ne sont pas gérées :
```js
// AVANT — pas de vérification du retour
await window.api.clients.update(editing.id, form);
showToast('Client modifié', 'success'); // affiché même si ça échoue

// APRES
const r = await window.api.clients.update(editing.id, form);
if (!r.success) { showToast(r.error, 'error'); return; }
showToast('Client modifié', 'success');
```

---

## 4. Structure Recommandée

```
stockflow/
├── electron/
│   ├── database/
│   │   ├── index.js          # init, migrations, save
│   │   ├── products.js
│   │   ├── sales.js
│   │   ├── purchases.js
│   │   ├── clients.js
│   │   ├── suppliers.js
│   │   ├── promotions.js
│   │   ├── returns.js
│   │   ├── activityLog.js
│   │   └── settings.js
│   ├── handlers/             # NOUVEAU : séparer les IPC handlers
│   │   ├── products.js
│   │   ├── sales.js
│   │   └── ...
│   ├── main.js               # uniquement création fenêtre + import handlers
│   ├── pdfGenerator.js
│   ├── receiptGenerator.js
│   ├── backupManager.js
│   └── preload.js
├── src/
│   ├── components/
│   │   ├── Modal.jsx
│   │   ├── Pagination.jsx    # NOUVEAU
│   │   ├── ConfirmModal.jsx  # NOUVEAU (remplace window.confirm)
│   │   ├── Sidebar.jsx
│   │   ├── StatCard.jsx
│   │   ├── Toast.jsx
│   │   └── NotificationPanel.jsx
│   ├── context/
│   │   ├── AuthContext.jsx
│   │   └── ThemeContext.jsx
│   ├── hooks/                # NOUVEAU
│   │   ├── useDateFilter.js
│   │   ├── usePagination.js
│   │   └── useSearch.js
│   ├── utils/                # NOUVEAU
│   │   └── format.js         # fCurrency, fDate, fDateTime
│   ├── pages/
│   │   └── ... (inchangées fonctionnellement)
│   ├── styles/
│   │   ├── base.css
│   │   ├── layout.css
│   │   ├── components.css
│   │   ├── forms.css
│   │   └── pages/
│   ├── App.jsx
│   └── index.jsx
```

---

## 5. Plan d'Action Priorisé

### Phase 1 — Performance Immédiate (TERMINÉE)
1. **Pagination frontend** — 20/page sur 8 pages (Products, Sales, Promotions, Purchases, Returns, Clients, Suppliers, Journal) ✓
2. **`useMemo`** sur les filtres client-side (Products, Clients, Suppliers) ✓
3. **`receipt:print/pdf`** — `getSaleById()` ajouté, plus de chargement de toutes les ventes ✓
4. **`products:update/delete`** — `getProductById()`, `getClientById()`, `getSupplierById()` ajoutés ✓
5. **`ReturnsPage`** — `sales.getById()` au lieu de `getAll({}).find()` ✓
6. **Index SQL** — ajoutés sur `sales.date`, `purchases.date`, `returns.created_at`, `products.barcode`, `activity_log.created_at/category` ✓

### Phase 2 — Qualité de Code (TERMINÉE)
6. **`src/utils/format.js`** créé — `fCurrency`, `fDate` utilisés dans 7 pages, suppression de 7 doublons ✓
7. **`src/hooks/useDateFilter.js`** créé — logique date factorisée depuis Sales, Purchases, Returns ✓
8. **Loading states** ajoutés dans 7 pages (Products, Sales, Purchases, Returns, Clients, Suppliers, Promotions) avec animation pulse ✓
9. **Gestion d'erreurs** corrigée dans Clients et Fournisseurs (update/delete vérifient maintenant `r.success`) ✓

### Phase 3 — Architecture (TERMINÉE)
10. **Découper `database/index.js`** en fichiers par domaine (db.js + 13 modules) ✓
11. **Découper `global.css`** en base.css, layout.css, components.css, forms.css + suppression ✓
12. **Créer `ConfirmModal` + `useConfirm`** — remplace `window.confirm()` dans 10 pages ✓

### Phase 4 — Performance Avancée (TERMINÉE)
13. **Pagination SQL** (LIMIT/OFFSET) côté backend ✓
    - `getSalesPaginated` / `getPurchasesPaginated` / `getReturnsPaginated` → `{ rows, total, totalAmount }` via 2 requêtes SQL (COUNT+SUM + LIMIT/OFFSET)
    - `getProductsFiltered({ search, category_id })` → filtrage SQL server-side, pagination client
    - Pages mises à jour : SalesPage, PurchasesPage, ReturnsPage, ProductsPage
14. **Debounce de la sauvegarde DB** (`save()`) ✓
    - `save()` différé de 2 secondes — batche les écritures rapides du POS
    - `saveNow()` pour les flush immédiats (init, reload, before-quit)
    - `app.on('before-quit')` garantit qu'aucune donnée n'est perdue à la fermeture
15. **Index SQL** sur les colonnes fréquemment filtrées ✓
    ```sql
    CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(date);
    CREATE INDEX IF NOT EXISTS idx_purchases_date ON purchases(date);
    CREATE INDEX IF NOT EXISTS idx_returns_created_at ON returns(created_at);
    CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);
    CREATE INDEX IF NOT EXISTS idx_activity_created_at ON activity_log(created_at);
    CREATE INDEX IF NOT EXISTS idx_activity_category ON activity_log(category);
    ```

---

## 6. Ce qui Fonctionne Bien

- Architecture Electron + React : bonne séparation main/renderer avec `contextIsolation: true`
- Système de thème clair/sombre bien implémenté
- Journal d'activité avec pagination backend (50/page) : bon exemple a generaliser
- Gestion des promotions avec scope produit/catégorie/tout : bien conçue
- Système de backup automatique intégré
- Scan de code-barres USB géré proprement
- Système de rôles (superadmin/admin/user) cohérent
