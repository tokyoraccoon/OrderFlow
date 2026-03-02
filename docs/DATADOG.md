# Datadog Observability in OrderFlow

## Overview

OrderFlow uses Datadog as its unified observability platform, covering the three pillars: metrics, traces, and logs. Every service is instrumented with the Datadog Java agent for APM, Micrometer for custom metrics, and structured logging for log correlation. This document covers setup, instrumentation, dashboards, alerts, and SLO definitions.

---

## Agent Setup

### Docker Compose

```yaml
# docker-compose.monitoring.yml
services:
  datadog-agent:
    image: gcr.io/datadoghq/agent:7
    container_name: dd-agent
    environment:
      - DD_API_KEY=${DD_API_KEY}
      - DD_SITE=datadoghq.com
      - DD_APM_ENABLED=true
      - DD_APM_NON_LOCAL_TRAFFIC=true
      - DD_LOGS_ENABLED=true
      - DD_LOGS_CONFIG_CONTAINER_COLLECT_ALL=true
      - DD_DOGSTATSD_NON_LOCAL_TRAFFIC=true
      - DD_PROCESS_AGENT_ENABLED=true
      - DD_CONTAINER_EXCLUDE="name:dd-agent"
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro
      - /proc/:/host/proc/:ro
      - /sys/fs/cgroup/:/host/sys/fs/cgroup:ro
      - /opt/datadog-agent/run:/opt/datadog-agent/run:rw
    ports:
      - "8126:8126"   # APM traces
      - "8125:8125/udp" # DogStatsD metrics
    networks:
      - orderflow-network
    labels:
      com.datadoghq.ad.check_names: '["openmetrics"]'
      com.datadoghq.ad.init_configs: '[{}]'
```

### Kubernetes (DaemonSet)

```yaml
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: datadog-agent
  namespace: orderflow
spec:
  selector:
    matchLabels:
      app: datadog-agent
  template:
    metadata:
      labels:
        app: datadog-agent
    spec:
      serviceAccountName: datadog-agent
      containers:
        - name: agent
          image: gcr.io/datadoghq/agent:7
          env:
            - name: DD_API_KEY
              valueFrom:
                secretKeyRef:
                  name: datadog-secrets
                  key: api-key
            - name: DD_SITE
              value: "datadoghq.com"
            - name: DD_KUBERNETES_KUBELET_NODENAME
              valueFrom:
                fieldRef:
                  fieldPath: spec.nodeName
            - name: DD_APM_ENABLED
              value: "true"
            - name: DD_LOGS_ENABLED
              value: "true"
            - name: DD_LOGS_CONFIG_CONTAINER_COLLECT_ALL
              value: "true"
            - name: DD_PROCESS_AGENT_ENABLED
              value: "true"
          resources:
            requests:
              cpu: 200m
              memory: 256Mi
            limits:
              cpu: 500m
              memory: 512Mi
          volumeMounts:
            - name: dockersocket
              mountPath: /var/run/docker.sock
            - name: procdir
              mountPath: /host/proc
              readOnly: true
            - name: cgroups
              mountPath: /host/sys/fs/cgroup
              readOnly: true
          ports:
            - containerPort: 8126
              name: apm
              protocol: TCP
            - containerPort: 8125
              name: dogstatsd
              protocol: UDP
      volumes:
        - name: dockersocket
          hostPath:
            path: /var/run/docker.sock
        - name: procdir
          hostPath:
            path: /proc
        - name: cgroups
          hostPath:
            path: /sys/fs/cgroup
```

---

## APM Instrumentation for Spring Boot

### Java Agent Setup

The Datadog Java agent provides automatic instrumentation for Spring Boot, JDBC, Kafka, Redis, and HTTP clients without code changes.

**Dockerfile integration:**

```dockerfile
FROM eclipse-temurin:21-jre-alpine

# Download Datadog Java agent
ADD https://dtdg.co/latest-java-tracer /opt/dd-java-agent.jar

COPY target/order-service.jar /app/order-service.jar

ENTRYPOINT ["java", \
  "-javaagent:/opt/dd-java-agent.jar", \
  "-Ddd.service=order-service", \
  "-Ddd.env=${DD_ENV:-development}", \
  "-Ddd.version=${APP_VERSION:-1.0.0}", \
  "-Ddd.trace.analytics.enabled=true", \
  "-Ddd.logs.injection=true", \
  "-Ddd.profiling.enabled=true", \
  "-jar", "/app/order-service.jar"]
```

**Kubernetes deployment environment variables:**

```yaml
env:
  - name: DD_AGENT_HOST
    valueFrom:
      fieldRef:
        fieldPath: status.hostIP
  - name: DD_ENV
    value: "production"
  - name: DD_SERVICE
    value: "order-service"
  - name: DD_VERSION
    value: "1.2.0"
  - name: DD_TRACE_SAMPLE_RATE
    value: "1.0"    # 100% in dev, lower in prod
  - name: DD_LOGS_INJECTION
    value: "true"
  - name: DD_PROFILING_ENABLED
    value: "true"
```

### Custom Span Instrumentation

For business-critical operations that need explicit tracing:

```java
import datadog.trace.api.Trace;
import io.opentracing.Span;
import io.opentracing.util.GlobalTracer;

@Service
public class OrderService {

    @Trace(operationName = "order.create", resourceName = "OrderService.createOrder")
    public Order createOrder(CreateOrderRequest request) {
        Span span = GlobalTracer.get().activeSpan();
        span.setTag("order.customer_id", request.getCustomerId());
        span.setTag("order.item_count", request.getItems().size());
        span.setTag("order.total_amount", request.getTotalAmount().toString());

        try {
            Order order = orderRepository.save(buildOrder(request));
            span.setTag("order.id", order.getId());
            span.setTag("order.status", order.getStatus().name());

            orderEventProducer.publishOrderEvent(OrderEvent.created(order));

            return order;
        } catch (Exception e) {
            span.setTag("error", true);
            span.setTag("error.message", e.getMessage());
            throw e;
        }
    }

    @Trace(operationName = "order.validate")
    private void validateOrder(CreateOrderRequest request) {
        // Automatic child span
        if (request.getItems().isEmpty()) {
            throw new InvalidOrderException("Order must contain at least one item");
        }
    }
}
```

---

## Custom Metrics with Micrometer

### Micrometer Configuration

```groovy
// build.gradle
implementation 'io.micrometer:micrometer-registry-datadog'
implementation 'io.micrometer:micrometer-registry-statsd'
```

```yaml
# application.yml
management:
  metrics:
    export:
      statsd:
        enabled: true
        host: ${DD_AGENT_HOST:localhost}
        port: 8125
        flavor: datadog
    tags:
      application: orderflow
      service: order-service
      env: ${DD_ENV:development}
    distribution:
      percentiles-histogram:
        http.server.requests: true
      sli:
        percentiles:
          - 0.5
          - 0.95
          - 0.99
```

### Custom Business Metrics

```java
@Service
@Slf4j
public class OrderMetrics {

    private final MeterRegistry meterRegistry;
    private final Counter ordersCreated;
    private final Counter ordersFailed;
    private final Timer orderProcessingTime;
    private final AtomicInteger activeOrders;

    public OrderMetrics(MeterRegistry meterRegistry) {
        this.meterRegistry = meterRegistry;

        this.ordersCreated = Counter.builder("orders.created")
                .description("Total number of orders created")
                .tag("service", "order-service")
                .register(meterRegistry);

        this.ordersFailed = Counter.builder("orders.failed")
                .description("Total number of failed order creations")
                .tag("service", "order-service")
                .register(meterRegistry);

        this.orderProcessingTime = Timer.builder("orders.processing.time")
                .description("Time to process an order")
                .publishPercentiles(0.5, 0.95, 0.99)
                .register(meterRegistry);

        this.activeOrders = meterRegistry.gauge("orders.active",
                new AtomicInteger(0));
    }

    public void recordOrderCreated(String customerType) {
        ordersCreated.increment();
        meterRegistry.counter("orders.created.by_type", "customer_type", customerType).increment();
    }

    public void recordOrderFailed(String reason) {
        ordersFailed.increment();
        meterRegistry.counter("orders.failed.by_reason", "reason", reason).increment();
    }

    public Timer.Sample startTimer() {
        return Timer.start(meterRegistry);
    }

    public void stopTimer(Timer.Sample sample) {
        sample.stop(orderProcessingTime);
    }

    public void setActiveOrders(int count) {
        activeOrders.set(count);
    }

    /**
     * Track order value distribution
     */
    public void recordOrderValue(double amount) {
        DistributionSummary.builder("orders.value")
                .description("Order value distribution")
                .baseUnit("dollars")
                .publishPercentiles(0.5, 0.95, 0.99)
                .register(meterRegistry)
                .record(amount);
    }
}
```

### Usage in Service Layer

```java
@Service
public class OrderService {

    private final OrderMetrics metrics;

    public Order createOrder(CreateOrderRequest request) {
        Timer.Sample timer = metrics.startTimer();
        try {
            Order order = processOrder(request);
            metrics.recordOrderCreated(request.getCustomerType());
            metrics.recordOrderValue(order.getTotalAmount().doubleValue());
            return order;
        } catch (Exception e) {
            metrics.recordOrderFailed(e.getClass().getSimpleName());
            throw e;
        } finally {
            metrics.stopTimer(timer);
        }
    }
}
```

---

## Dashboard Creation Guide

### OrderFlow Overview Dashboard

Create a dashboard with the following panels:

| Panel Title                    | Widget Type    | Metric / Query                                              |
|-------------------------------|----------------|-------------------------------------------------------------|
| Orders Per Minute             | Timeseries     | `sum:orders.created{service:order-service}.as_rate()`       |
| Order Error Rate              | Timeseries     | `sum:orders.failed / sum:orders.created * 100`              |
| P95 Latency by Endpoint      | Timeseries     | `p95:http.server.requests{service:order-service} by {uri}`  |
| Active Orders                 | Query Value    | `avg:orders.active{service:order-service}`                  |
| Order Value Distribution      | Heatmap        | `orders.value{service:order-service}`                       |
| Kafka Consumer Lag            | Timeseries     | `avg:kafka.consumer.lag{consumer_group:inventory-group}`    |
| CPU by Service                | Timeseries     | `avg:container.cpu.usage{kube_namespace:orderflow} by {kube_deployment}` |
| Memory by Service             | Timeseries     | `avg:container.memory.usage{kube_namespace:orderflow} by {kube_deployment}` |
| Pod Restart Count             | Query Value    | `sum:kubernetes.containers.restarts{kube_namespace:orderflow}` |
| HTTP Status Code Distribution | Top List       | `sum:http.server.requests{service:order-service} by {status}` |
| Database Connection Pool      | Timeseries     | `avg:hikaricp.connections.active{service:order-service}`    |
| Redis Hit Rate                | Query Value    | `sum:redis.cache.hits / (sum:redis.cache.hits + sum:redis.cache.misses) * 100` |

### Service Map Panel

Datadog automatically generates a service map from APM traces. It shows how services communicate, with edge weights representing request volume and colors representing error rates. This is extremely useful for understanding the architecture at a glance.

---

## Alert Setup

### Latency Alert

```json
{
  "name": "Order Service P95 Latency > 500ms",
  "type": "metric alert",
  "query": "percentile(last_5m):p95:trace.servlet.request{service:order-service} > 0.5",
  "message": "Order Service latency is elevated.\n\nP95 latency: {{value}}s\n\nPossible causes:\n- Database slow queries\n- Kafka producer backpressure\n- Increased traffic\n\n@slack-orderflow-alerts @pagerduty-orderflow",
  "options": {
    "thresholds": {
      "critical": 0.5,
      "warning": 0.3
    },
    "notify_no_data": false,
    "evaluation_delay": 60
  }
}
```

### Error Rate Alert

```json
{
  "name": "Order Service Error Rate > 5%",
  "type": "metric alert",
  "query": "sum(last_5m):sum:trace.servlet.request.errors{service:order-service}.as_count() / sum:trace.servlet.request.hits{service:order-service}.as_count() * 100 > 5",
  "message": "Order Service error rate is above 5%.\n\nCurrent rate: {{value}}%\n\nCheck:\n- Recent deployments\n- Dependency health\n- Error logs\n\n@slack-orderflow-alerts @pagerduty-orderflow",
  "options": {
    "thresholds": {
      "critical": 5,
      "warning": 2
    }
  }
}
```

### Resource Usage Alert

```json
{
  "name": "Order Service Memory > 85%",
  "type": "metric alert",
  "query": "avg(last_10m):avg:container.memory.usage{kube_deployment:order-service} / avg:container.memory.limit{kube_deployment:order-service} * 100 > 85",
  "message": "Order Service memory usage is high.\n\nConsider:\n- Check for memory leaks (heap dump)\n- Increase memory limits\n- Scale out (add replicas)\n\n@slack-orderflow-alerts"
}
```

### Kafka Consumer Lag Alert

```json
{
  "name": "Kafka Consumer Lag > 10,000",
  "type": "metric alert",
  "query": "avg(last_5m):avg:kafka.consumer.lag{consumer_group:inventory-group} > 10000",
  "message": "Inventory consumer is falling behind.\n\nCurrent lag: {{value}} messages\n\nActions:\n- Scale up consumer instances\n- Check for processing errors\n- Verify downstream dependencies\n\n@slack-orderflow-alerts"
}
```

---

## Distributed Tracing Across Services

### Trace Propagation

The Datadog Java agent automatically propagates trace context across:

- **HTTP calls** (RestTemplate, WebClient, Feign): Injects `x-datadog-trace-id` and `x-datadog-parent-id` headers.
- **Kafka messages**: Injects trace context into Kafka message headers. Consumers automatically link to the producer span.
- **gRPC calls**: Propagates via gRPC metadata.

### Trace Flow Example

```
[API Gateway]
    |
    +-- HTTP --> [Order Service]
                     |
                     +-- JDBC --> [PostgreSQL]
                     |
                     +-- Kafka Produce --> [order-events topic]
                                               |
                                 +-------------+-------------+
                                 |                           |
                          [Inventory Consumer]        [Notification Consumer]
                                 |                           |
                          +-- MongoDB Query            +-- HTTP --> [Email API]
                          +-- Redis Cache Set
```

Each step appears as a span in the same trace. You can see the entire request lifecycle from API Gateway to final notification delivery in a single Datadog trace view.

### Manual Trace Linking

When automatic propagation is not possible (e.g., async processing with a delay):

```java
import datadog.trace.api.DDTags;
import io.opentracing.Span;
import io.opentracing.SpanContext;

// Extract trace context when receiving a message
SpanContext parentContext = GlobalTracer.get()
    .extract(Format.Builtin.TEXT_MAP, new KafkaHeadersExtractAdapter(record.headers()));

// Create a new span linked to the parent
Span span = GlobalTracer.get()
    .buildSpan("process.delayed.order")
    .asChildOf(parentContext)
    .withTag(DDTags.SERVICE_NAME, "order-processor")
    .start();
```

---

## Log Collection and Correlation

### Structured Logging with Logback

```xml
<!-- logback-spring.xml -->
<configuration>
    <appender name="JSON" class="ch.qos.logback.core.ConsoleAppender">
        <encoder class="net.logstash.logback.encoder.LogstashEncoder">
            <customFields>{"service":"order-service","env":"${DD_ENV:-development}"}</customFields>
            <includeMdcKeyName>dd.trace_id</includeMdcKeyName>
            <includeMdcKeyName>dd.span_id</includeMdcKeyName>
        </encoder>
    </appender>

    <root level="INFO">
        <appender-ref ref="JSON" />
    </root>
</configuration>
```

### Log Output (JSON)

```json
{
  "timestamp": "2024-01-15T10:30:45.123Z",
  "level": "INFO",
  "logger": "com.orderflow.service.OrderService",
  "message": "Order created successfully",
  "service": "order-service",
  "env": "production",
  "dd.trace_id": "1234567890123456789",
  "dd.span_id": "9876543210987654321",
  "orderId": "ORD-12345",
  "customerId": "CUST-678",
  "totalAmount": 149.99
}
```

### Log-Trace Correlation

With `DD_LOGS_INJECTION=true`, the Datadog agent automatically injects `dd.trace_id` and `dd.span_id` into the MDC (Mapped Diagnostic Context). This allows you to click from a log line directly to the corresponding trace in Datadog, and vice versa.

**In Datadog UI:** Logs view shows a "Traces" tab. Clicking it opens the APM trace associated with that log entry. Similarly, in the APM trace view, a "Logs" tab shows all log entries emitted during that trace.

---

## SLO Definition Examples

### Order Creation Latency SLO

```json
{
  "name": "Order Creation Latency SLO",
  "description": "99% of order creation requests complete within 500ms",
  "type": "metric",
  "query": {
    "numerator": "sum:trace.servlet.request.duration.by_http_status{service:order-service,resource_name:POST_/api/orders,http.status_code:2xx}.as_count()",
    "denominator": "sum:trace.servlet.request.hits{service:order-service,resource_name:POST_/api/orders}.as_count()"
  },
  "thresholds": [
    {
      "timeframe": "30d",
      "target": 99.0,
      "warning": 99.5
    }
  ],
  "tags": ["service:order-service", "team:orderflow"]
}
```

### Order Service Availability SLO

```json
{
  "name": "Order Service Availability SLO",
  "description": "99.9% of requests return a non-5xx response",
  "type": "metric",
  "query": {
    "numerator": "sum:trace.servlet.request.hits{service:order-service}.as_count() - sum:trace.servlet.request.errors{service:order-service,http.status_class:5xx}.as_count()",
    "denominator": "sum:trace.servlet.request.hits{service:order-service}.as_count()"
  },
  "thresholds": [
    {
      "timeframe": "30d",
      "target": 99.9,
      "warning": 99.95
    }
  ]
}
```

### Error Budget Calculation

For a 99.9% availability SLO over 30 days:
- Total minutes in 30 days: 43,200
- Allowed downtime (0.1%): 43.2 minutes
- If you have used 30 minutes of error budget, you have 13.2 minutes remaining

Datadog tracks error budget burn rate. A burn rate of 1x means you will exactly exhaust your budget by the end of the window. A burn rate of 10x means you will exhaust it in 1/10th the time, triggering an alert.

---

## Links to Datadog Documentation

- [Getting Started with APM](https://docs.datadoghq.com/tracing/)
- [Java APM Setup](https://docs.datadoghq.com/tracing/trace_collection/dd_libraries/java/)
- [Custom Metrics with Micrometer](https://docs.datadoghq.com/metrics/custom_metrics/micrometer/)
- [Log Collection](https://docs.datadoghq.com/logs/log_collection/java/)
- [SLO Management](https://docs.datadoghq.com/service_level_objectives/)
- [Dashboard Best Practices](https://docs.datadoghq.com/dashboards/guide/best-practices/)
- [Kubernetes Integration](https://docs.datadoghq.com/containers/kubernetes/)
- [Alert Configuration](https://docs.datadoghq.com/monitors/configuration/)

---

## Common Interview Topics

### 1. Three Pillars of Observability

- **Metrics**: Numeric measurements over time (CPU, request rate, error count). Cheap to store, good for alerting and dashboards. Tell you *what* is happening.
- **Traces**: End-to-end request paths across services. Show latency breakdown and service dependencies. Tell you *where* the problem is.
- **Logs**: Detailed event records. Provide context about *why* something happened. Expensive to store at scale.

All three are most powerful when correlated. A metric alert triggers investigation; traces identify the slow service; logs reveal the root cause.

### 2. The Four Golden Signals (Google SRE)

| Signal     | What It Measures            | OrderFlow Metric                              |
|------------|-----------------------------|-------------------------------------------------|
| Latency    | Time to serve a request     | `trace.servlet.request.duration`               |
| Traffic    | Demand on the system        | `http.server.requests.as_rate()`               |
| Errors     | Rate of failed requests     | `trace.servlet.request.errors / hits`          |
| Saturation | How full the system is      | CPU/memory usage, connection pool utilization   |

### 3. SLIs, SLOs, and SLAs

- **SLI (Service Level Indicator)**: A quantitative measure of service quality. Example: "the proportion of requests that complete within 500ms."
- **SLO (Service Level Objective)**: A target value for an SLI. Example: "99% of requests complete within 500ms over a 30-day window."
- **SLA (Service Level Agreement)**: A contract with consequences if the SLO is not met. Example: "If availability drops below 99.9% in a month, the customer gets a 10% credit."

SLOs should be set slightly stricter than SLAs to provide a buffer. Error budgets (the remaining margin) inform decisions about deploying risky changes versus focusing on reliability.

### 4. Sampling Strategies

At high traffic volumes, tracing every request is expensive. Strategies include:
- **Head-based sampling**: Decide at the start of the trace whether to sample (e.g., 10% of requests). Simple but you may miss rare errors.
- **Tail-based sampling**: Collect all spans, then decide after the trace completes. Can prioritize errors or slow traces. More expensive.
- **Priority sampling**: The Datadog agent uses adaptive sampling to ensure coverage across all endpoints while limiting volume.

### 5. RED vs USE Methods

- **RED** (Rate, Errors, Duration): For request-driven services. Track request rate, error rate, and latency. Used for application-level monitoring.
- **USE** (Utilization, Saturation, Errors): For resources (CPU, memory, disk, network). Track how busy the resource is, how much queuing is happening, and error counts. Used for infrastructure monitoring.

OrderFlow uses RED for its microservices and USE for the underlying infrastructure.
