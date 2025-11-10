Kubernetes — Bank of Apex

This folder contains manifests to deploy the app, Prometheus, Grafana, and optional Loki/Promtail for logs.

Prereqs:
- A Kubernetes cluster with an Ingress controller (e.g., nginx) and a default StorageClass (only needed if you convert to persistent volumes)

Steps:

1) Create namespace
   kubectl apply -f k8s/namespace.yaml

2) Update the app image in `k8s/app/deployment.yaml` if you build/push your own
   Search for: `your-docker-registry/bank-of-apex:latest`

3) Deploy the app
   kubectl apply -f k8s/app -n bank-of-apex

4) Deploy Prometheus
   kubectl apply -f k8s/prometheus -n bank-of-apex

5) Deploy Grafana
   kubectl apply -f k8s/grafana -n bank-of-apex

6) (Optional) Deploy Loki + Promtail for logs in Grafana Explore
   kubectl apply -f k8s/loki -n bank-of-apex
   kubectl apply -f k8s/promtail -n bank-of-apex

Access:
- Ingress host defaults to `bank-of-apex.local`. Map it to your Ingress controller IP (e.g., via /etc/hosts).
- Grafana: `kubectl port-forward svc/grafana 3000:3000 -n bank-of-apex` then open http://localhost:3000 (admin/admin).
- Prometheus: `kubectl port-forward svc/prometheus 9090:9090 -n bank-of-apex` then open http://localhost:9090

Notes:
- Prometheus is configured with a static scrape target for the app at `bank-of-apex:8080/metrics`.
- For production, add persistence to Prometheus/Grafana/Loki and secure Ingress with TLS.

EKS (AWS Load Balancer Controller):

1) Ensure OIDC provider for the cluster
   eksctl utils associate-iam-oidc-provider --cluster <cluster> --approve

2) Create the IAM policy for the controller (one-time per account/region)
   curl -o iam_policy.json https://raw.githubusercontent.com/kubernetes-sigs/aws-load-balancer-controller/v2.8.1/docs/install/iam_policy.json
   aws iam create-policy --policy-name AWSLoadBalancerControllerIAMPolicy --policy-document file://iam_policy.json

3) Create IRSA service account for the controller
   eksctl create iamserviceaccount \
     --cluster <cluster> \
     --namespace kube-system \
     --name aws-load-balancer-controller \
     --attach-policy-arn arn:aws:iam::<account-id>:policy/AWSLoadBalancerControllerIAMPolicy \
     --override-existing-serviceaccounts \
     --approve

4) Install the controller via Helm
   helm repo add eks https://aws.github.io/eks-charts
   helm upgrade -i aws-load-balancer-controller eks/aws-load-balancer-controller \
     -n kube-system \
     --set clusterName=<cluster> \
     --set serviceAccount.create=false \
     --set serviceAccount.name=aws-load-balancer-controller

5) Apply ALB Ingresses (edit <your-domain> or use ALB DNS name)
   kubectl apply -f k8s/app/ingress-eks.yaml -n bank-of-apex
   kubectl apply -f k8s/grafana/ingress-eks.yaml -n bank-of-apex
   kubectl apply -f k8s/prometheus/ingress-eks.yaml -n bank-of-apex

6) (Optional) TLS via ACM: set `alb.ingress.kubernetes.io/certificate-arn` and listeners in the Ingress annotations.

If you use Route53 with external-dns, it can auto-manage `app.<your-domain>`, `grafana.<your-domain>`, and `prometheus.<your-domain>`. Otherwise, use the ALB DNS name from the created Ingress resources.
