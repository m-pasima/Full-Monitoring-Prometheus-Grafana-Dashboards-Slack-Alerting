# 🏦 Bank of Apex — Full Monitoring, Dashboards & Slack Alerting

This repository contains a **demo banking web application** designed to demonstrate **modern observability practices** using **Prometheus**, **Grafana**, and optionally **Grafana Loki** for centralized logging.

The application is a **Node.js/Express** service with:

* a colorful banking-style UI,
* built-in Prometheus metrics,
* structured JSON logs,
* Kubernetes manifests to run the whole thing in a cluster,
* and an example alerting flow to **Slack**.

---

## 🧱 Repository Structure

| Directory     | Description                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------- |
| `app/`        | Node.js source code, UI files, metrics, and Dockerfile                                       |
| `k8s/`        | Kubernetes YAML manifests for the app, Prometheus, Grafana, optional Loki/Promtail, etc.     |
| `monitoring/` | Extra objects for Prometheus Operator: `ServiceMonitor`, alert rules, Alertmanager overrides |

For deeper dives:

* `app/README.md` → app structure, routes, metrics
* `k8s/README.md` → cluster objects, networking, optional components

---

## 🧩 Code & Metrics Overview

### App server (`app/src/server.js`)

* Listens on **port 8080** (can override with `PORT`).
* Health endpoints:

  * `/healthz`
  * `/readyz`
* Business/API routes:

  * `/api/balance`
  * `/api/transfer`
  * `/api/transactions`
* Prometheus endpoint:

  * `/metrics` (exposed via `prom-client`)

### Metrics (`app/src/metrics.js`)

The app enables **default Node.js/Prometheus client metrics** and adds **HTTP request metrics**.

You should expect to see:

**1. App-specific HTTP metrics**

* `http_request_duration_seconds` (Histogram)

  * Labels: `method`, `route`, `status_code`
  * This is what we used in the Grafana queries:

    * request rate
    * latency (p95)
    * error rate (5xx)

**2. App-specific business metric**

* `transactions_total`

  * Labels: `status` (`success`, `denied`, `invalid`)
  * Good for: “how many transfers failed?”

**3. Default `prom-client` / Node.js process metrics**
These vary slightly by version, but commonly include:

* `process_cpu_user_seconds_total`
* `process_cpu_system_seconds_total`
* `process_resident_memory_bytes`
* `process_virtual_memory_bytes`
* `nodejs_eventloop_lag_seconds`
* `nodejs_active_handles_total`
* `nodejs_active_requests_total`
* `nodejs_heap_size_total_bytes`
* `nodejs_heap_size_used_bytes`
* `nodejs_external_memory_bytes`

These are useful to add to Grafana as **infrastructure-ish** panels for the app pod.

### Logging (`app/src/logger.js`)

* Uses **Winston**
* JSON logs (good for Loki/Promtail)
* Default level: `info`

### Dockerfile (`app/Dockerfile`)

* Multi-stage (Node 20-alpine)
* Exposes `8080`
* Lightweight runtime image

---

## 🚀 Build and Push to Docker Hub

1. Create a Docker Hub repo called `bank-of-apex`.

   Example:
   `docker.io/<DOCKER_USER>/bank-of-apex`

2. Build:

   ```bash
   docker build -t <DOCKER_USER>/bank-of-apex:latest app
   ```

   or retag:

   ```bash
   docker tag bank-of-apex:local <DOCKER_USER>/bank-of-apex:latest
   ```

3. Push:

   ```bash
   docker login
   docker push <DOCKER_USER>/bank-of-apex:latest
   ```

4. Update the app Deployment (`k8s/app/deployment.yaml`) to use your image:

   ```yaml
   image: <DOCKER_USER>/bank-of-apex:latest
   imagePullPolicy: IfNotPresent
   ```

5. Deploy:

   ```bash
   kubectl apply -f k8s/namespace.yaml
   kubectl apply -f k8s/app -n bank-of-apex
   ```

6. Access locally:

   ```bash
   kubectl -n bank-of-apex port-forward svc/bank-of-apex 8080:8080
   ```

   Open → [http://localhost:8080](http://localhost:8080)

---

## ☸️ Kubernetes Setup with Monitoring & Alerts

We’ll run the app in Kubernetes and add monitoring using **kube-prometheus-stack** (Prometheus Operator + Grafana + Alertmanager).

> Assumes: Docker Desktop / Minikube / kind / k3d is already running.

### ✅ Prerequisites

```bash
docker version
kubectl version --client
helm version
kubectl get nodes
kubectl config current-context
```

At least one node should be `Ready`.

---

## 1️⃣ Build for Local Cluster

```bash
docker build -t bank-of-apex:local app
```

If your cluster can’t see local images:

* Minikube: `minikube image load bank-of-apex:local`
* kind: `kind load docker-image bank-of-apex:local`
* k3d: `k3d image import bank-of-apex:local -c <cluster>`

---

## 2️⃣ Deploy the App

```bash
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/app -n bank-of-apex
```

Check:

```bash
kubectl get pods -n bank-of-apex -w
kubectl logs deploy/bank-of-apex -n bank-of-apex
```

Port-forward:

```bash
kubectl port-forward -n bank-of-apex svc/bank-of-apex 8080:8080
```

---

## 3️⃣ Install Prometheus + Grafana (kube-prometheus-stack)

```bash
kubectl create ns monitoring

helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update

helm install kps prometheus-community/kube-prometheus-stack -n monitoring
```

Watch:

```bash
kubectl get pods -n monitoring -w
```

### Port-forwards

| Tool         | Command                                                                                   | URL                                            |
| ------------ | ----------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Grafana      | `kubectl port-forward svc/kps-grafana -n monitoring 3000:80`                              | [http://localhost:3000](http://localhost:3000) |
| Prometheus   | `kubectl port-forward svc/kps-kube-prometheus-stack-prometheus -n monitoring 9090:9090`   | [http://localhost:9090](http://localhost:9090) |
| Alertmanager | `kubectl port-forward svc/kps-kube-prometheus-stack-alertmanager -n monitoring 9093:9093` | [http://localhost:9093](http://localhost:9093) |

### Get Grafana password

**Windows (PowerShell):**

```powershell
$pass = kubectl get secret kps-grafana -n monitoring -o jsonpath="{.data.admin-password}"
[System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($pass))
```

**Linux/macOS:**

```bash
kubectl get secret kps-grafana -n monitoring -o jsonpath="{.data.admin-password}" | base64 -d ; echo
```

Login with:

* user: `admin`
* password: value from secret

---

## 4️⃣ Tell Prometheus to Scrape the App

Create `monitoring/servicemonitor.yaml`:

```yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: bank-of-apex
  namespace: monitoring
  labels:
    release: kps
spec:
  selector:
    matchLabels:
      app: bank-of-apex
  namespaceSelector:
    matchNames:
      - bank-of-apex
  endpoints:
    - port: http
      path: /metrics
      interval: 15s
```

Apply:

```bash
kubectl apply -f monitoring/servicemonitor.yaml
```

Check in Prometheus → Status → Targets → `bank-of-apex` should be **UP**.

---

## 5️⃣ Create a Grafana Dashboard (with more metrics)

1. Open Grafana: [http://localhost:3000](http://localhost:3000)
2. “+” → “Dashboard”
3. “+ Add visualization”
4. Data source: **Prometheus**
5. Add panels like below.

### Panel 1 — HTTP request rate by route/status

```promql
sum by (route, status_code) (rate(http_request_duration_seconds_count[5m]))
```

Legend:

```text
{{route}} - {{status_code}}
```

### Panel 2 — p95 latency per route

```promql
histogram_quantile(0.95, sum by (le, route) (rate(http_request_duration_seconds_bucket[5m])))
```

Legend: `{{route}}`
Unit: seconds (s)

### Panel 3 — Error rate (5xx)

```promql
sum by (route) (rate(http_request_duration_seconds_count{status_code=~"5.."}[5m]))
```

Legend: `{{route}}`

### Panel 4 — Total requests (stat)

```promql
sum(http_request_duration_seconds_count)
```

Change panel type → **Stat**

### Panel 5 — Transactions by status

```promql
sum by (status) (rate(transactions_total[5m]))
```

Good for seeing business-level outcomes.

### Panel 6 — App memory (from Node.js metrics)

```promql
process_resident_memory_bytes
```

Unit: bytes → human-readable

### Panel 7 — Event loop lag (if exposed)

```promql
nodejs_eventloop_lag_seconds
```

Save as **“Bank of Apex”**.

---

## 6️⃣ Prometheus Alerts + Slack Notifications

Now the bit you said isn’t working (Slack).

Alerting path is:

**PrometheusRule → Prometheus → Alertmanager → Slack webhook → Slack channel**

If any one of those is misaligned, Slack stays silent. We’ll configure it, then I’ll show you how to *prove* it’s Alertmanager and not Slack.

---

### 6.1 Create a Slack Incoming Webhook

1. Slack → Apps → **Incoming Webhooks**
2. **Add to Workspace**
3. Pick channel: `#k8s-alerts`
4. Copy the webhook URL

You’ll get something like:

```text
https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXX
```

---

### 6.2 Override Alertmanager via Helm values

Create: `monitoring/values-slack.yaml`

```yaml
alertmanager:
  alertmanagerSpec:
    useExistingSecret: false
  config:
    global:
      resolve_timeout: 5m
    route:
      receiver: slack-notifications
      group_by: ['alertname']
      group_wait: 30s
      group_interval: 5m
      repeat_interval: 3h
    receivers:
      - name: slack-notifications
        slack_configs:
          - send_resolved: true
            api_url: "<YOUR_SLACK_WEBHOOK_URL>"
            channel: "#k8s-alerts"
            title: "{{ .CommonAnnotations.summary }}"
            text: >-
              {{ range .Alerts }}
              *{{ .Labels.alertname }}* ({{ .Labels.severity }}) route={{ .Labels.route }} code={{ .Labels.status_code }}
              {{ .Annotations.description }}
              {{ end }}
```

Apply:

```bash
helm upgrade kps prometheus-community/kube-prometheus-stack -n monitoring -f monitoring/values-slack.yaml
```

⚠️ If you don’t run the `helm upgrade`, Alertmanager won’t reload your Slack config.

---

### 6.3 Add alert rules for the app

Create: `monitoring/rules-app.yaml`

```yaml
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: bank-of-apex-rules
  namespace: monitoring
  labels:
    release: kps
spec:
  groups:
    - name: app
      rules:
        - alert: HighErrorRate
          expr: sum(rate(http_request_duration_seconds_count{status_code=~"5.."}[5m])) > 0
          for: 5m
          labels:
            severity: warning
          annotations:
            summary: High 5xx error rate
            description: 5xx errors observed in the last 5 minutes
        - alert: P95HighLatency
          expr: histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket[5m]))) > 0.5
          for: 10m
          labels:
            severity: warning
          annotations:
            summary: p95 latency > 500ms
            description: App latency p95 above 500ms over the last 10 minutes

    - name: cluster-generic
      rules:
        - alert: PodCrashLooping
          expr: rate(kube_pod_container_status_restarts_total[5m]) * 60 > 1
          for: 10m
          labels:
            severity: warning
          annotations:
            summary: Pod restarting frequently
            description: Pod {{ $labels.pod }} restart rate too high
```

Apply:

```bash
kubectl apply -f monitoring/rules-app.yaml
```

---

### 6.4 Force a test alert (to prove Slack works)

Add this rule temporarily (either in the same file at the bottom or in a separate `monitoring/rules-test.yaml`):

```yaml
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: bank-of-apex-test-rules
  namespace: monitoring
  labels:
    release: kps
spec:
  groups:
    - name: test
      rules:
        - alert: TestAlert
          expr: vector(1)
          for: 30s
          labels:
            severity: info
          annotations:
            summary: Test alert
            description: This is a test alert to verify Slack delivery
```

Apply:

```bash
kubectl apply -f monitoring/rules-test.yaml
```

Within ~30–60 seconds:

1. Go to Alertmanager UI → [http://localhost:9093](http://localhost:9093)
   You should see **TestAlert** as **firing**.
2. If it shows in Alertmanager but **not** in Slack → Slack/webhook problem.
3. If it does **not** show in Alertmanager → alert rule not picked up (wrong namespace/labels).

After confirming, delete it:

```bash
kubectl delete -f monitoring/rules-test.yaml
```

---

## 7️⃣ Why you might not be receiving Slack alerts (troubleshooting)

Since you said you’re not receiving alerts, run through this in order:

1. **Is the rule firing?**

   * Port-forward Alertmanager:

     ```bash
     kubectl port-forward svc/kps-kube-prometheus-stack-alertmanager -n monitoring 9093:9093
     ```

     Open [http://localhost:9093](http://localhost:9093)
     If you **don’t** see the alert → Prometheus didn’t send it → check `PrometheusRule` (namespace = `monitoring`, label `release: kps`).

2. **Did Alertmanager load your config?**
   Sometimes the Helm override isn’t picked up.

   ```bash
   kubectl get secret -n monitoring kps-kube-prometheus-stack-alertmanager -o yaml
   ```

   Check that your Slack webhook is in there.

3. **Is your Slack webhook correct?**

   * Must start with `https://hooks.slack.com/...`
   * The `channel:` you put in YAML must exist and the webhook must be allowed to post there.
   * If your webhook is *already tied* to a specific channel, you can even remove `channel:` from YAML.

4. **Is your cluster allowed to reach Slack?**
   If you’re in a restricted environment with no outbound internet, Alertmanager can’t call Slack.

5. **Indentation**
   Alertmanager config is super picky. Make sure `slack_configs:` is under the receiver and not at root.

6. **Restart Alertmanager** (rarely needed with Operator, but):

   ```bash
   kubectl rollout restart statefulset kps-kube-prometheus-stack-alertmanager -n monitoring
   ```

---

## 8️⃣ Validate Everything

| Component    | Command                                                                                   | Expect                           |
| ------------ | ----------------------------------------------------------------------------------------- | -------------------------------- |
| App          | `kubectl get pods -n bank-of-apex`                                                        | Running                          |
| Metrics      | `kubectl port-forward -n bank-of-apex svc/bank-of-apex 8080:8080` → open `/metrics`       | Prometheus text                  |
| Prometheus   | `kubectl port-forward svc/kps-kube-prometheus-stack-prometheus -n monitoring 9090:9090`   | Target `bank-of-apex` = UP       |
| Grafana      | `kubectl port-forward svc/kps-grafana -n monitoring 3000:80`                              | Dashboards load                  |
| Alertmanager | `kubectl port-forward svc/kps-kube-prometheus-stack-alertmanager -n monitoring 9093:9093` | Test alert firing                |
| Slack        | —                                                                                         | Message appears in `#k8s-alerts` |

---

## 9️⃣ Generate Traffic

**Windows:**

```powershell
1..200 | ForEach-Object { Invoke-WebRequest http://localhost:8080/ -UseBasicParsing | Out-Null }
```

**Linux/macOS:**

```bash
for i in {1..200}; do curl -s http://localhost:8080/ > /dev/null; done
```

This helps your latency/error rules actually see data.

---

## 🔚 Common Pitfalls

* Alerts defined in `default` namespace → Prometheus Operator won’t see them. Keep them in `monitoring` and label `release: kps`.
* You updated `values-slack.yaml` but didn’t run `helm upgrade` → Alertmanager still has old config.
* Query conditions too strict (`> 0` but you have no 5xx) → use the **TestAlert** rule to prove the pipeline.
* Slack webhook tied to a different channel than the one in YAML.

---

## 🧾 Project Info

**Project:** Bank of Apex — Cloud-Native Monitoring & Alerting Stack
**Stack:** Node.js • Prometheus • Grafana • Alertmanager • Kubernetes
**Maintained by:** @pasima
**License:** MIT (for educational and demonstration purposes)

> Built with ❤️ by **@pasima** — empowering engineers to learn DevOps, CI/CD, and cloud-native monitoring.
>
> 📘 Connect & Learn More:
> 💻 [GitHub](https://github.com/m-pasima) | 🌐 [Website](https://apexdigitalsolution.co.uk/) 
> 🛠️ “Observe everything. Automate wisely.”

---

