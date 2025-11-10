Bank of Apex — App

Node.js/Express app with a sleek bank-style UI, Prometheus metrics, and structured JSON logging.

Run locally:

1) Install deps: `npm install` in `app/`
2) Start: `npm start` then open http://localhost:8080
3) Metrics: http://localhost:8080/metrics
4) Health: http://localhost:8080/healthz

Docker:

- Build: `docker build -t bank-of-apex:local .`
- Run: `docker run -p 8080:8080 bank-of-apex:local`

Kubernetes manifests are under `../k8s/`.

