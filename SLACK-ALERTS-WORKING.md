# ✅ Slack Alerts Working!

Your Slack alerts are now successfully configured and working.

## What's Working
- ✅ PrometheusRule created with TestAlert
- ✅ Alertmanager configured with Slack webhook
- ✅ Slack webhook validated and working
- ✅ Alerts firing and reaching Slack channel

## Alert Timeline
1. Apply PrometheusRule → Prometheus loads it (15-30 seconds)
2. Alert condition met → Alert goes to "Pending" state
3. After `for` duration → Alert goes to "Firing" state
4. Prometheus sends to Alertmanager → Within seconds
5. Alertmanager sends to Slack → Within 30s (group_wait)

**Total: ~2 minutes from applying rule to Slack message**

## Monitoring URLs
- Prometheus Alerts: http://localhost:9090/alerts
- Alertmanager: http://localhost:9093
- Grafana: http://localhost:3000

## Next Steps
1. Remove TestAlert from `k8s/monitoring/rules-app.yaml` (it fires constantly)
2. Generate traffic to trigger real alerts:
   - HighErrorRate: Needs 5xx errors (app doesn't naturally produce them)
   - P95HighLatency: Generate heavy traffic for 10+ minutes

## Test Webhook Anytime
```bash
# IMPORTANT: Never commit real webhook URLs to git.
# Replace with your actual webhook only when running locally.
curl -X POST -H "Content-type: application/json" --data '{"text":"Test from command line"}' \
  https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXX
```
