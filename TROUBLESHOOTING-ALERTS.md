# Troubleshooting Slack Alerts

## Current Status
✅ PrometheusRule created: `bank-of-apex-rules`
✅ Alertmanager config has Slack webhook
✅ Slack webhook is valid (tested with curl)
✅ Helm values applied with Slack config

## Steps to Verify Alerts

### 1. Check if TestAlert is firing in Prometheus
```bash
kubectl port-forward svc/kps-kube-prometheus-stack-prometheus -n monitoring 9090:9090
```
Open http://localhost:9090/alerts and look for "TestAlert"

### 2. Check Alertmanager for received alerts
```bash
kubectl port-forward svc/kps-kube-prometheus-stack-alertmanager -n monitoring 9093:9093
```
Open http://localhost:9093/#/alerts

### 3. Check Alertmanager logs for Slack delivery
```bash
kubectl logs -n monitoring alertmanager-kps-kube-prometheus-stack-alertmanager-0 --tail=100 | findstr /i "slack"
```

### 4. Force alert to fire immediately
The TestAlert has `for: 1m` which means it waits 1 minute before firing. To test immediately, temporarily change it to `for: 0s`:

Edit `k8s/monitoring/rules-app.yaml`:
```yaml
- alert: TestAlert
  expr: vector(1)
  for: 0s  # Changed from 1m
  labels:
    severity: info
  annotations:
    summary: Test alert
    description: This is a test alert for Slack
```

Then apply:
```bash
kubectl apply -f k8s/monitoring/rules-app.yaml
```

Wait 15-30 seconds and check Slack.

### 5. Common Issues

**Issue: Alerts not showing in Prometheus UI**
- Check if PrometheusRule has correct label: `release: kps`
- Verify: `kubectl get prometheusrule bank-of-apex-rules -n monitoring -o yaml | findstr "release"`

**Issue: Alerts in Prometheus but not in Alertmanager**
- Check Prometheus logs: `kubectl logs -n monitoring prometheus-kps-kube-prometheus-stack-prometheus-0 --tail=50`

**Issue: Alerts in Alertmanager but no Slack message**
- Verify Slack webhook URL is correct
- Check Alertmanager logs for errors: `kubectl logs -n monitoring alertmanager-kps-kube-prometheus-stack-alertmanager-0 --tail=100`
- Test webhook manually: `curl -X POST -H "Content-type: application/json" --data "{\"text\":\"Test\"}" YOUR_WEBHOOK_URL`

**Issue: Slack webhook returns "invalid_token" or "channel_not_found"**
- Regenerate Slack webhook in Slack App settings
- Update `k8s/monitoring/values-slack.yaml` with new webhook
- Run: `helm upgrade kps prometheus-community/kube-prometheus-stack -n monitoring -f k8s/monitoring/values-slack.yaml`

### 6. Generate Real Alerts

To test HighErrorRate alert, you need 5xx errors. The app doesn't naturally produce them, so you'd need to:
- Modify app code to return 500 errors
- Or wait for actual errors

To test P95HighLatency alert:
- Generate heavy traffic: `1..1000 | ForEach-Object { Invoke-WebRequest http://localhost:8080/ -UseBasicParsing | Out-Null }`
- This alert fires if p95 latency > 500ms for 10 minutes

### 7. Quick Test Command
```bash
# Check everything in one go
echo "=== PrometheusRule ===" && kubectl get prometheusrule bank-of-apex-rules -n monitoring
echo "=== Prometheus Alerts (open http://localhost:9090/alerts) ===" && kubectl port-forward svc/kps-kube-prometheus-stack-prometheus -n monitoring 9090:9090 &
echo "=== Alertmanager (open http://localhost:9093) ===" && kubectl port-forward svc/kps-kube-prometheus-stack-alertmanager -n monitoring 9093:9093 &
```

## Expected Timeline
1. Apply PrometheusRule → Prometheus loads it within 15-30 seconds
2. Alert condition met → Alert goes to "Pending" state
3. After `for` duration (1m for TestAlert) → Alert goes to "Firing" state
4. Prometheus sends to Alertmanager → Within seconds
5. Alertmanager groups and sends to Slack → Within `group_wait` (30s)

**Total time: ~2 minutes from applying the rule**
