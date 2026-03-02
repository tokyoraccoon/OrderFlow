# Kubernetes in OrderFlow

## Overview

OrderFlow runs on Kubernetes in production. Each microservice is deployed as a Deployment with an associated Service. Stateful infrastructure (Kafka, PostgreSQL, MongoDB, Redis) uses StatefulSets or is managed externally. This document covers every K8s concept used in the project and provides a comprehensive kubectl cheatsheet.

---

## Core Concepts

### Pods

A Pod is the smallest deployable unit in Kubernetes. It wraps one or more containers that share networking and storage. In OrderFlow, each Pod runs a single application container (e.g., the Order Service JAR) plus optional sidecar containers (e.g., Datadog agent).

### Deployments

A Deployment manages a set of identical Pods (a ReplicaSet) and handles rolling updates. When you update the container image, the Deployment gradually replaces old Pods with new ones, ensuring zero downtime.

### Services

A Service provides stable networking for a set of Pods. Pods are ephemeral and get new IPs when they restart; a Service gives them a permanent DNS name and load-balances traffic across healthy Pods.

### StatefulSets

A StatefulSet is like a Deployment but for stateful workloads. Each Pod gets a stable hostname (`kafka-0`, `kafka-1`) and its own persistent volume. Pods are created and deleted in order, which is critical for systems like Kafka and ZooKeeper.

### ConfigMaps and Secrets

ConfigMaps hold non-sensitive configuration (application.yml overrides, feature flags). Secrets hold sensitive data (database passwords, API keys) and are base64-encoded at rest (use sealed-secrets or external-secrets for real encryption).

---

## OrderFlow Service-to-Resource Mapping

| Service               | K8s Resource Type | Replicas | Notes                              |
|-----------------------|-------------------|----------|------------------------------------|
| Order Service         | Deployment        | 3        | Stateless REST API                 |
| Inventory Service     | Deployment        | 3        | Kafka consumer + REST API          |
| Notification Service  | Deployment        | 2        | Kafka consumer, lower traffic      |
| API Gateway           | Deployment        | 2        | Spring Cloud Gateway               |
| PostgreSQL            | StatefulSet       | 3        | Primary + 2 read replicas          |
| MongoDB               | StatefulSet       | 3        | Replica set (PSA)                  |
| Redis                 | StatefulSet       | 3        | 1 primary + 2 replicas (Sentinel)  |
| Kafka                 | StatefulSet       | 3        | 3 brokers with persistent volumes  |
| Datadog Agent         | DaemonSet         | 1/node   | Runs on every node                 |

---

## Resource Definitions

### Order Service Deployment

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: order-service
  namespace: orderflow
  labels:
    app: order-service
    version: v1
spec:
  replicas: 3
  selector:
    matchLabels:
      app: order-service
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1        # At most 1 extra Pod during update
      maxUnavailable: 0   # Never have fewer than 3 Pods running
  template:
    metadata:
      labels:
        app: order-service
        version: v1
      annotations:
        ad.datadoghq.com/order-service.logs: '[{"source":"java","service":"order-service"}]'
    spec:
      serviceAccountName: order-service-sa
      containers:
        - name: order-service
          image: orderflow/order-service:1.2.0
          ports:
            - containerPort: 8080
              name: http
            - containerPort: 8081
              name: management
          env:
            - name: SPRING_PROFILES_ACTIVE
              value: "kubernetes"
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: postgres-credentials
                  key: password
            - name: KAFKA_BOOTSTRAP_SERVERS
              valueFrom:
                configMapKeyRef:
                  name: orderflow-config
                  key: kafka.bootstrap-servers
          resources:
            requests:
              cpu: 250m
              memory: 512Mi
            limits:
              cpu: 1000m
              memory: 1Gi
          livenessProbe:
            httpGet:
              path: /actuator/health/liveness
              port: management
            initialDelaySeconds: 30
            periodSeconds: 10
            failureThreshold: 3
          readinessProbe:
            httpGet:
              path: /actuator/health/readiness
              port: management
            initialDelaySeconds: 15
            periodSeconds: 5
            failureThreshold: 3
          startupProbe:
            httpGet:
              path: /actuator/health/liveness
              port: management
            initialDelaySeconds: 10
            periodSeconds: 5
            failureThreshold: 30  # 10 + 30*5 = 160s max startup
      affinity:
        podAntiAffinity:
          preferredDuringSchedulingIgnoredDuringExecution:
            - weight: 100
              podAffinityTerm:
                labelSelector:
                  matchExpressions:
                    - key: app
                      operator: In
                      values:
                        - order-service
                topologyKey: kubernetes.io/hostname
```

### Order Service - Service

```yaml
apiVersion: v1
kind: Service
metadata:
  name: order-service
  namespace: orderflow
spec:
  type: ClusterIP
  selector:
    app: order-service
  ports:
    - name: http
      port: 80
      targetPort: 8080
    - name: management
      port: 8081
      targetPort: 8081
```

### ConfigMap

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: orderflow-config
  namespace: orderflow
data:
  kafka.bootstrap-servers: "kafka-0.kafka-headless.orderflow.svc.cluster.local:9092,kafka-1.kafka-headless.orderflow.svc.cluster.local:9092,kafka-2.kafka-headless.orderflow.svc.cluster.local:9092"
  redis.host: "redis-master.orderflow.svc.cluster.local"
  redis.port: "6379"
  spring.profiles.active: "kubernetes"
  order-service.base-url: "http://order-service.orderflow.svc.cluster.local"
  inventory-service.base-url: "http://inventory-service.orderflow.svc.cluster.local"
```

### Secret

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: postgres-credentials
  namespace: orderflow
type: Opaque
data:
  username: b3JkZXJmbG93        # base64 of "orderflow"
  password: czNjdXIzUEBzcw==    # base64 of "s3cur3P@ss"
  jdbc-url: amRiYzpwb3N0Z3Jlc3FsOi8vcG9zdGdyZXMtcHJpbWFyeS5vcmRlcmZsb3cuc3ZjLmNsdXN0ZXIubG9jYWw6NTQzMi9vcmRlcmZsb3c=
```

---

## Networking

### Service Types

| Type       | Scope          | Use Case in OrderFlow                          |
|------------|----------------|-------------------------------------------------|
| ClusterIP  | Internal only  | Service-to-service communication (default)      |
| NodePort   | External       | Development/testing access                      |
| LoadBalancer| External      | Cloud provider load balancer (not used directly)|
| Headless   | Internal       | StatefulSet DNS (kafka-0, postgres-0)           |

### Ingress

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: orderflow-ingress
  namespace: orderflow
  annotations:
    nginx.ingress.kubernetes.io/rewrite-target: /
    nginx.ingress.kubernetes.io/rate-limit: "100"
    nginx.ingress.kubernetes.io/rate-limit-window: "1m"
    cert-manager.io/cluster-issuer: "letsencrypt-prod"
spec:
  ingressClassName: nginx
  tls:
    - hosts:
        - api.orderflow.example.com
      secretName: orderflow-tls
  rules:
    - host: api.orderflow.example.com
      http:
        paths:
          - path: /api/orders
            pathType: Prefix
            backend:
              service:
                name: api-gateway
                port:
                  number: 80
          - path: /api/inventory
            pathType: Prefix
            backend:
              service:
                name: api-gateway
                port:
                  number: 80
```

### Internal DNS Resolution

Within the cluster, services are reachable via DNS:

```
# Short form (same namespace)
order-service

# Fully qualified
order-service.orderflow.svc.cluster.local

# StatefulSet pod DNS (headless service)
kafka-0.kafka-headless.orderflow.svc.cluster.local
kafka-1.kafka-headless.orderflow.svc.cluster.local
```

---

## Storage

### Persistent Volume Claims

```yaml
# Used in Kafka StatefulSet
volumeClaimTemplates:
  - metadata:
      name: kafka-data
    spec:
      accessModes: ["ReadWriteOnce"]
      storageClassName: gp3
      resources:
        requests:
          storage: 50Gi
```

### StorageClass Example

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: gp3
provisioner: ebs.csi.aws.com
parameters:
  type: gp3
  fsType: ext4
  iops: "3000"
  throughput: "125"
reclaimPolicy: Retain
volumeBindingMode: WaitForFirstConsumer
```

**Key decisions:**
- `ReadWriteOnce`: Each PVC is bound to a single Pod (appropriate for databases).
- `reclaimPolicy: Retain`: Volumes persist after StatefulSet deletion to prevent accidental data loss.
- `WaitForFirstConsumer`: Delays volume provisioning until a Pod is scheduled, ensuring the volume is created in the correct availability zone.

---

## Health Checks

### Three Types of Probes

| Probe     | Purpose                                  | Failure Action              |
|-----------|------------------------------------------|-----------------------------|
| Startup   | Is the app finished starting up?         | Kill and restart the Pod    |
| Liveness  | Is the app still running correctly?      | Kill and restart the Pod    |
| Readiness | Is the app ready to receive traffic?     | Remove from Service endpoints|

### Spring Boot Actuator Integration

```yaml
# application.yml
management:
  endpoints:
    web:
      exposure:
        include: health,info,prometheus
  endpoint:
    health:
      probes:
        enabled: true
      group:
        liveness:
          include: livenessState
        readiness:
          include: readinessState,db,kafka,redis
  health:
    livenessstate:
      enabled: true
    readinessstate:
      enabled: true
```

The readiness probe checks database, Kafka, and Redis connectivity. If any dependency is down, the Pod is removed from the Service, and traffic is routed to healthy Pods. The liveness probe only checks whether the JVM is alive; it does not check dependencies because a database outage should not cause a Pod restart cascade.

---

## Horizontal Pod Autoscaler (HPA)

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: order-service-hpa
  namespace: orderflow
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: order-service
  minReplicas: 3
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 80
    - type: Pods
      pods:
        metric:
          name: http_requests_per_second
        target:
          type: AverageValue
          averageValue: 500
  behavior:
    scaleUp:
      stabilizationWindowSeconds: 60
      policies:
        - type: Pods
          value: 2
          periodSeconds: 60
    scaleDown:
      stabilizationWindowSeconds: 300
      policies:
        - type: Pods
          value: 1
          periodSeconds: 120
```

**Behavior explained:**
- Scale up is aggressive: add up to 2 pods every 60 seconds when CPU > 70%.
- Scale down is conservative: remove at most 1 pod every 120 seconds, with a 5-minute stabilization window to prevent flapping.

---

## kubectl Cheatsheet

### Cluster Information

```bash
kubectl cluster-info
kubectl get nodes -o wide
kubectl top nodes
kubectl get namespaces
```

### Working with Pods

```bash
# List pods in a namespace
kubectl get pods -n orderflow

# Get pod details
kubectl describe pod order-service-abc123 -n orderflow

# View pod logs
kubectl logs order-service-abc123 -n orderflow
kubectl logs order-service-abc123 -n orderflow --previous  # crashed container
kubectl logs order-service-abc123 -n orderflow -f           # follow/stream

# Execute into a pod
kubectl exec -it order-service-abc123 -n orderflow -- /bin/sh

# Port forward to a pod
kubectl port-forward pod/order-service-abc123 8080:8080 -n orderflow

# Copy files to/from a pod
kubectl cp localfile.txt orderflow/order-service-abc123:/tmp/
kubectl cp orderflow/order-service-abc123:/tmp/dump.hprof ./dump.hprof
```

### Working with Deployments

```bash
# List deployments
kubectl get deployments -n orderflow

# Scale a deployment
kubectl scale deployment order-service --replicas=5 -n orderflow

# View rollout status
kubectl rollout status deployment/order-service -n orderflow

# View rollout history
kubectl rollout history deployment/order-service -n orderflow

# Rollback to previous version
kubectl rollout undo deployment/order-service -n orderflow

# Rollback to specific revision
kubectl rollout undo deployment/order-service --to-revision=3 -n orderflow

# Restart all pods (rolling restart)
kubectl rollout restart deployment/order-service -n orderflow

# Update image
kubectl set image deployment/order-service order-service=orderflow/order-service:1.3.0 -n orderflow
```

### Working with Services

```bash
# List services
kubectl get svc -n orderflow

# Describe a service (see endpoints)
kubectl describe svc order-service -n orderflow

# Port forward to a service
kubectl port-forward svc/order-service 8080:80 -n orderflow
```

### ConfigMaps and Secrets

```bash
# View ConfigMaps
kubectl get configmaps -n orderflow
kubectl describe configmap orderflow-config -n orderflow

# View Secrets (base64 encoded)
kubectl get secrets -n orderflow
kubectl get secret postgres-credentials -n orderflow -o jsonpath='{.data.password}' | base64 -d

# Create from literal
kubectl create configmap feature-flags --from-literal=DARK_LAUNCH=true -n orderflow

# Create secret from literal
kubectl create secret generic api-keys --from-literal=STRIPE_KEY=sk_live_xxx -n orderflow
```

### Debugging

```bash
# Get events (sorted by time)
kubectl get events -n orderflow --sort-by=.metadata.creationTimestamp

# Resource usage
kubectl top pods -n orderflow
kubectl top pods -n orderflow --sort-by=memory

# Check HPA status
kubectl get hpa -n orderflow

# Describe HPA (see scaling events)
kubectl describe hpa order-service-hpa -n orderflow

# Run a debug pod
kubectl run debug-pod --rm -it --image=busybox -n orderflow -- /bin/sh

# Test DNS resolution from inside the cluster
kubectl run dns-test --rm -it --image=busybox -n orderflow -- nslookup order-service

# Check endpoints
kubectl get endpoints order-service -n orderflow
```

### Applying and Deleting Resources

```bash
# Apply manifests
kubectl apply -f deployment.yaml -n orderflow
kubectl apply -f k8s/ -n orderflow               # Apply entire directory
kubectl apply -f k8s/ -n orderflow --dry-run=client  # Preview changes

# Delete resources
kubectl delete deployment order-service -n orderflow
kubectl delete -f deployment.yaml -n orderflow
```

---

## Local Kubernetes Setup

### Using Minikube

```bash
# Start a cluster
minikube start --cpus=4 --memory=8192 --driver=docker

# Enable addons
minikube addons enable ingress
minikube addons enable metrics-server
minikube addons enable dashboard

# Access dashboard
minikube dashboard

# Get minikube IP (for NodePort access)
minikube ip

# Use minikube's Docker daemon (to build images locally)
eval $(minikube docker-env)
```

### Using kind (Kubernetes in Docker)

```bash
# Create a cluster with port mappings
cat <<EOF | kind create cluster --config=-
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
nodes:
  - role: control-plane
    extraPortMappings:
      - containerPort: 30080
        hostPort: 80
        protocol: TCP
  - role: worker
  - role: worker
EOF

# Load a local image into kind
kind load docker-image orderflow/order-service:latest

# Delete cluster
kind delete cluster
```

---

## Common Interview Topics

### 1. Pod Lifecycle

A Pod goes through these phases: **Pending** (waiting to be scheduled) -> **Running** (at least one container is running) -> **Succeeded** or **Failed** (all containers terminated). Within a running Pod, containers have their own lifecycle with init containers running first, then app containers starting. The `terminationGracePeriodSeconds` (default 30s) gives the app time to finish in-flight requests on shutdown.

### 2. Rolling Updates

A Deployment performs rolling updates by creating a new ReplicaSet and gradually scaling it up while scaling down the old one. `maxSurge=1` and `maxUnavailable=0` in OrderFlow means: always have at least 3 Pods running, create at most 1 extra Pod during the update. This ensures zero downtime but makes rollouts slower.

### 3. Resource Limits and Requests

- **Requests** are what the scheduler uses to find a node with enough capacity. A Pod with `cpu: 250m` request needs a node with at least 250 millicores available.
- **Limits** are the maximum a container can use. If a container exceeds its memory limit, it is OOM-killed. If it exceeds its CPU limit, it is throttled.
- Best practice: set requests based on typical usage and limits based on peak usage. Do not set limits equal to requests (this wastes resources).

### 4. Taints and Tolerations

Taints on nodes repel Pods unless those Pods have a matching toleration. Use case: dedicate certain nodes to specific workloads. For example, taint GPU nodes so only ML workloads schedule there, or taint nodes for the database tier so application Pods do not compete for resources.

```yaml
# Taint a node
kubectl taint nodes node1 dedicated=database:NoSchedule

# Pod toleration
tolerations:
  - key: "dedicated"
    operator: "Equal"
    value: "database"
    effect: "NoSchedule"
```

### 5. RBAC (Role-Based Access Control)

RBAC controls who can do what in the cluster. It consists of four objects:

- **Role** / **ClusterRole**: defines a set of permissions (verbs on resources).
- **RoleBinding** / **ClusterRoleBinding**: binds a Role to a user, group, or ServiceAccount.

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: order-service-role
  namespace: orderflow
rules:
  - apiGroups: [""]
    resources: ["configmaps", "secrets"]
    verbs: ["get", "list", "watch"]
  - apiGroups: [""]
    resources: ["pods"]
    verbs: ["get", "list"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: order-service-binding
  namespace: orderflow
subjects:
  - kind: ServiceAccount
    name: order-service-sa
    namespace: orderflow
roleRef:
  kind: Role
  name: order-service-role
  apiGroup: rbac.authorization.k8s.io
```

### 6. Network Policies

Network Policies are firewall rules for Pod-to-Pod traffic. By default, all Pods can communicate with all other Pods. Network Policies restrict this to only necessary connections.

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: order-service-netpol
  namespace: orderflow
spec:
  podSelector:
    matchLabels:
      app: order-service
  policyTypes:
    - Ingress
    - Egress
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app: api-gateway
      ports:
        - port: 8080
  egress:
    - to:
        - podSelector:
            matchLabels:
              app: postgres-primary
      ports:
        - port: 5432
    - to:
        - podSelector:
            matchLabels:
              app: kafka
      ports:
        - port: 9092
```
