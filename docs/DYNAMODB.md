# OrderFlow -- DynamoDB Guide

DynamoDB is used in OrderFlow for the **shopping cart**, providing sub-millisecond
key-value lookups for user-scoped session data. In development, DynamoDB is
emulated locally via **LocalStack**.

---

## Table of Contents

1. [Why DynamoDB for Shopping Carts?](#why-dynamodb-for-shopping-carts)
2. [Table Design](#table-design)
3. [Access Patterns and Key Design](#access-patterns-and-key-design)
4. [LocalStack Setup](#localstack-setup)
5. [AWS SDK Enhanced Client (Java)](#aws-sdk-enhanced-client-java)
6. [Spring Configuration](#spring-configuration)
7. [CartRepository Implementation](#cartrepository-implementation)
8. [Capacity Modes](#capacity-modes)
9. [Interview Topics](#interview-topics)
10. [CLI Commands for Debugging](#cli-commands-for-debugging)

---

## Why DynamoDB for Shopping Carts?

| Requirement                    | How DynamoDB Delivers                            |
|--------------------------------|--------------------------------------------------|
| Fast reads per user            | Single-digit ms with partition key = userId      |
| No joins required              | Cart items are self-contained key-value pairs    |
| Per-user data isolation        | Partition key naturally partitions by user        |
| Auto-scaling                   | On-demand mode scales to any traffic level       |
| TTL for abandoned carts        | Native TTL attribute auto-deletes expired items  |
| AWS ecosystem familiarity      | Demonstrates AWS SDK and DynamoDB skills          |

**Why not Redis?** Redis could also serve carts, but DynamoDB provides durable
persistence without configuring AOF/RDB. It also demonstrates a different
technology, which is valuable for portfolio purposes and interview discussions.

**Why not PostgreSQL?** Cart operations are simple key-value CRUD with no joins
or transactions across tables. PostgreSQL would work but would be overkill for
this access pattern.

---

## Table Design

### Table: `shopping-cart`

```
+--------------------------------------------------------------+
|  Table: shopping-cart                                         |
|--------------------------------------------------------------|
|  Partition Key (PK): userId    (String)                      |
|  Sort Key (SK):      itemId    (String)                      |
|--------------------------------------------------------------|
|                                                              |
|  userId          | itemId           | productId | productName| price  | qty | addedAt              |
|------------------|------------------|-----------|------------|--------|-----|----------------------|
|  user-abc-123    | item-001-uuid    | prod-x    | Headphones | 79.99  | 2   | 2025-06-15T10:30:00Z |
|  user-abc-123    | item-002-uuid    | prod-y    | USB Cable  | 12.99  | 1   | 2025-06-15T10:31:00Z |
|  user-def-456    | item-003-uuid    | prod-x    | Headphones | 79.99  | 1   | 2025-06-15T11:00:00Z |
|                                                              |
+--------------------------------------------------------------+
```

### Key Schema

| Key Type        | Attribute | Type   | Purpose                                    |
|-----------------|-----------|--------|--------------------------------------------|
| Partition Key   | `userId`  | String | Groups all cart items for one user          |
| Sort Key        | `itemId`  | String | Uniquely identifies each item in the cart   |

### Why This Key Design?

1. **Partition Key = userId**: All of a user's cart items are stored on the same
   partition. A single `Query` with `PK = userId` retrieves the entire cart in
   one request.

2. **Sort Key = itemId**: Allows multiple items per user. The combination of
   `(userId, itemId)` uniquely identifies each cart entry.

3. **No GSI needed**: The only access pattern is "get all items for a user" or
   "get/update/delete a specific item by userId + itemId". Both are served by
   the primary key.

---

## Access Patterns and Key Design

| Access Pattern                   | DynamoDB Operation            | Key Used                  |
|----------------------------------|-------------------------------|---------------------------|
| Get all cart items for a user    | `Query(PK = userId)`          | Partition key only        |
| Add item to cart                 | `PutItem(PK, SK, attributes)` | Partition key + sort key  |
| Update item quantity             | `GetItem + UpdateItem`        | Partition key + sort key  |
| Remove item from cart            | `DeleteItem(PK, SK)`          | Partition key + sort key  |
| Delete entire cart (after order) | `Query + BatchDeleteItem`     | Partition key, then each SK|

### Potential GSI (Global Secondary Index) Additions

If new access patterns emerge, GSIs can be added:

| GSI Name           | PK           | SK        | Use Case                          |
|--------------------|--------------|-----------|-----------------------------------|
| `product-index`    | `productId`  | `userId`  | "Which users have product X in cart?" |
| `added-at-index`   | `userId`     | `addedAt` | "User's cart items sorted by date"    |

In the current implementation, no GSIs are needed -- the primary key serves all
access patterns.

---

## LocalStack Setup

### Docker Compose Configuration

```yaml
localstack:
  image: localstack/localstack:3
  container_name: orderflow-localstack
  ports:
    - "${LOCALSTACK_PORT:-4566}:4566"
  environment:
    - SERVICES=dynamodb
    - DEBUG=${LOCALSTACK_DEBUG:-0}
    - AWS_DEFAULT_REGION=${AWS_REGION:-us-east-1}
```

### Table Initialization Script

The `scripts/init-localstack.sh` creates the DynamoDB table on startup:

```bash
#!/bin/bash
ENDPOINT=${1:-http://localhost:4566}

aws --endpoint-url=$ENDPOINT dynamodb create-table \
  --table-name shopping-cart \
  --attribute-definitions \
    AttributeName=userId,AttributeType=S \
    AttributeName=itemId,AttributeType=S \
  --key-schema \
    AttributeName=userId,KeyType=HASH \
    AttributeName=itemId,KeyType=RANGE \
  --billing-mode PAY_PER_REQUEST \
  --region us-east-1
```

**Key parameters explained**:
- `AttributeType=S`: String type (S = String, N = Number, B = Binary)
- `KeyType=HASH`: Partition key
- `KeyType=RANGE`: Sort key
- `billing-mode PAY_PER_REQUEST`: On-demand capacity (no provisioning needed)

---

## AWS SDK Enhanced Client (Java)

### DynamoDB Configuration

```java
@Configuration
public class DynamoDbConfig {

    @Value("${orderflow.dynamodb.endpoint}")
    private String endpoint;

    @Value("${orderflow.dynamodb.region}")
    private String region;

    @Bean
    public DynamoDbClient dynamoDbClient() {
        return DynamoDbClient.builder()
                .endpointOverride(URI.create(endpoint))
                .region(Region.of(region))
                .credentialsProvider(StaticCredentialsProvider.create(
                        AwsBasicCredentials.create("localstack", "localstack")))
                .build();
    }

    @Bean
    public DynamoDbEnhancedClient dynamoDbEnhancedClient(DynamoDbClient dynamoDbClient) {
        return DynamoDbEnhancedClient.builder()
                .dynamoDbClient(dynamoDbClient)
                .build();
    }
}
```

**Two client layers**:
- **`DynamoDbClient`** -- Low-level client for raw DynamoDB API calls
- **`DynamoDbEnhancedClient`** -- High-level client with Java object mapping
  (similar to JPA but for DynamoDB). Uses `@DynamoDbBean` annotations.

### CartItem Bean (Enhanced Client Mapping)

```java
@DynamoDbBean
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class CartItem {

    private String userId;
    private String itemId;
    private String productId;
    private String productName;
    private BigDecimal price;
    private int quantity;
    private String addedAt;

    @DynamoDbPartitionKey
    public String getUserId() {
        return userId;
    }

    @DynamoDbSortKey
    public String getItemId() {
        return itemId;
    }
}
```

**Important**: The `@DynamoDbPartitionKey` and `@DynamoDbSortKey` annotations
go on the **getter methods**, not the fields. This is a common gotcha with the
Enhanced Client.

---

## CartRepository Implementation

```java
@Repository
@RequiredArgsConstructor
@Slf4j
public class CartRepository {
    private final DynamoDbEnhancedClient dynamoDbEnhancedClient;
    private static final String TABLE_NAME = "shopping-cart";

    private DynamoDbTable<CartItem> getTable() {
        return dynamoDbEnhancedClient.table(
            TABLE_NAME, TableSchema.fromBean(CartItem.class));
    }

    // GET all cart items for a user (Query on partition key)
    public List<CartItem> getCartItems(String userId) {
        QueryConditional queryConditional = QueryConditional
            .keyEqualTo(Key.builder().partitionValue(userId).build());
        return getTable().query(queryConditional)
            .items().stream().collect(Collectors.toList());
    }

    // ADD item (PutItem -- overwrites if PK+SK already exists)
    public void addItem(CartItem item) {
        getTable().putItem(item);
    }

    // UPDATE quantity (GetItem + UpdateItem)
    public void updateItemQuantity(String userId, String itemId, int quantity) {
        CartItem item = getTable().getItem(
            Key.builder().partitionValue(userId).sortValue(itemId).build());
        if (item != null) {
            item.setQuantity(quantity);
            getTable().updateItem(item);
        }
    }

    // REMOVE item (DeleteItem)
    public void removeItem(String userId, String itemId) {
        getTable().deleteItem(
            Key.builder().partitionValue(userId).sortValue(itemId).build());
    }
}
```

### How the Enhanced Client Maps Operations

| Repository Method     | DynamoDB API Call          | Key Used             |
|-----------------------|----------------------------|----------------------|
| `getCartItems(uid)`   | `Query(PK = uid)`          | Partition key only   |
| `addItem(item)`       | `PutItem`                  | PK + SK from bean    |
| `updateItemQuantity()`| `GetItem` + `UpdateItem`   | PK + SK              |
| `removeItem(uid, iid)`| `DeleteItem(PK, SK)`       | PK + SK              |

---

## Spring Configuration

In `application.yml`:

```yaml
orderflow:
  dynamodb:
    endpoint: http://localstack:4566
    region: us-east-1
```

Environment variables in `docker-compose.yml`:

```yaml
backend:
  environment:
    - AWS_ENDPOINT_URL=http://localstack:4566
    - AWS_ACCESS_KEY_ID=test
    - AWS_SECRET_ACCESS_KEY=test
    - AWS_REGION=us-east-1
```

For LocalStack, credentials can be any non-empty string. In production, you
would use IAM roles instead of static credentials.

---

## Capacity Modes

| Mode                | Pricing                  | Best For                          |
|---------------------|--------------------------|-----------------------------------|
| **On-Demand**       | Pay per request          | Unpredictable traffic, dev/test   |
| **Provisioned**     | Pay per RCU/WCU per hour | Predictable, steady traffic       |

### On-Demand (Used in OrderFlow)

```bash
# Table created with on-demand billing
--billing-mode PAY_PER_REQUEST
```

- No capacity planning needed
- Auto-scales instantly to handle spikes
- More expensive per-request than provisioned at steady-state
- Ideal for development and bursty workloads

### Provisioned (Production Recommendation)

```bash
aws dynamodb create-table \
  --billing-mode PROVISIONED \
  --provisioned-throughput ReadCapacityUnits=100,WriteCapacityUnits=50
```

- **RCU** (Read Capacity Unit): 1 strongly consistent read of up to 4 KB/s
- **WCU** (Write Capacity Unit): 1 write of up to 1 KB/s
- Enable **Auto Scaling** to adjust RCU/WCU based on utilization
- Cheaper at steady-state traffic

### Capacity Calculation Example

For a cart service handling 500 reads/sec and 100 writes/sec:
- Items average 500 bytes each
- Reads: 500 reads/sec * (500B / 4KB) = 500 * 0.125 = ~63 RCUs (strongly consistent)
- Writes: 100 writes/sec * (500B / 1KB) = 100 * 0.5 = 50 WCUs
- Add 20% headroom: ~76 RCUs, 60 WCUs

---

## Interview Topics

### Partition Key Design and Hot Partitions

**What is a hot partition?**
A partition that receives disproportionately more traffic than others, causing
throttling even when overall table capacity is sufficient.

**How to avoid hot partitions**:
- Choose a high-cardinality partition key (userId is good -- millions of unique values)
- Avoid low-cardinality keys (status = "ACTIVE" would put all active carts on one partition)
- Use write sharding for known hot keys: append a random suffix (`userId#1`, `userId#2`)

**OrderFlow's design**: `userId` as partition key ensures even distribution --
each user's cart is isolated on its own partition segment.

### Consistent Reads vs Eventually Consistent Reads

| Type                    | Latency | Cost    | Guarantee                              |
|-------------------------|---------|---------|----------------------------------------|
| Eventually Consistent   | ~1-2ms  | 1x      | May not reflect writes from last ~1s   |
| Strongly Consistent     | ~2-5ms  | 2x RCU  | Reflects all writes up to the moment   |

```java
// Eventually consistent (default)
getTable().getItem(key);

// Strongly consistent
GetItemEnhancedRequest request = GetItemEnhancedRequest.builder()
    .consistentRead(true)
    .key(key)
    .build();
getTable().getItem(request);
```

For shopping carts, eventually consistent reads are acceptable -- a 1-second
delay in seeing a newly added item is not a problem.

### DynamoDB Streams

DynamoDB Streams capture item-level changes (INSERT, MODIFY, REMOVE) as an
ordered stream of change events. Use cases:

- **Trigger Lambda functions** when cart items change
- **Replicate data** to another table or service
- **Build materialized views** (e.g., "items added in last hour")

```
  shopping-cart table
       |
       | (change event)
       v
  DynamoDB Stream
       |
       +---> Lambda: send "items in cart" reminder email
       +---> Lambda: update analytics dashboard
       +---> Lambda: replicate to Elasticsearch for search
```

### TTL (Time-to-Live)

DynamoDB can automatically delete expired items:

```bash
# Enable TTL on a timestamp attribute
aws --endpoint-url=http://localhost:4566 dynamodb update-time-to-live \
  --table-name shopping-cart \
  --time-to-live-specification "Enabled=true, AttributeName=expiresAt"
```

For shopping carts, you could add an `expiresAt` attribute set to 7 days after
the last update. Abandoned carts are automatically cleaned up without a
background job.

```java
// When adding/updating a cart item, set TTL
item.setExpiresAt(Instant.now().plus(7, ChronoUnit.DAYS).getEpochSecond());
```

TTL deletes happen within 48 hours of expiration (not instant) and do not
consume WCUs.

### Single-Table Design

In production DynamoDB, a common pattern is **single-table design** -- putting
multiple entity types in one table using composite keys:

```
PK                  | SK                  | Type    | Data...
USER#abc123         | PROFILE             | User    | name, email
USER#abc123         | CART#item001        | Cart    | productId, qty
USER#abc123         | ORDER#ord001        | Order   | status, total
PRODUCT#xyz789      | METADATA            | Product | name, price
PRODUCT#xyz789      | REVIEW#rev001       | Review  | rating, comment
```

OrderFlow uses a **separate table** for carts to keep the design simple and
approachable. Single-table design optimizes for cost and performance at scale
but adds complexity.

### DynamoDB vs Other NoSQL

| Feature            | DynamoDB              | MongoDB               | Redis               |
|--------------------|-----------------------|-----------------------|---------------------|
| Data model         | Key-value / wide col  | Documents (BSON)      | Key-value + structs |
| Hosting            | Managed (AWS only)    | Self-hosted or Atlas  | Self-hosted or cloud|
| Scaling            | Automatic partitioning| Manual sharding       | Cluster mode        |
| Query flexibility  | Limited (PK/SK only)  | Rich (MQL, agg)      | Commands per type   |
| Consistency        | Configurable per-read | Configurable          | Single-threaded     |
| Max item size      | 400 KB                | 16 MB                 | 512 MB (value)      |
| Best for           | Predictable access    | Flexible documents    | Speed, caching      |

---

## CLI Commands for Debugging

### Using AWS CLI with LocalStack

All commands require `--endpoint-url=http://localhost:4566` to target LocalStack
instead of real AWS.

```bash
# List all tables
aws --endpoint-url=http://localhost:4566 dynamodb list-tables

# Describe the shopping-cart table
aws --endpoint-url=http://localhost:4566 dynamodb describe-table \
  --table-name shopping-cart

# Scan all items (development only -- never scan in production)
aws --endpoint-url=http://localhost:4566 dynamodb scan \
  --table-name shopping-cart

# Query items for a specific user
aws --endpoint-url=http://localhost:4566 dynamodb query \
  --table-name shopping-cart \
  --key-condition-expression "userId = :uid" \
  --expression-attribute-values '{":uid": {"S": "user-abc-123"}}'

# Put a test item
aws --endpoint-url=http://localhost:4566 dynamodb put-item \
  --table-name shopping-cart \
  --item '{
    "userId": {"S": "test-user"},
    "itemId": {"S": "test-item-001"},
    "productId": {"S": "prod-001"},
    "productName": {"S": "Test Product"},
    "price": {"N": "29.99"},
    "quantity": {"N": "1"},
    "addedAt": {"S": "2025-06-15T10:00:00Z"}
  }'

# Delete a specific item
aws --endpoint-url=http://localhost:4566 dynamodb delete-item \
  --table-name shopping-cart \
  --key '{
    "userId": {"S": "test-user"},
    "itemId": {"S": "test-item-001"}
  }'

# Get item count
aws --endpoint-url=http://localhost:4566 dynamodb scan \
  --table-name shopping-cart \
  --select COUNT

# Delete and recreate table (full reset)
aws --endpoint-url=http://localhost:4566 dynamodb delete-table \
  --table-name shopping-cart

bash scripts/init-localstack.sh http://localhost:4566
```

### Useful Aliases

Add to your `.bashrc` or `.zshrc`:

```bash
alias awslocal='aws --endpoint-url=http://localhost:4566'

# Then use:
awslocal dynamodb list-tables
awslocal dynamodb scan --table-name shopping-cart
```
