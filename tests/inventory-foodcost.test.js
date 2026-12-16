'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const store = require('../db/sqlite-store');
const inv = require('../services/inventory-foodcost');

test('Chantier 8 — Ingredients Stock, Recipe BOM, Food-Cost Margins, Auto-Mode86 & Cancel Restore', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ph-inv-test-'));
  try {
    store.getDb(path.join(dir, 'test.db'));
    const tid = 'demo-pizza';

    // 1. Create 3 ingredients
    const dough = inv.upsertIngredient(tid, { name: 'Pâte 48h', unit: 'g', stock_qty: 1000, min_threshold: 300, unit_cost_ht: 0.002, auto_mode86: true });
    const sauce = inv.upsertIngredient(tid, { name: 'Sauce Tomate', unit: 'g', stock_qty: 500, min_threshold: 100, unit_cost_ht: 0.003, auto_mode86: true });
    const mozza = inv.upsertIngredient(tid, { name: 'Mozzarella Fior di Latte', unit: 'g', stock_qty: 200, min_threshold: 150, unit_cost_ht: 0.009, auto_mode86: true });

    // 2. Map Pizza Margherita BOM (sell_price_ht = 10.00 €)
    const prod = inv.setProductRecipeBom(tid, {
      product_id: 'pizza-margherita',
      product_name: 'Pizza Margherita',
      sell_price_ht: 10.0,
      lines: [
        { ingredient_id: dough.id, qty_per_unit: 250 }, // 0.50 €
        { ingredient_id: sauce.id, qty_per_unit: 80 },  // 0.24 €
        { ingredient_id: mozza.id, qty_per_unit: 100 }  // 0.90 €
      ]
    });
    assert.equal(prod.food_cost_ht, 1.64);
    assert.equal(prod.gross_margin_ht, 8.36);
    assert.equal(prod.food_cost_pct, 16.4);
    assert.equal(prod.margin_pct, 83.6);

    // 3. Sell 2 Margheritas -> Mozzarella drops 200 -> 0 -> triggers auto_mode86!
    const sale = inv.consumeOrderStock(tid, 501, [{ product_id: 'pizza-margherita', quantity: 2 }]);
    assert.equal(sale.deducted.length, 3);
    assert.ok(sale.auto_mode86_product_ids.includes('pizza-margherita'), 'Depleted critical ingredient must trigger auto Mode 86');
    const summaryAfter = inv.computeFoodCostSummary(tid);
    assert.equal(summaryAfter.kpis.out_of_stock_count, 1);

    // 4. Cancel order 501 -> stock restored accurately (Mozzarella back to 200g)
    const rest = inv.restoreOrderStock(tid, 501, [{ product_id: 'pizza-margherita', quantity: 2 }]);
    assert.equal(rest.restored.length, 3);
    const mozzaAfter = inv.listIngredients(tid).find((i) => i.id === mozza.id);
    assert.equal(mozzaAfter.stock_qty, 200);
    assert.equal(mozzaAfter.is_out, false);
  } finally {
    store.closeDb();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
