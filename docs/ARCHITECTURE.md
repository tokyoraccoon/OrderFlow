# OrderFlow -- System Architecture

This document describes the high-level architecture of the OrderFlow platform,
the rationale behind each technology choice, and how data flows through the
system for key operations.

---

## Table of Contents

1. [High-Level System Diagram](#high-level-system-diagram)
2. [Service Inventory](#service-inventory)
3. [Data Flow Diagrams](#data-flow-diagrams)
4. [Technology Choices Rationale](#technology-choices-rationale)
5. [Database Selection Criteria](#database-selection-criteria)
6. [Event-Driven Architecture](#event-driven-architecture)
7. [Caching Strategy](#caching-strategy)
8. [Monitoring and Observability](#monitoring-and-observability)
9. [Interview Talking Points](#interview-talking-points)

---

## High-Level System Diagram

```
 Client (Browser)
       |
       |  HTTP (REST) / SSE
       v
+------+-------+      +-----------+      +------------------+
|   React/Vite |----->| Nginx     |----->| Spring Boot API  |
|   Frontend   |      | (prod)    |      | :8080            |
|   :5173      |      +-----------+      +--+---+---+---+---+
+--------------+                            |   |   |   |
                                            |   |   |   |
                   +------------------------+   |   |   +----------+
                   |        +-------------------+   |              |
                   |        |        +--------------+              |
                   v        v        v                             v
            +------+--+ +--+------+ +--------+          +---------+------+
            |Postgres  | |MongoDB  | |DynamoDB|          | Redis          |
            |:5432     | |:27017   | |:4566   |          | :6379          |
            |          | |         | |(Local  |          |                |
            | users    | | orders  | | Stack) |          | product-cache  |
            | products | | reviews | |        |          | leaderboards   |
            | inventory| | audits  | | cart   |          | rate-limits    |
            +----------+ +--------+ +--------+          +----------------+
                   |
                   | @Transactional
                   |
            +------+------+
            |  Flyway      |
            |  Migrations  |
            +--------------+

                   Spring Boot API
                        |
                        | KafkaTemplate.send()
                        v
                 +------+------+
                 | Kafka       |
                 | :9092       |
                 |             |
                 | topic:      |
                 | order-events|
                 +---+-----+--+
                     |     |
          +----------+     +----------+
          v                           v
  +-------+------+         +----------+-------+
  | Inventory    |         | Notification     |
  | Consumer     |         | Consumer         |
  | (group:      |         | (group:          |
  |  inventory)  |         |  notification)   |
  +--------------+         +------------------+
                                    |
                                    v
                           +--------+--------+
                           | Datadog Agent   |
                           | :8126           |
                           | APM + Logs      |
                           +-----------------+
```

---

## Service Inventory

| Service         | Container Name          | Port  | Image                         | Role                                |
|-----------------|-------------------------|-------|-------------------------------|-------------------------------------|
| Frontend        | orderflow-frontend      | 5173  | node:20-alpine                | React SPA development server        |
| Backend         | orderflow-backend       | 8080  | eclipse-temurin:21-jdk        | Spring Boot REST API                |
| PostgreSQL      | orderflow-postgres      | 5432  | postgres:16                   | Relational data (users, products)   |
| MongoDB         | orderflow-mongodb       | 27017 | mongo:7                       | Document data (orders, reviews)     |
| Redis           | orderflow-redis         | 6379  | redis:7-alpine                | Caching and data structures         |
| Zookeeper       | orderflow-zookeeper     | 2181  | confluentinc/cp-zookeeper     | Kafka coordination                  |
| Kafka           | orderflow-kafka         | 9092  | confluentinc/cp-kafka         | Event streaming                     |
| LocalStack      | orderflow-localstack    | 4566  | localstack/localstack:3       | AWS DynamoDB emulation              |
| Datadog Agent   | orderflow-datadog-agent | 8126  | datadog/agent:7               | APM, logs, metrics                  |

---

## Data Flow Diagrams

### 1. Place Order

This is the most complex flow in the system, touching multiple data stores and
Kafka topics.

```
Client                Backend                  MongoDB         Kafka          Consumers
  |                      |                       |              |               |
  |  POST /api/orders    |                       |              |               |
  |--------------------->|                       |              |               |
  |                      |  Build OrderDocument   |              |               |
  |                      |  Calculate totals      |              |               |
  |                      |                       |              |               |
  |                      |  save(order)           |              |               |
  |                      |---------------------->|              |               |
  |                      |       saved order      |              |               |
  |                      |<----------------------|              |               |
  |                      |                       |              |               |
  |                      |  save(auditLog)        |              |               |
  |                      |---------------------->|              |               |
  |                      |                       |              |               |
  |                      |  publishOrderEvent()   |              |               |
  |                      |-------------------------------------->|               |
  |                      |                       |              |               |
  |  201 Created         |                       |              |  consume       |
  |<---------------------|                       |              |-------------->|
  |                      |                       |              |               |
  |                      |                       |              |  Inventory:    |
  |                      |                       |              |  reserveStock()|
  |                      |                       |              |               |
  |                      |                       |              |  Notification: |
  |                      |                       |              |  notifyUser() |
```

**Key design decision**: The order is persisted to MongoDB *before* the Kafka
event is published. If Kafka publishing fails, the order still exists in a
`PENDING` state and can be retried. This is an example of the **outbox pattern
in spirit** -- write first, then propagate asynchronously.

### 2. Browse Products (with Cache)

```
Client               Backend              Redis             PostgreSQL
  |                     |                    |                  |
  |  GET /api/products  |                    |                  |
  |-------------------->|                    |                  |
  |                     | @Cacheable         |                  |
  |                     | get("products:all")|                  |
  |                     |------------------->|                  |
  |                     |                    |                  |
  |              [CACHE HIT]                 |                  |
  |                     |  cached products   |                  |
  |                     |<-------------------|                  |
  |  200 OK (fast)      |                    |                  |
  |<--------------------|                    |                  |
  |                     |                    |                  |
  |              [CACHE MISS]                |                  |
  |                     |  null              |                  |
  |                     |<-------------------|                  |
  |                     |                    |                  |
  |                     | findAll()          |                  |
  |                     |---------------------------------------->|
  |                     |                    |    products      |
  |                     |<----------------------------------------|
  |                     |                    |                  |
  |                     | set("products:all")|                  |
  |                     |------------------->|                  |
  |  200 OK             |                    |                  |
  |<--------------------|                    |                  |
```

**Cache invalidation**: When a product is created or updated, `@CacheEvict`
clears the entire `products` cache so stale data is never served.

### 3. Cart Operations

```
Client                     Backend                DynamoDB (LocalStack)
  |                           |                        |
  |  POST /api/cart/{uid}/items                        |
  |-------------------------->|                        |
  |                           |  putItem(CartItem)     |
  |                           |----------------------->|
  |                           |       200 OK           |
  |                           |<-----------------------|
  |  201 Created              |                        |
  |<--------------------------|                        |
  |                           |                        |
  |  GET /api/cart/{uid}      |                        |
  |-------------------------->|                        |
  |                           |  query(PK=userId)      |
  |                           |----------------------->|
  |                           |       items[]          |
  |                           |<-----------------------|
  |  200 OK                   |                        |
  |<--------------------------|                        |
```

**Why DynamoDB for carts**: Shopping carts are user-scoped, high-frequency
read/write, and do not require joins or complex queries. DynamoDB's single-digit
millisecond response at any scale makes it ideal for this access pattern.

### 4. Order Status SSE Stream

```
Client                        Backend                MongoDB
  |                              |                      |
  |  GET /orders/{id}/events     |                      |
  |  Accept: text/event-stream   |                      |
  |----------------------------->|                      |
  |                              |  [Every 5 seconds]   |
  |                              |  findById(id)        |
  |                              |--------------------->|
  |                              |     order            |
  |                              |<---------------------|
  |  event: order-update         |                      |
  |  data: { status, items... }  |                      |
  |<-----------------------------|                      |
  |                              |                      |
  |  event: order-update         |  [Poll again]        |
  |  data: { status: SHIPPED }   |--------------------->|
  |<-----------------------------|                      |
  |         ...                  |                      |
  |  [Connection closes at 5min] |                      |
```

---

## Technology Choices Rationale

| Technology    | Why Chosen                                        | Alternatives Considered        |
|---------------|---------------------------------------------------|--------------------------------|
| PostgreSQL    | ACID compliance for financial data (prices,        | MySQL -- lacks MVCC advantages |
|               | inventory). Strong indexing. Flyway integration.  | of PostgreSQL for concurrency  |
| MongoDB       | Flexible schema for orders with nested items,      | PostgreSQL JSONB -- possible   |
|               | timeline events, embedded addresses. Natural fit   | but loses schema flexibility   |
|               | for documents that vary in structure.              | and aggregation pipeline       |
| DynamoDB      | Sub-millisecond reads for session-like data.       | Redis -- possible but DynamoDB |
|               | Partition key = userId gives perfect access        | gives durable persistence      |
|               | pattern. Demonstrates AWS SDK skills.              | without AOF overhead           |
| Redis         | In-memory speed for product caching. Built-in      | Memcached -- lacks data        |
|               | sorted sets for leaderboards. Atomic increments    | structures (sorted sets,       |
|               | for rate limiting.                                 | hashes, pub/sub)               |
| Kafka         | Durable event log. Multiple consumer groups can    | RabbitMQ -- lacks replay       |
|               | replay events independently. Exactly-once          | capability and log compaction  |
|               | semantics support.                                 |                                |
| Spring Boot 3 | Mature ecosystem. First-class support for all      | Micronaut, Quarkus -- smaller  |
|               | data stores. Declarative caching, transactions.    | ecosystems for polyglot DB     |
| Flyway        | Version-controlled SQL migrations. Runs on         | Liquibase -- XML-heavy,        |
|               | startup, ensuring schema consistency.              | Flyway is simpler for SQL-only |
| Datadog       | Full-stack observability: APM traces, logs,        | Prometheus+Grafana -- requires |
|               | infrastructure metrics in one platform.            | more self-hosting effort       |

---

## Database Selection Criteria

The core question: **Why not just use PostgreSQL for everything?**

| Criterion               | PostgreSQL                | MongoDB                  | DynamoDB                    | Redis              |
|--------------------------|---------------------------|--------------------------|-----------------------------|--------------------|
| Data model               | Structured, relational    | Flexible documents       | Key-value / wide column     | Key-value, sets    |
| Schema evolution         | Migrations required       | Schema-less              | Schema-less                 | Schema-less        |
| Query complexity         | Complex joins, aggregates | Aggregation pipeline     | Single-table, limited       | Simple lookups     |
| Consistency              | Strong (ACID)             | Configurable             | Eventually / strong (opt)   | Single-threaded    |
| Latency (p99)            | ~5-10ms                   | ~5-15ms                  | ~1-5ms                      | ~0.5-1ms           |
| Best for (in this proj)  | Users, products, inventory| Orders, reviews, audits  | Shopping cart                | Cache, counters    |
| Why this DB here?        | Financial accuracy,       | Nested order items,      | User-scoped fast access,    | Sub-ms reads for   |
|                          | referential integrity,    | timeline events,         | no joins needed,            | hot product data.  |
|                          | strong joins              | flexible reviews         | horizontal scaling          | Ephemeral by nature|

---

## Event-Driven Architecture

### Kafka Topic: `order-events`

When an order is created, the `OrderEventProducer` publishes an event:

```json
{
  "orderId": "65a1b2c3d4e5f6...",
  "userId": "user-uuid-here",
  "status": "PENDING",
  "totalAmount": 149.99,
  "itemCount": 3,
  "timestamp": "2025-06-15T14:30:00"
}
```

### Consumer Groups

| Consumer Group       | Consumer Class         | Responsibility                                |
|----------------------|------------------------|-----------------------------------------------|
| `inventory-group`    | `InventoryConsumer`    | Reserve stock in PostgreSQL for each order item|
| `notification-group` | `NotificationConsumer` | Send order confirmation to user                |

### Why Separate Consumer Groups?

Each consumer group maintains its own offset. This means:

1. **Independent processing** -- Inventory can fail without blocking notifications
2. **Independent scaling** -- Add more inventory consumers if stock checks are slow
3. **Replay capability** -- Reset one group's offset to reprocess events without
   affecting the other group

```
                        order-events topic
                    +------+------+------+
  Partitions:       |  P0  |  P1  |  P2  |
                    +---+--+---+--+---+--+
                        |      |      |
          +-------------+      |      +-------------+
          |                    |                     |
  +-------+--------+   +------+--------+   +--------+------+
  | inventory-group|   | inventory-group|   | inventory-grp |
  | consumer-1     |   | consumer-2     |   | consumer-3    |
  +----------------+   +----------------+   +---------------+

  +-------+--------+   +------+--------+   +--------+------+
  | notif-group    |   | notif-group    |   | notif-group   |
  | consumer-1     |   | consumer-2     |   | consumer-3    |
  +----------------+   +----------------+   +---------------+
```

### Error Handling Strategy

The `InventoryConsumer` handles errors gracefully:

- **`InsufficientStockException`** -- Logged as a warning; the order remains
  `PENDING` but the item is flagged as out-of-stock
- **`IllegalArgumentException`** -- Invalid product ID; logged and skipped
- **Order not found** -- Kafka event arrived before MongoDB write replicated;
  logged and skipped (a retry mechanism could be added)

---

## Caching Strategy

### Pattern: Cache-Aside (Lazy Loading)

```
READ PATH:                         WRITE PATH:
  1. Check Redis                     1. Write to PostgreSQL
  2. If hit -> return cached         2. Evict from Redis
  3. If miss -> query PostgreSQL     3. Next read repopulates cache
  4. Store result in Redis
  5. Return to client
```

### Cache Configuration

| Cache Name   | TTL      | Eviction Trigger          | Key Pattern           |
|--------------|----------|---------------------------|-----------------------|
| `products`   | 15 min   | Product create/update     | `products::all`       |
|              |          |                           | `products::{uuid}`    |

### Implementation in Spring

```java
// Read -- automatically cached
@Cacheable(value = "products", key = "#id")
public Product findById(UUID id) { ... }

// Write -- cache evicted
@CacheEvict(value = "products", allEntries = true)
public Product create(ProductDto dto) { ... }
```

The `RedisConfig` bean configures JSON serialization and a 15-minute default TTL
so all cache entries are self-expiring.

---

## Monitoring and Observability

### Three Pillars

```
+------------------+     +------------------+     +------------------+
|     METRICS      |     |      TRACES      |     |       LOGS       |
|                  |     |                  |     |                  |
| /actuator/       |     | Datadog APM      |     | Structured JSON  |
| prometheus       |     | dd-trace-java    |     | via Slf4j/Logback|
|                  |     |                  |     |                  |
| - JVM heap       |     | - Request traces |     | - Order created  |
| - HTTP latency   |     | - DB query spans |     | - Cache miss     |
| - Cache hit/miss |     | - Kafka produce/ |     | - Stock reserved |
| - Kafka lag      |     |   consume spans  |     | - Errors/warns   |
+------------------+     +------------------+     +------------------+
         |                       |                        |
         +--------+    +---------+---------+    +---------+
                  |    |                   |    |
                  v    v                   v    v
              +--------+-------------------+------+
              |         Datadog Dashboard          |
              |  Unified view: metrics + traces +  |
              |  logs correlated by trace ID       |
              +------------------------------------+
```

### Health Endpoints

The Spring Boot Actuator exposes:

| Endpoint                  | What It Checks                              |
|---------------------------|---------------------------------------------|
| `/actuator/health`        | Composite: DB, Mongo, Redis, Kafka, disk    |
| `/actuator/health/db`     | PostgreSQL connection pool                  |
| `/actuator/health/mongo`  | MongoDB ping                                |
| `/actuator/health/redis`  | Redis PING response                         |
| `/actuator/prometheus`    | Prometheus-format metrics scrape endpoint   |

### Key Metrics to Watch

- **`http_server_requests_seconds`** -- API latency by endpoint
- **`spring_data_repository_invocations`** -- Database query counts
- **`cache_gets_total{result=hit|miss}`** -- Redis cache effectiveness
- **`kafka_consumer_records_lag`** -- Consumer group lag (backpressure signal)
- **`hikaricp_connections_active`** -- PostgreSQL connection pool utilization
- **`jvm_memory_used_bytes`** -- JVM heap usage

---

## Interview Talking Points

### "Walk me through the architecture"

> OrderFlow is a polyglot-persistence e-commerce platform. The frontend is a
> React SPA that talks to a Spring Boot REST API. We chose PostgreSQL for
> transactional data like users and inventory because we need ACID guarantees --
> you cannot oversell stock. Orders go to MongoDB because each order is a
> self-contained document with nested items, a timeline of status events, and an
> embedded shipping address -- this maps naturally to a document model and avoids
> multi-table joins on the read path. The shopping cart lives in DynamoDB
> because carts are user-scoped key-value lookups with no join requirements and
> need sub-millisecond reads at scale. Redis sits in front of PostgreSQL as a
> cache-aside layer for product data, which is read-heavy and changes
> infrequently. Kafka decouples order creation from downstream processing:
> inventory reservation and user notifications each run in their own consumer
> group so they can fail, scale, and replay independently.

### "How do you handle consistency across multiple databases?"

> We follow eventual consistency for cross-database operations. When an order
> is created, it is first persisted to MongoDB synchronously. A Kafka event is
> then published. The InventoryConsumer reads that event and reserves stock in
> PostgreSQL inside a `@Transactional` method. If the consumer fails, Kafka
> retains the event and it will be redelivered. The order stays in PENDING
> status until all downstream processing completes. This is not full
> distributed-transaction (2PC) territory, but it is pragmatic: we prioritize
> availability over strict consistency, which is acceptable for an e-commerce
> system where a brief window of eventual consistency is tolerable.

### "Why not just use PostgreSQL for everything?"

> You could, and for many projects that is the right call. The polyglot approach
> here is intentional to demonstrate that different workloads benefit from
> different engines. PostgreSQL excels at relational queries with strong
> consistency, but it is suboptimal for sub-millisecond key-value lookups
> (DynamoDB), flexible nested documents (MongoDB), or in-memory caching (Redis).
> The trade-off is operational complexity -- you now have four databases to
> monitor, back up, and maintain. In a production system, you would only adopt
> this approach if the scale and access-pattern differences justified it.
