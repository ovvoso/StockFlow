// Promotion applicable à un produit, et prix remisé. Règle unique, utilisée par le
// moteur (enregistrement de la vente) et par une Caisse reliée hors ligne.

const SCOPE_RANK = { product: 1, category: 2, all: 3 };

/** promotions : promotions actives à la date du jour (déjà filtrées sur les dates). */
function pickPromotion(product, promotions) {
  const matching = (promotions || []).filter((pr) => Number(pr.active) !== 0 && (
    (pr.scope === 'product' && pr.product_id === product.id)
    || (pr.scope === 'category' && product.category_id != null && pr.category_id === product.category_id)
    || pr.scope === 'all'
  ));
  matching.sort((a, b) => (SCOPE_RANK[a.scope] - SCOPE_RANK[b.scope]) || (b.value - a.value));
  return matching[0] || null;
}

function discountedPrice(price, promo) {
  if (!promo) return price;
  if (promo.type === 'percent') return Math.round(price * (1 - promo.value / 100));
  if (promo.type === 'fixed') return Math.max(0, price - promo.value);
  return price;
}

module.exports = { pickPromotion, discountedPrice };
