# Helm in OrderFlow

## Overview

Helm is the package manager for Kubernetes. OrderFlow uses Helm charts to template, version, and deploy all its Kubernetes resources. Instead of managing dozens of raw YAML files, Helm lets us define reusable templates with configurable values, making multi-environment deployments straightforward.

---

## Chart Anatomy

```
orderflow-chart/
  Chart.yaml          # Chart metadata (name, version, dependencies)
  values.yaml         # Default configuration values
  values-staging.yaml # Staging overrides
  values-prod.yaml    # Production overrides
  charts/             # Sub-chart dependencies
  templates/          # Kubernetes manifest templates
    _helpers.tpl      # Reusable template snippets
    deployment.yaml
    service.yaml
    configmap.yaml
    secret.yaml
    ingress.yaml
    hpa.yaml
    serviceaccount.yaml
    NOTES.txt         # Post-install instructions
  tests/
    test-connection.yaml  # Helm test pod
```

### Chart.yaml

```yaml
apiVersion: v2
name: orderflow
description: OrderFlow microservices platform
type: application
version: 1.2.0        # Chart version (incremented on chart changes)
appVersion: "1.2.0"   # Application version (the Docker image tag)

dependencies:
  - name: postgresql
    version: "13.2.0"
    repository: "https://charts.bitnami.com/bitnami"
    condition: postgresql.enabled
  - name: redis
    version: "18.4.0"
    repository: "https://charts.bitnami.com/bitnami"
    condition: redis.enabled
  - name: kafka
    version: "26.6.0"
    repository: "https://charts.bitnami.com/bitnami"
    condition: kafka.enabled
```

**Version semantics:**
- `version` is the chart version. Bump this whenever you change any chart file (templates, values, Chart.yaml).
- `appVersion` is the version of the application being deployed. This typically matches your Docker image tag.

---

## Template Functions and Pipelines

### Common Template Syntax

```yaml
# Access values from values.yaml
{{ .Values.orderService.replicas }}

# Access release metadata
{{ .Release.Name }}
{{ .Release.Namespace }}

# Access chart metadata
{{ .Chart.Name }}
{{ .Chart.Version }}

# Conditional blocks
{{ if .Values.ingress.enabled }}
  # ... ingress resource
{{ end }}

# Loops
{{ range .Values.orderService.env }}
  - name: {{ .name }}
    value: {{ .value | quote }}
{{ end }}

# Default values
{{ .Values.orderService.port | default 8080 }}

# Include reusable templates
{{ include "orderflow.fullname" . }}
{{ include "orderflow.labels" . }}

# Pipelines (chain functions)
{{ .Values.orderService.name | upper | quote }}

# Required values (fail if missing)
{{ required "A database password is required" .Values.postgres.password }}

# toYaml for complex structures
{{ toYaml .Values.resources | nindent 12 }}
```

### _helpers.tpl

```yaml
{{/*
Expand the name of the chart.
*/}}
{{- define "orderflow.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Create a fully qualified app name.
*/}}
{{- define "orderflow.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{/*
Common labels
*/}}
{{- define "orderflow.labels" -}}
helm.sh/chart: {{ include "orderflow.chart" . }}
{{ include "orderflow.selectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{/*
Selector labels
*/}}
{{- define "orderflow.selectorLabels" -}}
app.kubernetes.io/name: {{ include "orderflow.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{/*
Create the name of the service account to use
*/}}
{{- define "orderflow.serviceAccountName" -}}
{{- if .Values.serviceAccount.create }}
{{- default (include "orderflow.fullname" .) .Values.serviceAccount.name }}
{{- else }}
{{- default "default" .Values.serviceAccount.name }}
{{- end }}
{{- end }}
```

---

## values.yaml Structure for OrderFlow

```yaml
# ============================================================
# Global Settings
# ============================================================
global:
  namespace: orderflow
  imageRegistry: ghcr.io/orderflow
  imagePullPolicy: IfNotPresent
  environment: development

# ============================================================
# Order Service
# ============================================================
orderService:
  enabled: true
  name: order-service
  replicas: 2
  image:
    repository: ghcr.io/orderflow/order-service
    tag: "1.2.0"
    pullPolicy: IfNotPresent
  port: 8080
  managementPort: 8081
  resources:
    requests:
      cpu: 250m
      memory: 512Mi
    limits:
      cpu: 1000m
      memory: 1Gi
  env:
    - name: SPRING_PROFILES_ACTIVE
      value: "kubernetes"
    - name: JAVA_OPTS
      value: "-Xms256m -Xmx768m -XX:+UseG1GC"
  probes:
    liveness:
      path: /actuator/health/liveness
      initialDelaySeconds: 30
      periodSeconds: 10
    readiness:
      path: /actuator/health/readiness
      initialDelaySeconds: 15
      periodSeconds: 5
    startup:
      path: /actuator/health/liveness
      initialDelaySeconds: 10
      periodSeconds: 5
      failureThreshold: 30
  autoscaling:
    enabled: true
    minReplicas: 2
    maxReplicas: 8
    targetCPUUtilization: 70
    targetMemoryUtilization: 80

# ============================================================
# Inventory Service
# ============================================================
inventoryService:
  enabled: true
  name: inventory-service
  replicas: 2
  image:
    repository: ghcr.io/orderflow/inventory-service
    tag: "1.2.0"
  port: 8080
  managementPort: 8081
  resources:
    requests:
      cpu: 250m
      memory: 512Mi
    limits:
      cpu: 1000m
      memory: 1Gi

# ============================================================
# Notification Service
# ============================================================
notificationService:
  enabled: true
  name: notification-service
  replicas: 1
  image:
    repository: ghcr.io/orderflow/notification-service
    tag: "1.2.0"
  port: 8080
  resources:
    requests:
      cpu: 100m
      memory: 256Mi
    limits:
      cpu: 500m
      memory: 512Mi

# ============================================================
# Ingress
# ============================================================
ingress:
  enabled: true
  className: nginx
  host: api.orderflow.example.com
  tls:
    enabled: true
    secretName: orderflow-tls
  annotations:
    nginx.ingress.kubernetes.io/rate-limit: "100"
    cert-manager.io/cluster-issuer: "letsencrypt-prod"

# ============================================================
# Service Account
# ============================================================
serviceAccount:
  create: true
  name: ""
  annotations: {}

# ============================================================
# Infrastructure Dependencies
# ============================================================
postgresql:
  enabled: true
  auth:
    postgresPassword: ""  # Set via --set or secrets
    database: orderflow
  primary:
    persistence:
      size: 20Gi
      storageClass: gp3

redis:
  enabled: true
  architecture: replication
  auth:
    enabled: true
    password: ""  # Set via --set or secrets
  replica:
    replicaCount: 2

kafka:
  enabled: true
  replicaCount: 3
  persistence:
    size: 50Gi
    storageClass: gp3

# ============================================================
# Monitoring
# ============================================================
monitoring:
  datadog:
    enabled: false
    apiKey: ""
  serviceMonitor:
    enabled: true
    interval: 30s
```

---

## Template Examples

### deployment.yaml

```yaml
{{- if .Values.orderService.enabled }}
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ .Values.orderService.name }}
  namespace: {{ .Values.global.namespace }}
  labels:
    {{- include "orderflow.labels" . | nindent 4 }}
    app.kubernetes.io/component: order-service
spec:
  replicas: {{ .Values.orderService.replicas }}
  selector:
    matchLabels:
      app: {{ .Values.orderService.name }}
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  template:
    metadata:
      labels:
        app: {{ .Values.orderService.name }}
        {{- include "orderflow.selectorLabels" . | nindent 8 }}
      annotations:
        checksum/config: {{ include (print $.Template.BasePath "/configmap.yaml") . | sha256sum }}
    spec:
      serviceAccountName: {{ include "orderflow.serviceAccountName" . }}
      containers:
        - name: {{ .Values.orderService.name }}
          image: "{{ .Values.orderService.image.repository }}:{{ .Values.orderService.image.tag }}"
          imagePullPolicy: {{ .Values.orderService.image.pullPolicy | default .Values.global.imagePullPolicy }}
          ports:
            - containerPort: {{ .Values.orderService.port }}
              name: http
            - containerPort: {{ .Values.orderService.managementPort }}
              name: management
          {{- if .Values.orderService.env }}
          env:
            {{- range .Values.orderService.env }}
            - name: {{ .name }}
              value: {{ .value | quote }}
            {{- end }}
          {{- end }}
          envFrom:
            - configMapRef:
                name: {{ include "orderflow.fullname" . }}-config
            - secretRef:
                name: {{ include "orderflow.fullname" . }}-secrets
          resources:
            {{- toYaml .Values.orderService.resources | nindent 12 }}
          livenessProbe:
            httpGet:
              path: {{ .Values.orderService.probes.liveness.path }}
              port: management
            initialDelaySeconds: {{ .Values.orderService.probes.liveness.initialDelaySeconds }}
            periodSeconds: {{ .Values.orderService.probes.liveness.periodSeconds }}
          readinessProbe:
            httpGet:
              path: {{ .Values.orderService.probes.readiness.path }}
              port: management
            initialDelaySeconds: {{ .Values.orderService.probes.readiness.initialDelaySeconds }}
            periodSeconds: {{ .Values.orderService.probes.readiness.periodSeconds }}
          startupProbe:
            httpGet:
              path: {{ .Values.orderService.probes.startup.path }}
              port: management
            initialDelaySeconds: {{ .Values.orderService.probes.startup.initialDelaySeconds }}
            periodSeconds: {{ .Values.orderService.probes.startup.periodSeconds }}
            failureThreshold: {{ .Values.orderService.probes.startup.failureThreshold }}
{{- end }}
```

### service.yaml

```yaml
{{- if .Values.orderService.enabled }}
apiVersion: v1
kind: Service
metadata:
  name: {{ .Values.orderService.name }}
  namespace: {{ .Values.global.namespace }}
  labels:
    {{- include "orderflow.labels" . | nindent 4 }}
spec:
  type: ClusterIP
  selector:
    app: {{ .Values.orderService.name }}
  ports:
    - name: http
      port: 80
      targetPort: {{ .Values.orderService.port }}
    - name: management
      port: {{ .Values.orderService.managementPort }}
      targetPort: {{ .Values.orderService.managementPort }}
{{- end }}
```

### configmap.yaml

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ include "orderflow.fullname" . }}-config
  namespace: {{ .Values.global.namespace }}
  labels:
    {{- include "orderflow.labels" . | nindent 4 }}
data:
  SPRING_PROFILES_ACTIVE: {{ .Values.global.environment | quote }}
  {{- if .Values.kafka.enabled }}
  KAFKA_BOOTSTRAP_SERVERS: "{{ .Release.Name }}-kafka-0.{{ .Release.Name }}-kafka-headless.{{ .Values.global.namespace }}.svc.cluster.local:9092"
  {{- end }}
  {{- if .Values.redis.enabled }}
  REDIS_HOST: "{{ .Release.Name }}-redis-master.{{ .Values.global.namespace }}.svc.cluster.local"
  REDIS_PORT: "6379"
  {{- end }}
  {{- if .Values.postgresql.enabled }}
  POSTGRES_HOST: "{{ .Release.Name }}-postgresql.{{ .Values.global.namespace }}.svc.cluster.local"
  POSTGRES_PORT: "5432"
  POSTGRES_DB: {{ .Values.postgresql.auth.database | quote }}
  {{- end }}
```

---

## Helm Commands

### Installing and Upgrading

```bash
# Install with default values
helm install orderflow ./orderflow-chart -n orderflow --create-namespace

# Install with value overrides
helm install orderflow ./orderflow-chart -n orderflow \
  --set orderService.replicas=3 \
  --set postgresql.auth.postgresPassword=secretpass

# Install with a values file
helm install orderflow ./orderflow-chart -n orderflow \
  -f values-prod.yaml

# Upgrade an existing release
helm upgrade orderflow ./orderflow-chart -n orderflow \
  -f values-prod.yaml \
  --set orderService.image.tag=1.3.0

# Install or upgrade (idempotent)
helm upgrade --install orderflow ./orderflow-chart -n orderflow \
  -f values-prod.yaml

# Dry run to preview changes
helm upgrade --install orderflow ./orderflow-chart -n orderflow \
  -f values-prod.yaml --dry-run --debug

# Template rendering (output YAML without installing)
helm template orderflow ./orderflow-chart -n orderflow \
  -f values-prod.yaml > rendered.yaml
```

### Rollback

```bash
# List release history
helm history orderflow -n orderflow

# Rollback to previous revision
helm rollback orderflow -n orderflow

# Rollback to specific revision
helm rollback orderflow 3 -n orderflow

# Rollback with wait (block until rollback completes)
helm rollback orderflow 3 -n orderflow --wait --timeout 5m
```

### Management

```bash
# List installed releases
helm list -n orderflow
helm list --all-namespaces

# Get release status
helm status orderflow -n orderflow

# Get the values used for a release
helm get values orderflow -n orderflow
helm get values orderflow -n orderflow --all    # Including defaults

# Get the rendered manifests
helm get manifest orderflow -n orderflow

# Uninstall a release
helm uninstall orderflow -n orderflow

# Search for charts
helm search repo bitnami/postgresql
helm search hub kafka
```

### Dependencies

```bash
# Download chart dependencies
helm dependency update ./orderflow-chart

# List dependencies
helm dependency list ./orderflow-chart

# Rebuild the charts/ directory
helm dependency build ./orderflow-chart
```

---

## Multi-Environment Deployment

### values-staging.yaml

```yaml
global:
  environment: staging

orderService:
  replicas: 2
  image:
    tag: "1.2.0-rc1"
  resources:
    requests:
      cpu: 200m
      memory: 384Mi
    limits:
      cpu: 500m
      memory: 768Mi
  autoscaling:
    enabled: false

ingress:
  host: api.staging.orderflow.example.com
  tls:
    enabled: true
    secretName: orderflow-staging-tls

postgresql:
  primary:
    persistence:
      size: 10Gi
```

### values-prod.yaml

```yaml
global:
  environment: production

orderService:
  replicas: 3
  image:
    tag: "1.2.0"
  resources:
    requests:
      cpu: 500m
      memory: 1Gi
    limits:
      cpu: 2000m
      memory: 2Gi
  autoscaling:
    enabled: true
    minReplicas: 3
    maxReplicas: 15

ingress:
  host: api.orderflow.example.com
  tls:
    enabled: true
    secretName: orderflow-prod-tls
  annotations:
    nginx.ingress.kubernetes.io/rate-limit: "500"

postgresql:
  primary:
    persistence:
      size: 100Gi
      storageClass: gp3-io2
```

### Deployment Commands

```bash
# Deploy to staging
helm upgrade --install orderflow ./orderflow-chart \
  -n orderflow-staging --create-namespace \
  -f values-staging.yaml

# Deploy to production
helm upgrade --install orderflow ./orderflow-chart \
  -n orderflow-prod --create-namespace \
  -f values-prod.yaml
```

---

## Helm Hooks

Hooks let you run actions at specific points in the release lifecycle.

```yaml
# Pre-install hook: run database migrations before deploying
apiVersion: batch/v1
kind: Job
metadata:
  name: {{ include "orderflow.fullname" . }}-db-migrate
  namespace: {{ .Values.global.namespace }}
  annotations:
    "helm.sh/hook": pre-install,pre-upgrade
    "helm.sh/hook-weight": "0"
    "helm.sh/hook-delete-policy": before-hook-creation
spec:
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: migrate
          image: "{{ .Values.orderService.image.repository }}:{{ .Values.orderService.image.tag }}"
          command: ["java", "-jar", "app.jar", "--spring.flyway.enabled=true", "--spring.main.web-application-type=none"]
          env:
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: {{ include "orderflow.fullname" . }}-secrets
                  key: postgres-password
  backoffLimit: 3
```

### Hook Types

| Hook                | When It Runs                           |
|---------------------|----------------------------------------|
| `pre-install`       | Before any resources are created       |
| `post-install`      | After all resources are created        |
| `pre-upgrade`       | Before an upgrade starts               |
| `post-upgrade`      | After an upgrade completes             |
| `pre-rollback`      | Before a rollback starts               |
| `post-rollback`     | After a rollback completes             |
| `pre-delete`        | Before a release is deleted            |
| `post-delete`       | After a release is deleted             |
| `test`              | When `helm test` is invoked            |

### Helm Test

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: {{ include "orderflow.fullname" . }}-test
  annotations:
    "helm.sh/hook": test
spec:
  restartPolicy: Never
  containers:
    - name: test
      image: curlimages/curl:latest
      command: ['curl', '--fail', 'http://{{ .Values.orderService.name }}:80/actuator/health']
```

```bash
# Run tests after deployment
helm test orderflow -n orderflow
```

---

## Common Interview Topics

### 1. Chart Dependencies

Charts can depend on other charts. Dependencies are declared in `Chart.yaml` and downloaded to the `charts/` directory with `helm dependency update`. Sub-charts can be conditionally enabled (e.g., `postgresql.enabled: false` to use an external database). Values are passed to sub-charts via the parent's values.yaml under the dependency's name key.

### 2. Release Management

A Helm "release" is a specific instance of a chart deployed to a cluster. Each release has a name, a namespace, a revision history, and a set of values. You can have multiple releases of the same chart (e.g., `orderflow-staging` and `orderflow-prod`). Helm stores release state as Secrets in the release's namespace.

### 3. Helmfile

Helmfile is a declarative tool for managing multiple Helm releases. Instead of running many `helm upgrade` commands, you define all releases in a `helmfile.yaml`:

```yaml
repositories:
  - name: bitnami
    url: https://charts.bitnami.com/bitnami

releases:
  - name: orderflow
    chart: ./orderflow-chart
    namespace: orderflow-prod
    values:
      - values-prod.yaml
    set:
      - name: orderService.image.tag
        value: {{ requiredEnv "IMAGE_TAG" }}
```

```bash
# Apply all releases
helmfile apply

# Diff before applying
helmfile diff
```

### 4. Chart Versioning Best Practices

- Use semantic versioning for chart versions.
- Tag your chart repository with the chart version.
- Use `appVersion` to track the application version independently.
- Store charts in a Helm repository (ChartMuseum, GitHub Pages, OCI registry).
- Use `helm package` to create distributable `.tgz` archives.

### 5. Template Debugging

```bash
# Render templates locally
helm template myrelease ./orderflow-chart -f values-prod.yaml

# Render with debug info
helm template myrelease ./orderflow-chart --debug

# Lint the chart for errors
helm lint ./orderflow-chart -f values-prod.yaml

# Dry run install to see what would be applied
helm install myrelease ./orderflow-chart --dry-run --debug
```
