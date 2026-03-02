# OrderFlow -- MongoDB Guide

MongoDB is the **document store** in OrderFlow, responsible for data that
benefits from a flexible, nested schema: orders, product reviews, and audit logs.

---

## Table of Contents

1. [Why MongoDB for These Collections?](#why-mongodb-for-these-collections)
2. [Document Design](#document-design)
3. [Embed vs Reference -- Decision Framework](#embed-vs-reference----decision-framework)
4. [Spring Data MongoDB Repositories](#spring-data-mongodb-repositories)
5. [Aggregation Pipeline Examples](#aggregation-pipeline-examples)
6. [Indexing Strategy](#indexing-strategy)
7. [MongoDB vs Relational Comparison](#mongodb-vs-relational-comparison)
8. [Interview Topics](#interview-topics)
9. [Useful mongosh Commands](#useful-mongosh-commands)

---

## Why MongoDB for These Collections?

| Collection    | Why Not PostgreSQL?                                         |
|---------------|-------------------------------------------------------------|
| `orders`      | Each order embeds a variable-length list of items, a        |
|               | shipping address, and a timeline of status events. In a    |
|               | relational model, this requires 3-4 tables with JOINs.    |
|               | MongoDB stores it as a single document, making reads fast. |
| `reviews`     | Reviews are append-only, loosely structured, and do not     |
|               | participate in transactions with products or inventory.    |
| `audit_logs`  | Audit logs have a flexible `details` field (Map of any     |
|               | key/value). A schemaless document store is ideal.          |

---

## Document Design

### `orders` Collection

```json
{
  "_id": "665abc123def456789012345",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "items": [
    {
      "productId": "f1e2d3c4-b5a6-7890-1234-567890abcdef",
      "productName": "Wireless Headphones",
      "price": 79.99,
      "quantity": 2
    },
    {
      "productId": "a9b8c7d6-e5f4-3210-fedc-ba0987654321",
      "productName": "USB-C Cable",
      "price": 12.99,
      "quantity": 3
    }
  ],
  "totalAmount": 198.95,
  "status": "SHIPPED",
  "shippingAddress": {
    "street": "123 Main St",
    "city": "San Francisco",
    "state": "CA",
    "zipCode": "94102",
    "country": "US"
  },
  "timeline": [
    {
      "status": "PENDING",
      "timestamp": "2025-06-15T10:30:00",
      "message": "Order created"
    },
    {
      "status": "CONFIRMED",
      "timestamp": "2025-06-15T10:31:00",
      "message": "Order status updated to CONFIRMED"
    },
    {
      "status": "SHIPPED",
      "timestamp": "2025-06-16T08:00:00",
      "message": "Order status updated to SHIPPED"
    }
  ],
  "createdAt": "2025-06-15T10:30:00",
  "updatedAt": "2025-06-16T08:00:00"
}
```

**Design highlights**:
- Items are **embedded** (not referenced) because they are always read with the order
- Timeline is an **unbounded array** -- each status change appends an event
- ShippingAddress is **embedded** because it is a 1:1 relationship with the order

### `reviews` Collection

```json
{
  "_id": "665def456abc789012345678",
  "productId": "f1e2d3c4-b5a6-7890-1234-567890abcdef",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "rating": 5,
  "comment": "Excellent sound quality, very comfortable for long use.",
  "createdAt": "2025-06-20T14:00:00"
}
```

### `audit_logs` Collection

```json
{
  "_id": "665ghi789jkl012345678901",
  "action": "ORDER_CREATED",
  "entityType": "Order",
  "entityId": "665abc123def456789012345",
  "userId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "details": {
    "totalAmount": "198.95",
    "itemCount": 2,
    "status": "PENDING"
  },
  "timestamp": "2025-06-15T10:30:00"
}
```

---

## Embed vs Reference -- Decision Framework

| Criterion                     | Embed                           | Reference                       |
|-------------------------------|---------------------------------|---------------------------------|
| Data is always read together  | Embed (order + items)           |                                 |
| Data changes independently    |                                 | Reference (user + orders)       |
| One-to-few relationship       | Embed (order + address)         |                                 |
| One-to-many (unbounded)       |                                 | Reference (product + reviews)   |
| Need atomic updates of both   | Embed (within same document)    |                                 |
| Data is shared across docs    |                                 | Reference (product info)        |

### OrderFlow Examples

| Relationship                | Strategy   | Reasoning                                         |
|-----------------------------|------------|---------------------------------------------------|
| Order -> OrderItems         | **Embed**  | Items are never queried outside an order context  |
| Order -> ShippingAddress    | **Embed**  | 1:1 with order, always displayed together          |
| Order -> Timeline events    | **Embed**  | Append-only, always shown with order              |
| Order -> User               | **Reference** (userId string) | Users exist independently, queried separately |
| Review -> Product           | **Reference** (productId string) | Products are in PostgreSQL, cross-DB reference |
| AuditLog -> Entity          | **Reference** (entityId + entityType) | Generic reference to any entity type |

**Key rule**: If you always need the sub-document when loading the parent, embed
it. If the sub-document has its own lifecycle or is shared, reference it.

---

## Spring Data MongoDB Repositories

### OrderDocument Java Model

```java
@Document("orders")
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class OrderDocument {

    @Id
    private String id;

    private String userId;

    @Field
    private List<OrderItem> items;

    private BigDecimal totalAmount;
    private String status;
    private ShippingAddress shippingAddress;
    private List<OrderEvent> timeline;

    @CreatedDate
    private LocalDateTime createdAt;

    @LastModifiedDate
    private LocalDateTime updatedAt;

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class OrderItem {
        private String productId;
        private String productName;
        private BigDecimal price;
        private int quantity;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class ShippingAddress {
        private String street;
        private String city;
        private String state;
        private String zipCode;
        private String country;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class OrderEvent {
        private String status;
        private LocalDateTime timestamp;
        private String message;
    }
}
```

### Repository Interfaces

```java
public interface OrderRepository extends MongoRepository<OrderDocument, String> {
    List<OrderDocument> findByUserId(String userId);
    List<OrderDocument> findByStatus(String status);
    long countByStatus(String status);
    List<OrderDocument> findTop10ByOrderByCreatedAtDesc();
}

public interface ProductReviewRepository extends MongoRepository<ProductReview, String> {
    // Spring Data derives queries from method names
    List<ProductReview> findByProductId(String productId);
    List<ProductReview> findByUserId(String userId);
}

public interface AuditLogRepository extends MongoRepository<AuditLog, String> {
    List<AuditLog> findByEntityTypeAndEntityId(String entityType, String entityId);
    List<AuditLog> findByUserId(String userId);
}
```

**How Spring Data translates method names**:

| Method Name                              | Generated Query                                  |
|------------------------------------------|--------------------------------------------------|
| `findByUserId("abc")`                    | `{ "userId": "abc" }`                            |
| `findByStatus("PENDING")`               | `{ "status": "PENDING" }`                        |
| `countByStatus("SHIPPED")`              | `db.orders.countDocuments({ "status": "SHIPPED" })` |
| `findTop10ByOrderByCreatedAtDesc()`     | `{ } sort: { createdAt: -1 } limit: 10`         |

---

## Aggregation Pipeline Examples

The `AnalyticsService` uses MongoDB's aggregation pipeline via `MongoTemplate`.

### Order Count by Status

```java
public Map<String, Long> getOrderAnalytics() {
    Aggregation aggregation = Aggregation.newAggregation(
            Aggregation.group("status").count().as("count")
    );

    AggregationResults<Document> results = mongoTemplate.aggregate(
            aggregation, "orders", Document.class);

    Map<String, Long> analytics = new HashMap<>();
    for (Document doc : results.getMappedResults()) {
        String status = doc.getString("_id");
        Number count = doc.get("count", Number.class);
        analytics.put(status, count != null ? count.longValue() : 0L);
    }
    return analytics;
}
```

Equivalent `mongosh` pipeline:

```javascript
db.orders.aggregate([
  { $group: { _id: "$status", count: { $sum: 1 } } }
])
// Output: [ { _id: "PENDING", count: 15 }, { _id: "SHIPPED", count: 42 } ]
```

### Total Revenue

```java
private BigDecimal calculateTotalRevenue() {
    Aggregation aggregation = Aggregation.newAggregation(
            Aggregation.group().sum("totalAmount").as("totalRevenue")
    );

    AggregationResults<Document> results = mongoTemplate.aggregate(
            aggregation, "orders", Document.class);

    Document result = results.getUniqueMappedResult();
    if (result != null && result.get("totalRevenue") != null) {
        return BigDecimal.valueOf(result.get("totalRevenue", Number.class).doubleValue());
    }
    return BigDecimal.ZERO;
}
```

### Revenue by Product Category (Advanced Example)

```javascript
// This would unwind the items array, look up the product category,
// and group by category
db.orders.aggregate([
  { $unwind: "$items" },
  { $group: {
      _id: "$items.productName",
      totalRevenue: { $sum: { $multiply: ["$items.price", "$items.quantity"] } },
      totalQuantity: { $sum: "$items.quantity" }
  }},
  { $sort: { totalRevenue: -1 } },
  { $limit: 10 }
])
```

### Monthly Revenue Trend

```javascript
db.orders.aggregate([
  { $group: {
      _id: {
        year: { $year: "$createdAt" },
        month: { $month: "$createdAt" }
      },
      revenue: { $sum: "$totalAmount" },
      orderCount: { $sum: 1 }
  }},
  { $sort: { "_id.year": 1, "_id.month": 1 } }
])
```

### Average Review Rating per Product

```javascript
db.reviews.aggregate([
  { $group: {
      _id: "$productId",
      avgRating: { $avg: "$rating" },
      reviewCount: { $sum: 1 }
  }},
  { $sort: { avgRating: -1 } }
])
```

---

## Indexing Strategy

### Recommended Indexes

```javascript
// orders collection
db.orders.createIndex({ "userId": 1 })            // findByUserId
db.orders.createIndex({ "status": 1 })             // findByStatus, countByStatus
db.orders.createIndex({ "createdAt": -1 })          // findTop10ByOrderByCreatedAtDesc
db.orders.createIndex({ "userId": 1, "status": 1 }) // compound: user's orders by status

// reviews collection
db.reviews.createIndex({ "productId": 1 })          // reviews for a product
db.reviews.createIndex({ "userId": 1 })             // reviews by a user
db.reviews.createIndex({ "productId": 1, "rating": -1 }) // top-rated reviews per product

// audit_logs collection
db.audit_logs.createIndex({ "entityType": 1, "entityId": 1 }) // lookup by entity
db.audit_logs.createIndex({ "userId": 1 })                     // lookup by user
db.audit_logs.createIndex({ "timestamp": -1 })                 // recent audit events
```

### Index Types in MongoDB

| Type           | Use Case                       | Example                            |
|----------------|--------------------------------|------------------------------------|
| Single field   | Equality/range on one field    | `{ userId: 1 }`                   |
| Compound       | Multi-field queries            | `{ userId: 1, status: 1 }`        |
| Multikey       | Array fields (automatic)       | Indexing `items.productId`         |
| Text           | Full-text search               | `{ comment: "text" }` on reviews  |
| TTL            | Auto-delete old documents      | Audit logs older than 90 days     |
| Hashed         | Hash-based sharding            | `{ userId: "hashed" }`            |

---

## MongoDB vs Relational Comparison

| Feature              | MongoDB                          | PostgreSQL                       |
|----------------------|----------------------------------|----------------------------------|
| Data model           | JSON-like documents (BSON)       | Tables with rows and columns     |
| Schema               | Flexible (schema-on-read)        | Rigid (schema-on-write)          |
| Joins                | `$lookup` (expensive)            | Native JOINs (optimized)         |
| Transactions         | Multi-document (since 4.0)       | Full ACID                        |
| Scaling              | Horizontal (sharding)            | Vertical (read replicas)         |
| Query language        | MQL + aggregation pipeline       | SQL                              |
| Best for             | Hierarchical/nested data,        | Relational data, complex joins,  |
|                      | variable schemas, rapid iteration| ACID-critical operations         |
| In OrderFlow         | Orders, reviews, audit logs      | Users, products, inventory       |

---

## Interview Topics

### Sharding

MongoDB distributes data across shards using a **shard key**:

```
              mongos (router)
              /    |    \
           /       |       \
     Shard 1    Shard 2    Shard 3
     (A-H)      (I-P)      (Q-Z)

     Each shard = replica set (primary + secondaries)
```

**Shard key selection matters**:
- High cardinality (many unique values) -- avoids hot spots
- Queries include the shard key -- enables targeted queries vs scatter/gather
- For OrderFlow: `userId` is a good shard key for the orders collection (queries
  are always scoped to a user)

### Replication

```
     Primary
       |
   +---+---+
   |       |
Secondary Secondary
 (sync)    (sync)
```

- **Primary** handles all writes
- **Secondaries** replicate from the primary's oplog (operation log)
- **Read preference** can be configured: primary, secondary, nearest
- **Automatic failover**: if primary goes down, a secondary is elected

### CAP Theorem

| Property     | MongoDB's Position                                        |
|--------------|-----------------------------------------------------------|
| Consistency  | Configurable. Strong with `readConcern: "majority"`       |
| Availability | High -- automatic failover, replica sets                  |
| Partition    | Tolerant -- sharding across nodes, replication            |
| Classification | **CP by default** (prefers consistency over availability during partitions). Can be tuned toward AP with weaker read concerns. |

### BSON (Binary JSON)

MongoDB stores documents in BSON format, which extends JSON with:
- Additional types: `Date`, `ObjectId`, `Decimal128`, `Binary`
- Size-prefixed encoding for fast traversal
- Maximum document size: **16 MB**

### Write Concern

| Level          | Meaning                                            | Durability  |
|----------------|----------------------------------------------------|-------------|
| `w: 0`         | Fire and forget                                    | Lowest      |
| `w: 1`         | Acknowledged by primary                            | Default     |
| `w: "majority"`| Acknowledged by majority of replica set            | High        |
| `j: true`      | Written to journal (on-disk WAL equivalent)        | Highest     |

### Read Concern

| Level          | Meaning                                            |
|----------------|----------------------------------------------------|
| `local`        | Most recent data on the node you read from         |
| `available`    | Same as local but for sharded clusters             |
| `majority`     | Data acknowledged by majority (no rollback risk)   |
| `linearizable` | Reflects all successful majority writes before read|
| `snapshot`     | Consistent point-in-time snapshot                  |

---

## Useful mongosh Commands

```bash
# Connect to the database
docker compose exec mongodb mongosh orderflow

# Or from your host
mongosh "mongodb://localhost:27017/orderflow"
```

Once connected:

```javascript
// Show all collections
show collections

// Count documents
db.orders.countDocuments()
db.reviews.countDocuments()

// Find all orders for a user
db.orders.find({ userId: "a1b2c3d4-e5f6-7890-abcd-ef1234567890" }).pretty()

// Find orders by status
db.orders.find({ status: "PENDING" }).count()

// Find the most recent 5 orders
db.orders.find().sort({ createdAt: -1 }).limit(5).pretty()

// Find orders containing a specific product
db.orders.find({ "items.productId": "f1e2d3c4-b5a6-7890-1234-567890abcdef" })

// Update order status
db.orders.updateOne(
  { _id: ObjectId("665abc123def456789012345") },
  {
    $set: { status: "DELIVERED" },
    $push: {
      timeline: {
        status: "DELIVERED",
        timestamp: new Date(),
        message: "Order delivered"
      }
    }
  }
)

// Show collection stats
db.orders.stats()

// Show indexes
db.orders.getIndexes()

// Explain a query (execution plan)
db.orders.find({ userId: "abc" }).explain("executionStats")

// Delete old audit logs (older than 90 days)
db.audit_logs.deleteMany({
  timestamp: { $lt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) }
})

// Show current operations
db.currentOp()

// Show database size
db.stats()
```

### Data Export/Import

```bash
# Export orders to JSON
docker compose exec mongodb mongoexport \
  --db orderflow --collection orders --out /tmp/orders.json

# Import orders from JSON
docker compose exec mongodb mongoimport \
  --db orderflow --collection orders --file /tmp/orders.json
```
