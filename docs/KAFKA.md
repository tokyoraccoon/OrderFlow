# Apache Kafka in OrderFlow

## Overview

OrderFlow uses Apache Kafka as its event backbone. Every state change in an order produces an event that downstream services consume asynchronously. This decouples the Order Service from Inventory, Notification, and Analytics concerns.

---

## Topic Configuration

### Primary Topics

| Topic               | Partitions | Replication Factor | Retention | Purpose                          |
|---------------------|------------|--------------------|-----------|----------------------------------|
| `order-events`      | 6          | 3                  | 7 days    | All order lifecycle events       |
| `order-events-dlq`  | 3          | 3                  | 30 days   | Failed messages for reprocessing |
| `inventory-events`  | 6          | 3                  | 7 days    | Stock level changes              |
| `notification-events`| 3         | 3                  | 3 days    | Email/SMS trigger events         |

### Topic Creation (via Kafka Admin API)

```java
@Configuration
public class KafkaTopicConfig {

    @Bean
    public NewTopic orderEventsTopic() {
        return TopicBuilder.name("order-events")
                .partitions(6)
                .replicas(3)
                .config(TopicConfig.RETENTION_MS_CONFIG, String.valueOf(Duration.ofDays(7).toMillis()))
                .config(TopicConfig.MIN_IN_SYNC_REPLICAS_CONFIG, "2")
                .build();
    }

    @Bean
    public NewTopic orderEventsDlqTopic() {
        return TopicBuilder.name("order-events-dlq")
                .partitions(3)
                .replicas(3)
                .config(TopicConfig.RETENTION_MS_CONFIG, String.valueOf(Duration.ofDays(30).toMillis()))
                .build();
    }
}
```

### Why 6 Partitions?

Six partitions allow up to six consumer instances in a single consumer group to process events in parallel. This was chosen based on expected order throughput: roughly 1,000 orders per minute at peak, which six partitions handle comfortably while leaving room to scale.

---

## Producer Code Walkthrough

### OrderEventProducer

```java
@Service
@Slf4j
public class OrderEventProducer {

    private final KafkaTemplate<String, OrderEvent> kafkaTemplate;

    public OrderEventProducer(KafkaTemplate<String, OrderEvent> kafkaTemplate) {
        this.kafkaTemplate = kafkaTemplate;
    }

    /**
     * Publishes an order event to Kafka.
     * The orderId is used as the message key to guarantee ordering
     * for all events belonging to the same order.
     */
    public CompletableFuture<SendResult<String, OrderEvent>> publishOrderEvent(OrderEvent event) {
        String key = event.getOrderId();
        log.info("Publishing event: type={}, orderId={}", event.getEventType(), key);

        return kafkaTemplate.send("order-events", key, event)
                .whenComplete((result, ex) -> {
                    if (ex != null) {
                        log.error("Failed to publish event for order {}: {}", key, ex.getMessage());
                    } else {
                        RecordMetadata metadata = result.getRecordMetadata();
                        log.info("Event published: topic={}, partition={}, offset={}",
                                metadata.topic(), metadata.partition(), metadata.offset());
                    }
                });
    }
}
```

### Producer Configuration

```java
@Configuration
public class KafkaProducerConfig {

    @Value("${spring.kafka.bootstrap-servers}")
    private String bootstrapServers;

    @Bean
    public ProducerFactory<String, OrderEvent> producerFactory() {
        Map<String, Object> config = new HashMap<>();
        config.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers);
        config.put(ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG, StringSerializer.class);
        config.put(ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG, JsonSerializer.class);

        // Durability settings
        config.put(ProducerConfig.ACKS_CONFIG, "all");            // Wait for all ISR replicas
        config.put(ProducerConfig.RETRIES_CONFIG, 3);             // Retry on transient failures
        config.put(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG, true); // Prevent duplicate writes

        // Batching for throughput
        config.put(ProducerConfig.BATCH_SIZE_CONFIG, 16384);      // 16 KB batch
        config.put(ProducerConfig.LINGER_MS_CONFIG, 5);           // Wait up to 5ms for batching

        return new DefaultKafkaProducerFactory<>(config);
    }

    @Bean
    public KafkaTemplate<String, OrderEvent> kafkaTemplate() {
        return new KafkaTemplate<>(producerFactory());
    }
}
```

**Key configuration decisions:**

- `acks=all` ensures the message is written to all in-sync replicas before acknowledging. This prevents data loss at the cost of slightly higher latency.
- `enable.idempotence=true` assigns a producer ID and sequence number to each message, so the broker can deduplicate retries.
- `linger.ms=5` allows the producer to batch messages within a 5ms window, improving throughput without perceptible latency.

---

## Consumer Code Walkthrough

### InventoryConsumer

```java
@Service
@Slf4j
public class InventoryConsumer {

    private final InventoryService inventoryService;

    public InventoryConsumer(InventoryService inventoryService) {
        this.inventoryService = inventoryService;
    }

    @KafkaListener(
        topics = "order-events",
        groupId = "inventory-group",
        containerFactory = "orderEventListenerFactory"
    )
    public void handleOrderEvent(
            @Payload OrderEvent event,
            @Header(KafkaHeaders.RECEIVED_PARTITION) int partition,
            @Header(KafkaHeaders.OFFSET) long offset,
            Acknowledgment ack) {

        log.info("Inventory consumer received: type={}, orderId={}, partition={}, offset={}",
                event.getEventType(), event.getOrderId(), partition, offset);

        try {
            switch (event.getEventType()) {
                case ORDER_CREATED -> inventoryService.reserveStock(event.getOrderId(), event.getItems());
                case ORDER_CANCELLED -> inventoryService.releaseStock(event.getOrderId(), event.getItems());
                case ORDER_COMPLETED -> inventoryService.confirmDeduction(event.getOrderId());
                default -> log.debug("Ignoring event type: {}", event.getEventType());
            }
            ack.acknowledge(); // Manual commit after successful processing
        } catch (InsufficientStockException e) {
            log.warn("Insufficient stock for order {}: {}", event.getOrderId(), e.getMessage());
            ack.acknowledge(); // Acknowledge but publish compensation event
            // Publish ORDER_REJECTED event back to Kafka
        } catch (Exception e) {
            log.error("Failed to process event for order {}: {}", event.getOrderId(), e.getMessage());
            // Do NOT acknowledge - message will be redelivered
            throw e; // Let error handler route to DLQ
        }
    }
}
```

### NotificationConsumer

```java
@Service
@Slf4j
public class NotificationConsumer {

    private final NotificationService notificationService;

    public NotificationConsumer(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @KafkaListener(
        topics = "order-events",
        groupId = "notification-group",
        containerFactory = "orderEventListenerFactory"
    )
    public void handleOrderEvent(@Payload OrderEvent event, Acknowledgment ack) {
        log.info("Notification consumer received: type={}, orderId={}",
                event.getEventType(), event.getOrderId());

        try {
            switch (event.getEventType()) {
                case ORDER_CREATED -> notificationService.sendOrderConfirmation(event);
                case ORDER_SHIPPED -> notificationService.sendShippingNotification(event);
                case ORDER_DELIVERED -> notificationService.sendDeliveryNotification(event);
                case ORDER_CANCELLED -> notificationService.sendCancellationNotification(event);
                default -> log.debug("No notification for event type: {}", event.getEventType());
            }
            ack.acknowledge();
        } catch (Exception e) {
            log.error("Failed to send notification for order {}: {}", event.getOrderId(), e.getMessage());
            throw e;
        }
    }
}
```

### Consumer Configuration

```java
@Configuration
@EnableKafka
public class KafkaConsumerConfig {

    @Value("${spring.kafka.bootstrap-servers}")
    private String bootstrapServers;

    @Bean
    public ConsumerFactory<String, OrderEvent> consumerFactory() {
        Map<String, Object> config = new HashMap<>();
        config.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers);
        config.put(ConsumerConfig.KEY_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class);
        config.put(ConsumerConfig.VALUE_DESERIALIZER_CLASS_CONFIG, JsonDeserializer.class);
        config.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");
        config.put(ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG, false); // Manual commits
        config.put(ConsumerConfig.MAX_POLL_RECORDS_CONFIG, 100);
        config.put(JsonDeserializer.TRUSTED_PACKAGES, "com.orderflow.events");
        return new DefaultKafkaConsumerFactory<>(config);
    }

    @Bean
    public ConcurrentKafkaListenerContainerFactory<String, OrderEvent> orderEventListenerFactory() {
        ConcurrentKafkaListenerContainerFactory<String, OrderEvent> factory =
                new ConcurrentKafkaListenerContainerFactory<>();
        factory.setConsumerFactory(consumerFactory());
        factory.setConcurrency(3); // 3 threads per consumer instance
        factory.getContainerProperties().setAckMode(ContainerProperties.AckMode.MANUAL);
        factory.setCommonErrorHandler(kafkaErrorHandler());
        return factory;
    }
}
```

---

## Consumer Groups

### How Consumer Groups Work in OrderFlow

```
                          +------------------+
                          |  order-events    |
                          |  (6 partitions)  |
                          +------------------+
                          | P0 | P1 | P2 | P3 | P4 | P5 |
                          +----+----+----+----+----+----+
                               |              |
              +----------------+              +----------------+
              |                                                |
   +----------v-----------+                     +--------------v---------+
   |  inventory-group     |                     |  notification-group    |
   +-----------------------+                     +------------------------+
   | Instance A: P0, P1   |                     | Instance A: P0, P1, P2 |
   | Instance B: P2, P3   |                     | Instance B: P3, P4, P5 |
   | Instance C: P4, P5   |                     +------------------------+
   +-----------------------+
```

**Key points:**

- Each consumer group gets its own independent copy of every message.
- `inventory-group` has 3 instances, so each handles 2 partitions.
- `notification-group` has 2 instances, so each handles 3 partitions.
- Both groups process the same events independently. The inventory service reserves stock while the notification service sends emails -- neither blocks the other.
- Kafka tracks the committed offset per group per partition, so each group progresses at its own pace.

### Adding a New Consumer Group

To add a new downstream consumer (for example, an analytics service), simply create a new `@KafkaListener` with a different `groupId`. No changes to the producer or existing consumers are required:

```java
@KafkaListener(topics = "order-events", groupId = "analytics-group")
public void handleOrderEvent(@Payload OrderEvent event, Acknowledgment ack) {
    analyticsService.trackOrderEvent(event);
    ack.acknowledge();
}
```

---

## Dead Letter Queue (DLQ) Pattern

### Error Handler with DLQ Routing

```java
@Bean
public DefaultErrorHandler kafkaErrorHandler() {
    // After 3 retries with exponential backoff, send to DLQ
    DeadLetterPublishingRecoverer recoverer = new DeadLetterPublishingRecoverer(
            kafkaTemplate(),
            (record, ex) -> new TopicPartition("order-events-dlq", record.partition() % 3)
    );

    BackOff backOff = new ExponentialBackOff(1000L, 2.0); // 1s, 2s, 4s
    ((ExponentialBackOff) backOff).setMaxElapsedTime(10000L); // Max 10 seconds total

    DefaultErrorHandler errorHandler = new DefaultErrorHandler(recoverer, backOff);

    // Do NOT retry on deserialization errors -- they will never succeed
    errorHandler.addNotRetryableExceptions(
            DeserializationException.class,
            ClassCastException.class
    );

    return errorHandler;
}
```

### DLQ Processing Service

```java
@Service
@Slf4j
public class DlqProcessor {

    @KafkaListener(topics = "order-events-dlq", groupId = "dlq-processor-group")
    public void processDlqMessage(
            @Payload ConsumerRecord<String, byte[]> record,
            @Header(KafkaHeaders.DLT_EXCEPTION_MESSAGE) String errorMessage,
            @Header(KafkaHeaders.DLT_ORIGINAL_TOPIC) String originalTopic,
            Acknowledgment ack) {

        log.warn("DLQ message: originalTopic={}, key={}, error={}",
                originalTopic, record.key(), errorMessage);

        // Store in database for manual review / reprocessing
        dlqRepository.save(DlqEntry.builder()
                .originalTopic(originalTopic)
                .messageKey(record.key())
                .payload(record.value())
                .errorMessage(errorMessage)
                .timestamp(Instant.now())
                .status(DlqStatus.PENDING)
                .build());

        ack.acknowledge();
    }
}
```

### DLQ Flow

```
Producer --> [order-events] --> Consumer
                                   |
                              (processing fails)
                                   |
                              Retry 1 (1s backoff)
                              Retry 2 (2s backoff)
                              Retry 3 (4s backoff)
                                   |
                              (still failing)
                                   |
                                   v
                          [order-events-dlq] --> DlqProcessor --> Database
                                                                     |
                                                              Manual review
                                                              or automated
                                                              reprocessing
```

---

## Message Ordering Guarantees

### Partition Key Strategy

OrderFlow uses `orderId` as the Kafka message key. This guarantees that all events for a single order land in the same partition and are therefore consumed in order.

```java
// In OrderEventProducer
kafkaTemplate.send("order-events", event.getOrderId(), event);
//                  topic            key (partition key)   value
```

**Why this matters:** An order goes through a lifecycle: CREATED -> PAID -> SHIPPED -> DELIVERED. If these events arrived out of order, the inventory service might try to ship an order that has not been paid for. By keying on `orderId`, Kafka guarantees FIFO ordering within that order's partition.

**Important caveat:** Ordering is only guaranteed within a single partition. Events for different orders on different partitions may interleave. This is acceptable because events for different orders are independent.

### Partition Assignment

```
orderId = "ORD-12345"
partition = murmur2(orderId.getBytes()) % numPartitions
         = murmur2("ORD-12345") % 6
         = 3  (example)
```

All events for `ORD-12345` always go to partition 3.

---

## Kafka Flow Diagram for OrderFlow

```
+------------------+      +------------------+      +-------------------+
|                  |      |                  |      |                   |
|  Order Service   +----->+  order-events    +----->+  Inventory        |
|  (Producer)      |      |  (Kafka Topic)   |      |  Consumer         |
|                  |      |                  |      |  (inventory-group)|
+------------------+      +--------+---------+      +-------------------+
                                   |
                                   +------------>+-------------------+
                                   |             |  Notification     |
                                   |             |  Consumer         |
                                   |             |  (notif-group)    |
                                   |             +-------------------+
                                   |
                                   +------------>+-------------------+
                                                 |  Analytics        |
                                                 |  Consumer         |
                                                 |  (analytics-group)|
                                                 +-------------------+

Error Flow:
+-----------+     retries exhausted     +------------------+     +-------------+
| Consumer  +------------------------->+ order-events-dlq +---->+ DlqProcessor|
| (failure) |                           +------------------+     +------+------+
+-----------+                                                           |
                                                                  +-----v------+
                                                                  |  Database   |
                                                                  |  (review)   |
                                                                  +------------+
```

---

## Common Interview Topics

### 1. In-Sync Replicas (ISR)

The ISR is the set of replicas that are fully caught up with the leader. When a producer sends a message with `acks=all`, the leader waits for all ISR members to acknowledge before responding. If a follower falls behind (exceeds `replica.lag.time.max.ms`), it is removed from the ISR. The `min.insync.replicas` setting (set to 2 in OrderFlow) ensures that at least 2 replicas must be in the ISR for the producer to succeed. This means the cluster can tolerate 1 broker failure without losing data or availability.

### 2. Exactly-Once Semantics (EOS)

Kafka supports exactly-once through two mechanisms:

- **Idempotent producer** (`enable.idempotence=true`): The broker deduplicates retries using the producer ID and sequence number. This gives exactly-once within a single partition.
- **Transactions** (`transactional.id`): For read-process-write patterns, you wrap consume + produce in a transaction. The consumer uses `isolation.level=read_committed` to skip uncommitted messages.

OrderFlow uses idempotent producers but not full transactions, because consumers also perform side effects (database writes, API calls) that cannot participate in Kafka transactions. Instead, OrderFlow achieves effective exactly-once through idempotent consumers (using the orderId as a deduplication key in the database).

### 3. Log Compaction

Compacted topics retain only the latest value for each key. OrderFlow does not use compaction for `order-events` (it uses time-based retention), but compaction would be appropriate for a topic like `order-status` where you only care about the current status of each order, not the full history.

### 4. Consumer Lag

Consumer lag is the difference between the latest offset in a partition and the consumer group's committed offset. High lag means the consumer is falling behind. OrderFlow monitors consumer lag via Datadog and alerts when lag exceeds 10,000 messages for more than 5 minutes.

### 5. Consumer Rebalancing

A rebalance occurs when consumers join or leave a group, or when partitions are added. During a rebalance, all consumers in the group stop processing while partitions are reassigned. Kafka offers three assignment strategies:

- **Range:** Assigns contiguous partitions to each consumer.
- **RoundRobin:** Distributes partitions evenly across consumers.
- **Sticky:** Like RoundRobin but tries to minimize partition movement during rebalances.
- **CooperativeSticky:** Incremental rebalancing -- only the affected partitions stop processing.

OrderFlow uses `CooperativeSticky` to minimize disruption during deployments.

---

## CLI Commands for Debugging

### Topic Management

```bash
# List all topics
kafka-topics.sh --bootstrap-server localhost:9092 --list

# Describe a topic (partitions, replicas, ISR)
kafka-topics.sh --bootstrap-server localhost:9092 --describe --topic order-events

# Create a topic manually
kafka-topics.sh --bootstrap-server localhost:9092 --create \
  --topic order-events --partitions 6 --replication-factor 3

# Alter partition count (can only increase)
kafka-topics.sh --bootstrap-server localhost:9092 --alter \
  --topic order-events --partitions 12
```

### Producing Test Messages

```bash
# Produce a simple test message
kafka-console-producer.sh --bootstrap-server localhost:9092 \
  --topic order-events \
  --property "key.separator=:" \
  --property "parse.key=true"
> ORD-001:{"eventType":"ORDER_CREATED","orderId":"ORD-001","items":[]}

# Produce from a file
kafka-console-producer.sh --bootstrap-server localhost:9092 \
  --topic order-events < test-events.json
```

### Consuming Messages

```bash
# Consume from the beginning
kafka-console-consumer.sh --bootstrap-server localhost:9092 \
  --topic order-events --from-beginning \
  --property print.key=true \
  --property key.separator=" | "

# Consume from a specific partition and offset
kafka-console-consumer.sh --bootstrap-server localhost:9092 \
  --topic order-events --partition 0 --offset 42

# Consume from the DLQ
kafka-console-consumer.sh --bootstrap-server localhost:9092 \
  --topic order-events-dlq --from-beginning \
  --property print.headers=true
```

### Consumer Group Management

```bash
# List all consumer groups
kafka-consumer-groups.sh --bootstrap-server localhost:9092 --list

# Describe a consumer group (see lag per partition)
kafka-consumer-groups.sh --bootstrap-server localhost:9092 \
  --describe --group inventory-group

# Reset offsets to earliest (requires group to be inactive)
kafka-consumer-groups.sh --bootstrap-server localhost:9092 \
  --group inventory-group --topic order-events \
  --reset-offsets --to-earliest --execute

# Reset offsets to a specific timestamp
kafka-consumer-groups.sh --bootstrap-server localhost:9092 \
  --group inventory-group --topic order-events \
  --reset-offsets --to-datetime "2024-01-15T00:00:00.000" --execute
```

---

## application.yml Configuration

```yaml
spring:
  kafka:
    bootstrap-servers: ${KAFKA_BOOTSTRAP_SERVERS:localhost:9092}
    producer:
      acks: all
      retries: 3
      key-serializer: org.apache.kafka.common.serialization.StringSerializer
      value-serializer: org.springframework.kafka.support.serializer.JsonSerializer
      properties:
        enable.idempotence: true
        max.in.flight.requests.per.connection: 5
    consumer:
      auto-offset-reset: earliest
      enable-auto-commit: false
      key-deserializer: org.apache.kafka.common.serialization.StringDeserializer
      value-deserializer: org.springframework.kafka.support.serializer.JsonDeserializer
      properties:
        spring.json.trusted.packages: "com.orderflow.events"
        partition.assignment.strategy: org.apache.kafka.clients.consumer.CooperativeStickyAssignor
    listener:
      ack-mode: manual
      concurrency: 3
```
