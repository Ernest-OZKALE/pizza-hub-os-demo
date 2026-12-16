'use strict';

const inv = require('../services/inventory-foodcost');

function registerInventoryRoutes(app, deps) {
  const { requireTenantOperator } = deps;
  const invGuard = requireTenantOperator({ roles: ['manager', 'pos'] });

  app.get('/api/inventory/overview', invGuard, (req, res) => {
    const tid = req.tenant?.tenant_id || 'default';
    res.json({ success: true, ...inv.computeFoodCostSummary(tid) });
  });

  app.post('/api/inventory/ingredients', invGuard, (req, res) => {
    try {
      const tid = req.tenant?.tenant_id || 'default';
      const item = inv.upsertIngredient(tid, req.body || {});
      res.status(201).json({ success: true, ingredient: item });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.post('/api/inventory/ingredients/:id/adjust', invGuard, (req, res) => {
    try {
      const tid = req.tenant?.tenant_id || 'default';
      const delta = Number(req.body?.delta_qty ?? 0);
      const reason = String(req.body?.reason || 'manual_adjust');
      const updated = inv.adjustStock(tid, req.params.id, delta, reason, req.body?.order_id || 0);
      res.json({ success: true, ingredient: updated });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.delete('/api/inventory/ingredients/:id', invGuard, (req, res) => {
    const tid = req.tenant?.tenant_id || 'default';
    const ok = inv.deleteIngredient(tid, req.params.id);
    if (!ok) return res.status(404).json({ error: 'Ingrédient introuvable.' });
    res.json({ success: true });
  });

  app.post('/api/inventory/recipes', invGuard, (req, res) => {
    try {
      const tid = req.tenant?.tenant_id || 'default';
      const product = inv.setProductRecipeBom(tid, req.body || {});
      res.json({ success: true, product });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.post('/api/inventory/consume', invGuard, (req, res) => {
    try {
      const tid = req.tenant?.tenant_id || 'default';
      const result = inv.consumeOrderStock(tid, req.body?.order_id || 0, req.body?.items || []);
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.post('/api/inventory/restore', invGuard, (req, res) => {
    try {
      const tid = req.tenant?.tenant_id || 'default';
      const result = inv.restoreOrderStock(tid, req.body?.order_id || 0, req.body?.items || []);
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });
}

module.exports = { registerInventoryRoutes };
