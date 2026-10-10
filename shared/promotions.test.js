const test = require('node:test');
const assert = require('node:assert/strict');
const { pickPromotion, discountedPrice } = require('./promotions');

test('la promotion la plus précise l\'emporte : produit, puis catégorie, puis toute la boutique', () => {
  const p = { id: 1, category_id: 7, price: 1000 };
  const promos = [
    { scope: 'all', type: 'percent', value: 50, active: 1 },
    { scope: 'category', category_id: 7, type: 'percent', value: 10, active: 1 },
    { scope: 'product', product_id: 1, type: 'fixed', value: 100, active: 1 },
  ];
  assert.equal(discountedPrice(p.price, pickPromotion(p, promos)), 900);
  assert.equal(discountedPrice(p.price, pickPromotion(p, promos.slice(0, 2))), 900);
  assert.equal(discountedPrice(p.price, pickPromotion({ ...p, category_id: null }, promos.slice(0, 2))), 500);
  assert.equal(pickPromotion(p, []), null);
  assert.equal(discountedPrice(1000, { type: 'fixed', value: 5000 }), 0);
});
