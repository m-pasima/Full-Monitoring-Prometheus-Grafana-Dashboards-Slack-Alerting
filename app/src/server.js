const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const path = require('path');
const morgan = require('morgan');
const logger = require('./logger');
const { metricsMiddleware, metricsHandler, transactionsTotal } = require('./metrics');

const app = express();
const port = process.env.PORT || 8080;

// Basic in-memory data
const state = {
  accounts: [
    { id: 'CHK-001', name: 'Everyday Checking', balance: 3150.42, color: '#4f46e5' },
    { id: 'SVG-002', name: 'High-Yield Savings', balance: 12450.77, color: '#10b981' },
    { id: 'CRD-003', name: 'Apex Credit', balance: -350.12, color: '#f59e0b' }
  ],
  transactions: []
};

// Security and perf
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());
app.use(express.json());

// Logging
app.use(morgan('combined', {
  stream: {
    write: (message) => logger.info(message.trim())
  }
}));

// Metrics
app.use(metricsMiddleware);

// Health endpoints
app.get('/healthz', (_req, res) => res.status(200).send('ok'));
app.get('/readyz', (_req, res) => res.status(200).send('ready'));
app.get('/metrics', metricsHandler);

// API
app.get('/api/balance', (_req, res) => {
  const total = state.accounts.reduce((sum, a) => sum + a.balance, 0);
  res.json({
    accounts: state.accounts,
    total
  });
});

app.post('/api/transfer', (req, res) => {
  const { from, to, amount } = req.body || {};
  if (!from || !to || !amount || isNaN(amount)) {
    transactionsTotal.inc({ status: 'invalid' });
    return res.status(400).json({ error: 'Invalid payload' });
  }
  const src = state.accounts.find(a => a.id === from);
  const dst = state.accounts.find(a => a.id === to);
  if (!src || !dst) {
    transactionsTotal.inc({ status: 'invalid' });
    return res.status(404).json({ error: 'Account not found' });
  }
  const amt = Number(amount);
  if (src.balance - amt < -5000) {
    transactionsTotal.inc({ status: 'denied' });
    logger.warn('Transfer denied due to overdraft policy', { from, to, amount: amt });
    return res.status(422).json({ error: 'Overdraft limit exceeded' });
  }
  src.balance -= amt;
  dst.balance += amt;
  const tx = { id: `TX-${Date.now()}`, from, to, amount: amt, ts: new Date().toISOString() };
  state.transactions.unshift(tx);
  if (state.transactions.length > 1000) state.transactions.pop();
  transactionsTotal.inc({ status: 'success' });
  logger.info('Transfer completed', tx);
  res.json({ ok: true, tx });
});

app.get('/api/transactions', (_req, res) => {
  res.json({ items: state.transactions.slice(0, 50) });
});

// Static UI
app.use('/', express.static(path.join(__dirname, '..', 'public')));

app.listen(port, () => {
  logger.info('Bank of Apex listening', { port });
});

