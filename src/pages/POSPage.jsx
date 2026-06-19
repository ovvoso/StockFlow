import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';

export default function POSPage({ showToast, storeId, onExit }) {
  const { user } = useAuth();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [clients, setClients] = useState([]);
  const [cart, setCart] = useState([]);
  const [filterCat, setFilterCat] = useState('all');
  const [search, setSearch] = useState('');
  const [clientId, setClientId] = useState('');
  const [processing, setProcessing] = useState(false);
  const [lastSaleId, setLastSaleId] = useState(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const searchRef = useRef(null);
  const barcodeRef = useRef(null);

  const load = useCallback(async () => {
    const [p, c, cl] = await Promise.all([
      window.api.products.getAll(),
      window.api.categories.getAll(),
      window.api.clients.getAll(),
    ]);
    setProducts(p); setCategories(c); setClients(cl);
  }, []);

  useEffect(() => { load(); }, [load]);

  // Focus barcode field on mount
  useEffect(() => {
    if (barcodeRef.current) barcodeRef.current.focus();
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    function handleKey(e) {
      if (e.key === 'Escape') {
        if (showSuccess) { setShowSuccess(false); return; }
        if (cart.length > 0 && confirm('Abandonner la vente en cours ?')) {
          setCart([]); setClientId('');
        }
      }
      if (e.key === 'F2') { e.preventDefault(); barcodeRef.current?.focus(); }
      if (e.key === 'F4' && cart.length > 0) { e.preventDefault(); handlePayment(); }
      if (e.key === 'F10') { e.preventDefault(); onExit && onExit(); }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [cart, showSuccess]);

  // ── Add product to cart ─────────────────────────────────────
  async function addProductToCart(product) {
    const existing = cart.find(c => c.product_id === product.id);
    const curQty = existing ? existing.quantity : 0;
    if (curQty + 1 > product.quantity) {
      showToast(`Stock insuffisant pour "${product.name}"`, 'error');
      return;
    }

    // Check promotion
    const promo = await window.api.promotions.getForProduct(product.id);
    const finalPrice = promo ? promo.discounted_price : product.price;

    if (existing) {
      setCart(cart.map(c => c.product_id === product.id
        ? { ...c, quantity: c.quantity + 1 }
        : c
      ));
    } else {
      setCart([...cart, {
        product_id: product.id,
        product_name: product.name,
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
      if (item && newQty > item.max_qty) {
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
    }
  }

  // ── Barcode scan ────────────────────────────────────────────
  async function handleBarcodeScan(e) {
    if (e.key !== 'Enter') return;
    const code = e.target.value.trim();
    if (!code) return;
    e.target.value = '';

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

  // ── Payment ─────────────────────────────────────────────────
  async function handlePayment() {
    if (cart.length === 0 || processing) return;
    setProcessing(true);

    const r = await window.api.sales.create({
      client_id: clientId ? Number(clientId) : null,
      items: cart.map(c => ({ product_id: c.product_id, quantity: c.quantity })),
      created_by: user?.id,
      store_id: storeId || null,
    });

    if (r.success) {
      setLastSaleId(r.id);
      setShowSuccess(true);
      setCart([]);
      setClientId('');
      load(); // refresh stock
    } else {
      showToast(r.error, 'error');
    }
    setProcessing(false);
  }

  async function handlePrintReceipt() {
    if (!lastSaleId) return;
    showToast("Cette application ne prend pas en charge l'apercu avant impression", 'info');
    await window.api.receipt.print(lastSaleId);
    showToast('Ticket envoyé à l\'imprimante', 'success');
  }

  async function handleReceiptPDF() {
    if (!lastSaleId) return;
    const r = await window.api.receipt.pdf(lastSaleId);
    if (r.success) showToast('Reçu PDF enregistré', 'success');
  }

  function handleNewSale() {
    setShowSuccess(false);
    setLastSaleId(null);
    if (barcodeRef.current) barcodeRef.current.focus();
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

  // ── Success overlay ─────────────────────────────────────────
  if (showSuccess) {
    return (
      <div className="pos">
        <div className="pos-success">
          <div className="pos-success__icon">✓</div>
          <h2 className="pos-success__title">Vente enregistrée</h2>
          <p className="pos-success__sub">Vente #{lastSaleId} — {f(subtotal)} F</p>
          <div className="pos-success__actions">
            <button className="pos-btn pos-btn--lg pos-btn--primary" onClick={handlePrintReceipt}>
              🖨️ Imprimer le ticket
            </button>
            <button className="pos-btn pos-btn--lg" onClick={handleReceiptPDF}>
              📄 Reçu PDF
            </button>
            <button className="pos-btn pos-btn--lg pos-btn--accent" onClick={handleNewSale}>
              Nouvelle vente →
            </button>
          </div>
          <p className="pos-success__hint">Appuyez sur Échap ou Entrée pour continuer</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pos">
      {/* ── Header bar ──────────────────────────────────────── */}
      <div className="pos-header">
        <div className="pos-header__left">
          <button className="pos-header__exit" onClick={onExit} title="Quitter la caisse (F10)">
            ✕
          </button>
          <span className="pos-header__title">◈ StockFlow Caisse</span>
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
        <div className="pos-header__right">
          <span className="pos-header__user">{user?.username}</span>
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
            {filtered.map(p => {
              const inCart = cart.find(c => c.product_id === p.id);
              return (
                <button key={p.id} className={`pos-product-card ${inCart ? 'pos-product-card--in-cart' : ''}`}
                  onClick={() => addProductToCart(p)}>
                  <div className="pos-product-card__name">{p.name}</div>
                  <div className="pos-product-card__price">{f(p.price)} F</div>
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
          </div>
        </div>

        {/* ── Right: Cart panel ─────────────────────────────── */}
        <div className="pos-cart">
          <div className="pos-cart__header">
            <h3>Panier <span className="pos-cart__count">{itemCount}</span></h3>
            <div className="pos-cart__header-actions">
              <select value={clientId} onChange={e => setClientId(e.target.value)} className="pos-client-select">
                <option value="">Sans client</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              {cart.length > 0 && (
                <button className="pos-btn pos-btn--sm pos-btn--ghost" onClick={clearCart}>Vider</button>
              )}
            </div>
          </div>

          <div className="pos-cart__items">
            {cart.length === 0 ? (
              <div className="pos-cart__empty">
                <span className="pos-cart__empty-icon">🛒</span>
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
                      {f(c.unit_price)} F
                    </div>
                  </div>
                  <div className="pos-cart-item__controls">
                    <button className="pos-qty-btn" onClick={() => updateCartQty(c.product_id, c.quantity - 1)}>−</button>
                    <span className="pos-cart-item__qty">{c.quantity}</span>
                    <button className="pos-qty-btn" onClick={() => updateCartQty(c.product_id, c.quantity + 1)}>+</button>
                  </div>
                  <div className="pos-cart-item__total">
                    {f(c.unit_price * c.quantity)} F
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
                <span>-{f(promoSavings)} F</span>
              </div>
            )}
            <div className="pos-cart__total">
              <span>TOTAL</span>
              <span className="pos-cart__total-value">{f(subtotal)} F</span>
            </div>
            <button
              className="pos-pay-btn"
              onClick={handlePayment}
              disabled={cart.length === 0 || processing}
            >
              {processing ? 'Traitement…' : `Encaisser ${f(subtotal)} F (F4)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
