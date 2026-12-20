import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Check, FileText, HardDrive, Printer, ShoppingCart, Wifi, WifiOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AppLogo from '../components/AppLogo';
import { money, currencySymbol } from '../utils/money';
import { LockIcon } from '../components/Sidebar';
import { formatTicket } from '../../shared/ticket';
import { useDataRefresh } from '../context/DataRefreshContext';
import { useStation } from '../context/StationContext';
import { useFeature } from '../context/LicenseContext';
import UpgradeModal, { TierBadge } from '../components/license/UpgradeModal';
import RegisterStationDialog from '../components/RegisterStationDialog';
import Modal from '../components/Modal';
import PrinterSettings from '../components/PrinterSettings';
import { OpeningDialog, ClosingDialog, MovementDialog } from '../components/cash/CashDialogs';
import useBarcodeScanner from '../hooks/useBarcodeScanner';
import { normalizeBarcode } from '../../shared/barcode';

// Au-delà, la grille ralentirait l'écran : on scanne ou on recherche.
const GRID_LIMIT = 120;

export default function POSPage({ showToast, storeId, onExit, onLock, exitLabel = 'Quitter la caisse (F10)', link = null }) {
  const { user, isAdmin } = useAuth();
  // Session de caisse (ouverture, clôture) et moyen de paiement.
  const [cashSession, setCashSession] = useState(null);
  // Argent en caisse (fond, espèces, clôture) : licence Entreprise uniquement.
  const cashSessions = useFeature('cashSessions');
  const [upgrade, setUpgrade] = useState(false);
  const [stationOpen, setStationOpen] = useState(false);
  const [lastFloat, setLastFloat] = useState(0);
  const [cashDialog, setCashDialog] = useState(null); // 'open' | 'close' | 'movement'
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paymentRef, setPaymentRef] = useState('');
  const [payAfterOpen, setPayAfterOpen] = useState(false);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [clients, setClients] = useState([]);
  const [cart, setCart] = useState([]);
  const [filterCat, setFilterCat] = useState('all');
  const [search, setSearch] = useState('');
  const [clientId, setClientId] = useState('');
  const [processing, setProcessing] = useState(false);
  // Dernière vente : affichée à la place du panier vide, jusqu'à l'article suivant.
  const [lastSale, setLastSale] = useState(null); // { id, ticket, total, change }
  const [printing, setPrinting] = useState(null); // null | 'busy' | 'done' | message d'erreur
  const [printerOpen, setPrinterOpen] = useState(false);
  const [amountReceived, setAmountReceived] = useState(0);
  const [tva, setTva] = useState({ enabled: false, rate: 0 });
  const searchRef = useRef(null);
  const barcodeRef = useRef(null);

  // Réglages du Mode Caisse (Paramètres › Mode Caisse). Client : activé par défaut sur
  // un Poste unique ou principal, désactivé par défaut sur une Caisse reliée.
  const isLinkedRegister = useStation().role === 'register';
  const [askClient, setAskClient] = useState(!isLinkedRegister);
  const [sellBeyondStock, setSellBeyondStock] = useState(true);

  // Catalogue : chargé en entier une fois, puis seuls les produits modifiés depuis
  // (stock après une vente, prix…) sont redemandés à chaque mise à jour.
  const productSeq = useRef(-1);
  const loadProducts = useCallback(async () => {
    const { seq, rows, ids } = await window.api.products.getChanges(productSeq.current);
    const first = productSeq.current === -1;
    productSeq.current = seq;
    if (first) return rows;
    // Produits modifiés (vendus, réapprovisionnés…) remontés en tête, comme au premier chargement.
    setProducts((cur) => {
      const changed = new Set(rows.map((r) => r.id));
      const alive = new Set(ids);
      return [...rows, ...cur.filter((p) => alive.has(p.id) && !changed.has(p.id))];
    });
    return undefined;
  }, []);

  const load = useCallback(async () => {
    const [p, c, cl, tvaEnabled, tvaRate, ask, beyond] = await Promise.all([
      loadProducts(),
      window.api.categories.getAll(),
      window.api.clients.getAll(),
      window.api.settings.get('tva_enabled'),
      window.api.settings.get('tva_rate'),
      window.api.settings.get(isLinkedRegister ? 'register_ask_client' : 'pos_ask_client'),
      window.api.settings.get('sell_beyond_stock'),
    ]);
    if (p) setProducts(p);
    setCategories(c); setClients(cl);
    setTva({ enabled: tvaEnabled === '1', rate: Number(tvaRate || 0) });
    setAskClient(ask === null ? !isLinkedRegister : ask === '1');
    setSellBeyondStock(beyond !== '0');
  }, [isLinkedRegister, loadProducts]);

  useEffect(() => { load(); }, [load]);
  useDataRefresh(load);

  // Focus barcode field on mount
  useEffect(() => {
    if (barcodeRef.current) barcodeRef.current.focus();
  }, []);

  useBarcodeScanner((code) => scanCode(code), { enabled: !cashDialog && !upgrade && !stationOpen && !printerOpen });

  // Après un clic (quantité, catégorie, produit…), le curseur revient dans le champ de scan.
  function refocusScan(e) {
    if (e.target.closest('input, textarea, select, .modal-overlay')) return;
    setTimeout(() => {
      // Le clic a pu ouvrir une fenêtre ou placer le curseur dans un champ : on n'y touche pas.
      const active = document.activeElement;
      if (document.querySelector('.modal-overlay') || active?.closest?.('input, textarea, select')) return;
      barcodeRef.current?.focus();
    }, 0);
  }

  // Keyboard shortcuts
  useEffect(() => {
    function handleKey(e) {
      if (e.key === 'Escape') {
        if (document.querySelector('.modal-overlay')) return;
        if (cart.length > 0 && confirm('Abandonner la vente en cours ?')) {
          setCart([]); setClientId('');
        }
      }
      if (e.key === 'F2') { e.preventDefault(); barcodeRef.current?.focus(); }
      if (e.key === 'F4' && cart.length > 0 && !document.querySelector('.modal-overlay')) { e.preventDefault(); handlePayment(); }
      if (e.key === 'F10') { e.preventDefault(); onExit && onExit(); }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }); // à chaque rendu : F4 encaisse avec le paiement et le montant affichés

  // ── Add product to cart ─────────────────────────────────────
  async function addProductToCart(product) {
    const existing = cart.find(c => c.product_id === product.id);
    const curQty = existing ? existing.quantity : 0;
    if (curQty + 1 > product.quantity && !sellBeyondStock) {
      showToast(`Stock insuffisant pour "${product.name}"`, 'error');
      return;
    }

    // Check promotion
    const promo = await window.api.promotions.getForProduct(product.id);
    const basePrice = promo ? promo.discounted_price : product.price;
    // HT → TTC conversion for display (mirrors what createSale will do)
    const taxMode = product.tax_mode || 'ttc';
    const finalPrice = (tva.enabled && tva.rate > 0 && taxMode === 'ht')
      ? Math.round(basePrice * (1 + tva.rate / 100))
      : basePrice;

    if (existing) {
      setCart(cart.map(c => c.product_id === product.id
        ? { ...c, quantity: c.quantity + 1 }
        : c
      ));
    } else {
      setCart([...cart, {
        product_id: product.id,
        product_name: product.name,
        tax_mode: taxMode,
        unit_price: finalPrice,
        original_price: product.price,
        has_promo: !!promo,
        promo_name: promo?.name || '',
        quantity: 1,
        max_qty: product.quantity,
      }]);
    }
  }

  function updateCartQty(productId, newQty) {
    if (newQty <= 0) {
      setCart(cart.filter(c => c.product_id !== productId));
    } else {
      const item = cart.find(c => c.product_id === productId);
      if (item && newQty > item.max_qty && !sellBeyondStock) {
        showToast('Stock insuffisant', 'error');
        return;
      }
      setCart(cart.map(c => c.product_id === productId ? { ...c, quantity: newQty } : c));
    }
  }

  function removeFromCart(productId) {
    setCart(cart.filter(c => c.product_id !== productId));
  }

  function clearCart() {
    if (cart.length > 0 && confirm('Vider le panier ?')) {
      setCart([]);
      setClientId('');
      setAmountReceived(0);
      setPaymentMethod('cash');
      setPaymentRef('');
    }
  }

  // ── Barcode scan ────────────────────────────────────────────
  // Le scan est capté où que soit le curseur (useBarcodeScanner) ou dans le champ de scan.
  async function handleBarcodeScan(e) {
    if (e.key !== 'Enter' && e.key !== 'Tab') return;
    e.preventDefault();
    const code = e.target.value;
    e.target.value = '';
    scanCode(code);
  }

  async function scanCode(raw) {
    const code = normalizeBarcode(raw);
    if (!code) return;
    const product = await window.api.products.getByBarcode(code);
    if (product) {
      addProductToCart(product);
      showToast(`${product.name} ajouté`, 'success');
    } else {
      showToast(`Code "${code}" non reconnu`, 'error');
    }
  }

  // ── Totals ──────────────────────────────────────────────────
  const subtotal = cart.reduce((s, c) => s + c.unit_price * c.quantity, 0);
  const promoSavings = cart.reduce((s, c) => s + (c.has_promo ? (c.original_price - c.unit_price) * c.quantity : 0), 0);
  const itemCount = cart.reduce((s, c) => s + c.quantity, 0);
  const change = amountReceived > 0 ? amountReceived - subtotal : null;

  // TVA breakdown (extracted from TTC prices)
  const tvaAmount = (tva.enabled && tva.rate > 0)
    ? Math.round(cart.reduce((s, c) => {
        if (c.tax_mode === 'exempt') return s;
        return s + c.unit_price * c.quantity * tva.rate / (100 + tva.rate);
      }, 0))
    : 0;
  const subtotalHT = subtotal - tvaAmount;

  // ── Session de caisse ───────────────────────────────────────
  const loadCash = useCallback(async () => {
    if (!user?.id || !cashSessions) return;
    const s = await window.api.cash.status(user.id);
    setCashSession(s.session);
    setLastFloat(s.lastFloat);
  }, [user?.id, cashSessions]);
  useEffect(() => { loadCash(); }, [loadCash]);
  // Caisse ouverte pendant un encaissement : la vente se poursuit sans nouveau clic.
  useEffect(() => {
    if (cashSession && payAfterOpen) { setPayAfterOpen(false); handlePayment(); }
  }, [cashSession, payAfterOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Payment ─────────────────────────────────────────────────
  async function handlePayment() {
    if (cart.length === 0 || processing) return;
    // Pas de vente sans ouverture : fond de caisse demandé à la première vente du service.
    if (cashSessions && !cashSession) { setPayAfterOpen(true); setCashDialog('open'); return; }
    setProcessing(true);

    const r = await window.api.sales.create({
      client_id: clientId ? Number(clientId) : null,
      items: cart.map(c => ({ product_id: c.product_id, quantity: c.quantity })),
      created_by: user?.id,
      store_id: storeId || null,
      payment_method: paymentMethod,
      payment_ref: paymentRef,
      require_session: cashSessions,
    });
    if (r.code === 'SESSION_REQUIRED') { setProcessing(false); setCashSession(null); setPayAfterOpen(true); setCashDialog('open'); return; }

    if (r.success) {
      setLastSale({ id: r.id, ticket: formatTicket(r.register_code, r.ticket_seq), total: r.total, change: amountReceived > 0 ? amountReceived - r.total : null });
      setPrinting(null);
      setCart([]);
      setClientId('');
      setAmountReceived(0);
      setPaymentMethod('cash');
      setPaymentRef('');
      load(); // refresh stock
      barcodeRef.current?.focus();
      // Le ticket sort tout seul ; la caisse est déjà prête pour le client suivant.
      window.api.printer.info().then((p) => { if (p.auto && (p.selected || p.printers.length)) printTicket(r.id, false); });
    } else {
      showToast(r.error, 'error');
    }
    setProcessing(false);
  }

  // Imprime le ticket d'une vente ; l'état n'est affiché que si c'est encore la dernière.
  const printingId = useRef(null);
  async function printTicket(saleId, dialog) {
    printingId.current = saleId;
    setPrinting('busy');
    const res = await window.api.receipt.print(saleId, { dialog });
    if (printingId.current !== saleId) {
      if (!res.success) showToast(`Ticket précédent non imprimé : ${res.error}`, 'error');
      return;
    }
    setPrinting(res.success ? 'done' : res.error);
  }

  async function handleReceiptPDF() {
    const r = await window.api.receipt.pdf(lastSale.id);
    if (r.success) showToast('Reçu PDF enregistré', 'success');
  }

  // ── Filtering ───────────────────────────────────────────────
  const filtered = products.filter(p => {
    if (p.quantity <= 0) return false;
    const matchCat = filterCat === 'all' || String(p.category_id) === filterCat;
    const matchSearch = !search || p.name.toLowerCase().includes(search.toLowerCase())
      || (p.barcode || '').includes(search);
    return matchCat && matchSearch;
  });

  const f = n => Number(n).toLocaleString('fr-FR');

  return (
    <div className="pos" onMouseUp={refocusScan}>
      {/* ── Header bar ──────────────────────────────────────── */}
      <div className="pos-header">
        <div className="pos-header__left">
          <button className="pos-header__exit" onClick={onExit} title={exitLabel} aria-label={exitLabel}>
            ✕
          </button>
          <button className="pos-header__exit pos-header__lock" onClick={onLock} title="Verrouiller (Ctrl+L)" aria-label="Verrouiller la session">
            <LockIcon />
          </button>
          {link && isAdmin && (
            <button className="pos-header__exit" onClick={() => setStationOpen(true)} title="Ce poste" aria-label="Ce poste">
              <HardDrive size={16} aria-hidden="true" />
            </button>
          )}
          <button className="pos-header__exit" onClick={() => setPrinterOpen(true)} title="Imprimante" aria-label="Imprimante">
            <Printer size={16} aria-hidden="true" />
          </button>
          <span className="pos-header__title"><AppLogo size={24} className="pos-header__logo" /> StockFlow Caisse</span>
        </div>
        <div className="pos-header__center">
          <input
            ref={barcodeRef}
            type="text"
            className="pos-barcode"
            placeholder="Scanner un code-barres (F2)…"
            onKeyDown={handleBarcodeScan}
          />
        </div>
        {cashSessions && (
          <div className="pos-cash">
            <span className={`pos-cash__state ${cashSession ? 'pos-cash__state--open' : ''}`}>
              {cashSession ? 'Caisse ouverte' : 'Caisse fermée'}
            </span>
            {isAdmin && (
              <button type="button" className="pos-btn pos-btn--sm pos-btn--ghost" onClick={() => setCashDialog('movement')} title="Entrée / sortie d'espèces">± Espèces</button>
            )}
            {cashSession && (
              <button type="button" className="pos-btn pos-btn--sm pos-btn--ghost" onClick={() => setCashDialog('close')}>Clôturer</button>
            )}
          </div>
        )}
        {!cashSessions && isAdmin && (
          <div className="pos-cash">
            <button type="button" className="pos-btn pos-btn--sm pos-btn--ghost" onClick={() => setUpgrade(true)}>
              Clôture de caisse <TierBadge featureKey="cashSessions" />
            </button>
          </div>
        )}
        <div className="pos-header__right">
          <div className="pos-header__who">
          {link && (
            <span className={`pos-link ${link.online ? 'pos-link--on' : 'pos-link--off'}`}
              title={link.online ? 'Relié au Poste principal' : 'Poste principal injoignable : ventes gardées sur cette caisse'}>
              {link.online ? <Wifi size={14} aria-hidden="true" /> : <WifiOff size={14} aria-hidden="true" />}
              {link.online ? 'En ligne' : 'Hors ligne'}
              {link.pending > 0 && <span className="pos-link__pending">{link.pending} en attente</span>}
            </span>
          )}
          <span className="pos-header__user">{user?.username}</span>
          </div>
          <span className="pos-header__shortcuts">F2 Scanner · F4 Payer · F10 Quitter</span>
        </div>
      </div>

      <div className="pos-body">
        {/* ── Left: Product grid ──────────────────────────────── */}
        <div className="pos-products">
          {/* Category tabs */}
          <div className="pos-cats">
            <button className={`pos-cat ${filterCat === 'all' ? 'pos-cat--active' : ''}`}
              onClick={() => setFilterCat('all')}>Tous</button>
            {categories.map(c => (
              <button key={c.id}
                className={`pos-cat ${filterCat === String(c.id) ? 'pos-cat--active' : ''}`}
                onClick={() => setFilterCat(String(c.id))}
                style={filterCat === String(c.id) ? { background: c.color, borderColor: c.color, color: '#fff' } : {}}>
                {c.name}
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="pos-search">
            <input ref={searchRef} type="text" placeholder="Rechercher un produit…"
              value={search} onChange={e => setSearch(e.target.value)} />
          </div>

          {/* Grid */}
          <div className="pos-grid">
            {filtered.slice(0, GRID_LIMIT).map(p => {
              const inCart = cart.find(c => c.product_id === p.id);
              return (
                <button key={p.id} className={`pos-product-card ${inCart ? 'pos-product-card--in-cart' : ''}`}
                  onClick={() => addProductToCart(p)}>
                  <div className="pos-product-card__name">{p.name}</div>
                  <div className="pos-product-card__price">{money(p.price)}</div>
                  <div className="pos-product-card__stock">Stock: {p.quantity}</div>
                  {p.category_name && (
                    <div className="pos-product-card__cat"
                      style={{ background: `${p.category_color}30`, color: p.category_color }}>
                      {p.category_name}
                    </div>
                  )}
                  {inCart && (
                    <div className="pos-product-card__badge">{inCart.quantity}</div>
                  )}
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="pos-grid__empty">Aucun produit trouvé</div>
            )}
            {filtered.length > GRID_LIMIT && (
              <div className="pos-grid__more">
                {filtered.length - GRID_LIMIT} autres produits : scannez ou affinez la recherche.
              </div>
            )}
          </div>
        </div>

        {/* ── Right: Cart panel ─────────────────────────────── */}
        <div className="pos-cart">
          <div className="pos-cart__header">
            <h3>Panier <span className="pos-cart__count">{itemCount}</span></h3>
            <div className="pos-cart__header-actions">
              {askClient && (
                <select value={clientId} onChange={e => setClientId(e.target.value)} className="pos-client-select">
                  <option value="">Sans client</option>
                  {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              )}
              {cart.length > 0 && (
                <button className="pos-btn pos-btn--sm pos-btn--ghost" onClick={clearCart}>Vider</button>
              )}
            </div>
          </div>

          <div className="pos-cart__items">
            {cart.length === 0 && lastSale ? (
              <div className="pos-done" key={lastSale.id} role="status">
                <span className="pos-done__check"><Check size={30} strokeWidth={3} aria-hidden="true" /></span>
                {lastSale.change > 0 ? (
                  <>
                    <span className="pos-done__label">Monnaie à rendre</span>
                    <span className="pos-done__amount">{money(lastSale.change)}</span>
                    <span className="pos-done__sub">Encaissé {money(lastSale.total)}</span>
                  </>
                ) : (
                  <>
                    <span className="pos-done__label">Encaissé</span>
                    <span className="pos-done__amount">{money(lastSale.total)}</span>
                  </>
                )}
                <div className="pos-done__actions">
                  <button type="button" className="pos-btn pos-btn--sm" onClick={() => printTicket(lastSale.id, true)} disabled={printing === 'busy'}>
                    <Printer size={15} aria-hidden="true" /> {printing === 'busy' ? 'Impression…' : printing === 'done' ? 'Réimprimer' : 'Imprimer'}
                  </button>
                  <button type="button" className="pos-btn pos-btn--sm" onClick={handleReceiptPDF}>
                    <FileText size={15} aria-hidden="true" /> PDF
                  </button>
                </div>
                {printing && printing !== 'busy' && printing !== 'done' && (
                  <button type="button" className="pos-done__warn" onClick={() => setPrinterOpen(true)}>{printing}. <u>Régler</u></button>
                )}
              </div>
            ) : cart.length === 0 ? (
              <div className="pos-cart__empty">
                <span className="pos-cart__empty-icon"><ShoppingCart size={40} aria-hidden="true" /></span>
                <p>Scannez ou cliquez un produit</p>
              </div>
            ) : (
              cart.map(c => (
                <div key={c.product_id} className="pos-cart-item">
                  <div className="pos-cart-item__info">
                    <div className="pos-cart-item__name">
                      {c.product_name}
                      {c.has_promo && <span className="promo-tag">★ {c.promo_name}</span>}
                    </div>
                    <div className="pos-cart-item__price">
                      {c.has_promo && c.original_price !== c.unit_price && (
                        <span className="price-original">{f(c.original_price)}</span>
                      )}
                      {money(c.unit_price)}
                    </div>
                  </div>
                  <div className="pos-cart-item__controls">
                    <button className="pos-qty-btn" onClick={() => updateCartQty(c.product_id, c.quantity - 1)}>−</button>
                    <span className="pos-cart-item__qty">{c.quantity}</span>
                    <button className="pos-qty-btn" onClick={() => updateCartQty(c.product_id, c.quantity + 1)}>+</button>
                  </div>
                  <div className="pos-cart-item__total">
                    {money(c.unit_price * c.quantity)}
                  </div>
                  <button className="pos-cart-item__remove" onClick={() => removeFromCart(c.product_id)}>✕</button>
                </div>
              ))
            )}
          </div>

          {/* Totals + Pay button */}
          <div className="pos-cart__footer">
            {promoSavings > 0 && (
              <div className="pos-cart__savings">
                <span>★ Économies</span>
                <span>-{money(promoSavings)}</span>
              </div>
            )}
            {tva.enabled && tva.rate > 0 && cart.length > 0 && (
              <div className="pos-tva-breakdown">
                <div className="pos-tva-row">
                  <span>Sous-total HT</span>
                  <span>{money(subtotalHT)}</span>
                </div>
                <div className="pos-tva-row">
                  <span>TVA {tva.rate}%</span>
                  <span>{money(tvaAmount)}</span>
                </div>
              </div>
            )}
            <div className="pos-cart__total">
              <span>TOTAL TTC</span>
              <span className="pos-cart__total-value">{money(subtotal)}</span>
            </div>

            {/* ── Moyen de paiement ── */}
            <div className="pos-method" role="radiogroup" aria-label="Moyen de paiement">
              {[['cash', 'Espèces'], ['mobile', 'Mobile Money'], ['card', 'Carte']].map(([m, label]) => (
                <button
                  key={m} type="button" role="radio" aria-checked={paymentMethod === m}
                  className={`pos-method__btn ${paymentMethod === m ? 'pos-method__btn--active' : ''}`}
                  onClick={() => setPaymentMethod(m)} tabIndex={-1}
                >{label}</button>
              ))}
            </div>
            {paymentMethod === 'mobile' && (
              <input
                className="pos-method__ref" value={paymentRef} maxLength={40}
                onChange={(e) => setPaymentRef(e.target.value)} placeholder="Référence de la transaction (facultatif)"
              />
            )}

            {/* ── Rendu de monnaie (espèces) ── */}
            {paymentMethod === 'cash' && (
            <div className="pos-payment">
              <div className="pos-payment__header">
                <span className="pos-payment__label">Montant reçu</span>
                <button
                  className="pos-payment__exact"
                  onClick={() => setAmountReceived(subtotal)}
                  tabIndex={-1}
                >
                  Exact
                </button>
              </div>
              <input
                type="number"
                className="pos-received-input"
                value={amountReceived || ''}
                onChange={e => setAmountReceived(Math.max(0, Number(e.target.value) || 0))}
                placeholder="0"
                min="0"
              />
              <div className="pos-quick-btns">
                {[1000, 2000, 5000, 10000].map(amt => (
                  <button
                    key={amt}
                    className="pos-quick-btn"
                    onClick={() => setAmountReceived(amountReceived + amt)}
                    tabIndex={-1}
                  >
                    +{f(amt)}
                  </button>
                ))}
              </div>
              {change !== null && (
                <div className={`pos-change ${change >= 0 ? 'pos-change--ok' : 'pos-change--short'}`}>
                  <span className="pos-change__label">
                    {change >= 0 ? 'Monnaie à rendre' : 'Insuffisant — manque'}
                  </span>
                  <span className="pos-change__value">{money(Math.abs(change))}</span>
                </div>
              )}
            </div>
            )}

            <button
              className="pos-pay-btn"
              onClick={handlePayment}
              disabled={cart.length === 0 || processing}
            >
              {processing ? 'Traitement…' : `Encaisser ${money(subtotal)} (F4)`}
            </button>
          </div>
        </div>
      </div>
      {upgrade && <UpgradeModal featureKey="cashSessions" onClose={() => setUpgrade(false)} />}
      {printerOpen && (
        <Modal title="Imprimante" isOpen onClose={() => setPrinterOpen(false)} width={420}><PrinterSettings /></Modal>
      )}
      {stationOpen && <RegisterStationDialog onClose={() => setStationOpen(false)} />}
      {cashDialog === 'open' && (
        <OpeningDialog
          userId={user?.id} lastFloat={lastFloat}
          onOpened={(session) => { setCashSession(session); setCashDialog(null); showToast('Caisse ouverte', 'success'); }}
          onClose={() => { setCashDialog(null); setPayAfterOpen(false); }}
        />
      )}
      {cashDialog === 'close' && (
        <ClosingDialog userId={user?.id} onClosed={() => { setCashDialog(null); loadCash(); }} onClose={() => setCashDialog(null)} />
      )}
      {cashDialog === 'movement' && (
        <MovementDialog
          userId={user?.id} cashierId={user?.id}
          onDone={(type, amount) => { setCashDialog(null); showToast(`${type === 'out' ? 'Sortie' : 'Entrée'} de ${money(amount)} enregistrée`, 'success'); }}
          onClose={() => setCashDialog(null)}
        />
      )}
    </div>
  );
}
