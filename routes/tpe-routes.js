'use strict';

const tpeGateway = require('../services/tpe-gateway');

function registerTpeRoutes(app, deps) {
  const { requireTenantOperator, StripeLib } = deps;

  const opsOnly = requireTenantOperator({ roles: ['manager', 'pos'] });

  app.get('/api/tpe/config', opsOnly, (req, res) => {
    const tid = req.tenant?.tenant_id || 'default';
    res.json({ success: true, config: tpeGateway.getPublicTpeConfig(tid) });
  });

  app.post('/api/tpe/config', opsOnly, (req, res) => {
    try {
      const tid = req.tenant?.tenant_id || 'default';
      const saved = tpeGateway.saveTenantTpeConfig(tid, req.body || {});
      res.json({ success: true, config: saved });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.post('/api/tpe/connection-token', opsOnly, async (req, res) => {
    try {
      const tid = req.tenant?.tenant_id || 'default';
      const data = await tpeGateway.createStripeConnectionToken(tid, StripeLib);
      res.json(data);
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.post('/api/tpe/payments', opsOnly, async (req, res) => {
    try {
      const tid = req.tenant?.tenant_id || 'default';
      const payment = await tpeGateway.startTpePayment(tid, req.body || {}, StripeLib);
      res.status(201).json({ success: true, payment });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.get('/api/tpe/payments/:paymentId', opsOnly, async (req, res) => {
    try {
      const tid = req.tenant?.tenant_id || 'default';
      const payment = await tpeGateway.getTpePaymentStatus(tid, req.params.paymentId, StripeLib);
      res.json({ success: true, payment });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.post('/api/tpe/payments/:paymentId/cancel', opsOnly, async (req, res) => {
    try {
      const tid = req.tenant?.tenant_id || 'default';
      const payment = await tpeGateway.cancelTpePayment(tid, req.params.paymentId, StripeLib);
      res.json({ success: true, payment });
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
    }
  });
}

module.exports = { registerTpeRoutes };
