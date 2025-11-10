const client = require('prom-client');

// Enable collection of default metrics
client.collectDefaultMetrics({ prefix: 'bank_of_apex_' });

// Custom metrics
const httpRequestDurationSeconds = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5]
});

const transactionsTotal = new client.Counter({
  name: 'transactions_total',
  help: 'Total number of transfers performed',
  labelNames: ['status']
});

function metricsMiddleware(req, res, next) {
  const end = httpRequestDurationSeconds.startTimer({ method: req.method });
  res.on('finish', () => {
    const route = req.route && req.route.path ? req.route.path : req.path;
    end({ route, status_code: res.statusCode });
  });
  next();
}

async function metricsHandler(req, res) {
  res.set('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
}

module.exports = {
  metricsMiddleware,
  metricsHandler,
  transactionsTotal
};

