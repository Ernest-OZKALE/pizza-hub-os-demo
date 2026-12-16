'use strict';

const crypto = require('crypto');
const store = require('../db/sqlite-store');

const ALLOWED_UNITS = ['g', 'kg', 'ml', 'L', 'unit'];

function round3(n) {
  const v = Number(n);
  return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : 0;
}

function round2(n) {
  const v = Number(n);
  return Number.isFinite(v) ? Math.round(v * 100) / 100 : 0;
}

function listIngredients(tenantId) {
  const db = store.getDb();
  const tid = String(tenantId || 'default');
  return db.prepare('SELECT * FROM ingredients WHERE tenant_id = ? ORDER BY name ASC').all(tid).map((r) => ({
    ...r,
    stock_qty: round3(r.stock_qty),
    min_threshold: round3(r.min_threshold),
    unit_cost_ht: Number(r.unit_cost_ht || 0),
    auto_mode86: Boolean(r.auto_mode86),
    is_low: Number(r.stock_qty) <= Number(r.min_threshold),
    is_out: Number(r.stock_qty) <= 0
  }));
}

function upsertIngredient(tenantId, input = {}) {
  const db = store.getDb();
  const tid = String(tenantId || 'default');
  const name = String(input.name || '').trim().slice(0, 100);
  if (!name) throw new Error('Le nom de l\'ingrédient est obligatoire.');
  const id = String(input.id || '').trim() || ('ing_' + crypto.randomBytes(4).toString('hex'));
  const unit = ALLOWED_UNITS.includes(input.unit) ? input.unit : 'g';
  const stockQty = Math.max(0, round3(input.stock_qty ?? 0));
  const minThreshold = Math.max(0, round3(input.min_threshold ?? 0));
  const unitCostHt = Math.max(0, Number(input.unit_cost_ht ?? 0) || 0);
  const autoMode86 = input.auto_mode86 === false || input.auto_mode86 === 0 ? 0 : 1;
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO ingredients (id, tenant_id, name, unit, stock_qty, min_threshold, unit_cost_ht, auto_mode86, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      unit = excluded.unit,
      stock_qty = excluded.stock_qty,
      min_threshold = excluded.min_threshold,
      unit_cost_ht = excluded.unit_cost_ht,
      auto_mode86 = excluded.auto_mode86,
      updated_at = excluded.updated_at
    WHERE ingredients.tenant_id = excluded.tenant_id
  `).run(id, tid, name, unit, stockQty, minThreshold, unitCostHt, autoMode86, nowIso);

  return listIngredients(tid).find((x) => x.id === id) || null;
}

function deleteIngredient(tenantId, id) {
  const db = store.getDb();
  const tid = String(tenantId || 'default');
  db.prepare('DELETE FROM recipe_bom WHERE tenant_id = ? AND ingredient_id = ?').run(tid, String(id));
  const res = db.prepare('DELETE FROM ingredients WHERE tenant_id = ? AND id = ?').run(tid, String(id));
  return Number(res.changes || 0) > 0;
}

function adjustStock(tenantId, ingredientId, deltaQty, reason = 'manual_adjust', orderId = 0) {
  const db = store.getDb();
  const tid = String(tenantId || 'default');
  const row = db.prepare('SELECT * FROM ingredients WHERE tenant_id = ? AND id = ?').get(tid, String(ingredientId || ''));
  if (!row) {
    const err = new Error('Ingrédient introuvable.');
    err.statusCode = 404;
    throw err;
  }
  if (!Number.isFinite(Number(deltaQty))) {
    const err = new Error('Quantité de variation invalide.');
    err.statusCode = 400;
    throw err;
  }
  const delta = round3(deltaQty);
  const nextQty = Math.max(0, round3(Number(row.stock_qty || 0) + delta));
  const nowIso = new Date().toISOString();
  db.prepare('UPDATE ingredients SET stock_qty = ?, updated_at = ? WHERE tenant_id = ? AND id = ?')
    .run(nextQty, nowIso, tid, row.id);
  db.prepare('INSERT INTO stock_movements (tenant_id, ingredient_id, delta_qty, reason, order_id, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(tid, row.id, delta, String(reason || 'manual_adjust').slice(0, 60), Number(orderId || 0), nowIso);
  return listIngredients(tid).find((x) => x.id === row.id);
}

function setProductRecipeBom(tenantId, input = {}) {
  const db = store.getDb();
  const tid = String(tenantId || 'default');
  const productId = String(input.product_id || '').trim().slice(0, 60);
  const productName = String(input.product_name || productId).trim().slice(0, 120);
  const sellPriceHt = Math.max(0, round2(input.sell_price_ht ?? 0));
  const lines = Array.isArray(input.lines) ? input.lines : [];
  if (!productId) throw new Error('Identifiant produit obligatoire.');

  const nowIso = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM recipe_bom WHERE tenant_id = ? AND product_id = ?').run(tid, productId);
    const ins = db.prepare(`
      INSERT INTO recipe_bom (tenant_id, product_id, product_name, sell_price_ht, ingredient_id, qty_per_unit, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const l of lines) {
      const ingId = String(l.ingredient_id || '').trim();
      const qty = round3(l.qty_per_unit);
      if (!ingId || qty <= 0) continue;
      ins.run(tid, productId, productName, sellPriceHt, ingId, qty, nowIso);
    }
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (e) {}
    throw err;
  }
  return computeFoodCostSummary(tid).products.find((p) => p.product_id === productId) || null;
}

function consumeOrderStock(tenantId, orderId, items = []) {
  const db = store.getDb();
  const tid = String(tenantId || 'default');
  const oid = Number(orderId || 0) || 0;
  if (oid > 0) {
    const already = db.prepare('SELECT 1 FROM stock_movements WHERE tenant_id = ? AND order_id = ? AND reason = ? LIMIT 1').get(tid, oid, 'order_sale');
    if (already) {
      const allIngs = listIngredients(tid);
      return { deducted: [], already_consumed: true, low_stock_alerts: allIngs.filter((i) => i.is_low), auto_mode86_product_ids: [] };
    }
  }
  const bomRows = db.prepare('SELECT * FROM recipe_bom WHERE tenant_id = ?').all(tid);
  const bomByProduct = new Map();
  for (const r of bomRows) {
    if (!bomByProduct.has(r.product_id)) bomByProduct.set(r.product_id, []);
    bomByProduct.get(r.product_id).push(r);
  }

  const deducted = [];
  db.exec('BEGIN');
  try {
    for (const it of (Array.isArray(items) ? items : [])) {
      const pid = String(it.product_id || it.id || '').trim();
      const rawQty = Number(it.quantity ?? it.qty ?? 1);
      const qty = Number.isFinite(rawQty) ? Math.max(1, Math.min(500, Math.floor(rawQty))) : 1;
      const recipe = bomByProduct.get(pid);
      if (!recipe || !recipe.length) continue;
      for (const line of recipe) {
        const totalUse = round3(Number(line.qty_per_unit) * qty);
        if (totalUse <= 0) continue;
        const updated = adjustStock(tid, line.ingredient_id, -totalUse, 'order_sale', oid);
        if (updated) deducted.push({ ingredient_id: line.ingredient_id, name: updated.name, used: totalUse, remaining: updated.stock_qty });
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (e) {}
    throw err;
  }

  const allIngs = listIngredients(tid);
  const ingMap = new Map(allIngs.map((i) => [i.id, i]));
  const lowAlerts = allIngs.filter((i) => i.is_low);
  const autoMode86Products = new Set();
  for (const r of bomRows) {
    const ing = ingMap.get(r.ingredient_id);
    if (ing && ing.auto_mode86 && ing.is_out) {
      autoMode86Products.add(r.product_id);
    }
  }

  return {
    deducted,
    low_stock_alerts: lowAlerts,
    auto_mode86_product_ids: Array.from(autoMode86Products)
  };
}

function restoreOrderStock(tenantId, orderId, items = []) {
  const db = store.getDb();
  const tid = String(tenantId || 'default');
  const oid = Number(orderId || 0) || 0;
  if (oid > 0) {
    const already = db.prepare('SELECT 1 FROM stock_movements WHERE tenant_id = ? AND order_id = ? AND reason = ? LIMIT 1').get(tid, oid, 'order_cancel_restore');
    if (already) {
      return { restored: [], already_restored: true };
    }
  }
  const bomRows = db.prepare('SELECT * FROM recipe_bom WHERE tenant_id = ?').all(tid);
  const bomByProduct = new Map();
  for (const r of bomRows) {
    if (!bomByProduct.has(r.product_id)) bomByProduct.set(r.product_id, []);
    bomByProduct.get(r.product_id).push(r);
  }

  const restored = [];
  db.exec('BEGIN');
  try {
    for (const it of (Array.isArray(items) ? items : [])) {
      const pid = String(it.product_id || it.id || '').trim();
      const rawQty = Number(it.quantity ?? it.qty ?? 1);
      const qty = Number.isFinite(rawQty) ? Math.max(1, Math.min(500, Math.floor(rawQty))) : 1;
      const recipe = bomByProduct.get(pid);
      if (!recipe || !recipe.length) continue;
      for (const line of recipe) {
        const totalBack = round3(Number(line.qty_per_unit) * qty);
        if (totalBack <= 0) continue;
        const updated = adjustStock(tid, line.ingredient_id, totalBack, 'order_cancel_restore', oid);
        if (updated) restored.push({ ingredient_id: line.ingredient_id, name: updated.name, restored: totalBack, remaining: updated.stock_qty });
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (e) {}
    throw err;
  }
  return { restored };
}

function computeFoodCostSummary(tenantId) {
  const db = store.getDb();
  const tid = String(tenantId || 'default');
  const ingredients = listIngredients(tid);
  const ingById = new Map(ingredients.map((i) => [i.id, i]));
  const bomRows = db.prepare('SELECT * FROM recipe_bom WHERE tenant_id = ? ORDER BY product_name ASC').all(tid);

  const grouped = new Map();
  for (const r of bomRows) {
    if (!grouped.has(r.product_id)) {
      grouped.set(r.product_id, {
        product_id: r.product_id,
        product_name: r.product_name,
        sell_price_ht: round2(r.sell_price_ht),
        lines: []
      });
    }
    const ing = ingById.get(r.ingredient_id);
    const lineCost = ing ? round3(Number(r.qty_per_unit) * Number(ing.unit_cost_ht)) : 0;
    grouped.get(r.product_id).lines.push({
      ingredient_id: r.ingredient_id,
      ingredient_name: ing ? ing.name : r.ingredient_id,
      unit: ing ? ing.unit : 'g',
      qty_per_unit: round3(r.qty_per_unit),
      line_cost_ht: round2(lineCost),
      is_out: ing ? ing.is_out : false
    });
  }

  const products = Array.from(grouped.values()).map((p) => {
    const foodCostHt = round2(p.lines.reduce((acc, l) => acc + l.line_cost_ht, 0));
    const grossMarginHt = round2(p.sell_price_ht - foodCostHt);
    const foodCostPct = p.sell_price_ht > 0 ? round2((foodCostHt / p.sell_price_ht) * 100) : 0;
    const marginPct = p.sell_price_ht > 0 ? round2((grossMarginHt / p.sell_price_ht) * 100) : 0;
    return {
      ...p,
      food_cost_ht: foodCostHt,
      gross_margin_ht: grossMarginHt,
      food_cost_pct: foodCostPct,
      margin_pct: marginPct,
      has_out_ingredient: p.lines.some((l) => l.is_out)
    };
  });

  const avgFoodCostPct = products.length
    ? round2(products.reduce((a, p) => a + p.food_cost_pct, 0) / products.length)
    : 0;
  const recentMovements = db.prepare('SELECT * FROM stock_movements WHERE tenant_id = ? ORDER BY id DESC LIMIT 30').all(tid);

  return {
    ingredients,
    products,
    recent_movements: recentMovements,
    kpis: {
      total_ingredients: ingredients.length,
      low_stock_count: ingredients.filter((i) => i.is_low).length,
      out_of_stock_count: ingredients.filter((i) => i.is_out).length,
      mapped_products: products.length,
      avg_food_cost_pct: avgFoodCostPct
    }
  };
}

module.exports = {
  ALLOWED_UNITS,
  listIngredients,
  upsertIngredient,
  deleteIngredient,
  adjustStock,
  setProductRecipeBom,
  consumeOrderStock,
  restoreOrderStock,
  computeFoodCostSummary
};
