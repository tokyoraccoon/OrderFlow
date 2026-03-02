# OrderFlow -- PostgreSQL Guide

PostgreSQL is the **primary relational datastore** in OrderFlow, responsible for
data that requires ACID guarantees: users, products, and inventory.

---

## Table of Contents

1. [Schema Design](#schema-design)
2. [ER Diagram](#er-diagram)
3. [Flyway Migration Strategy](#flyway-migration-strategy)
4. [JPA Entity Mappings](#jpa-entity-mappings)
5. [Transaction Management](#transaction-management)
6. [Indexing Strategy](#indexing-strategy)
7. [Connection Pooling (HikariCP)](#connection-pooling-hikaricp)
8. [Query Optimization Tips](#query-optimization-tips)
9. [Interview Topics](#interview-topics)
10. [Useful psql Commands](#useful-psql-commands)

---

## Schema Design

OrderFlow uses three PostgreSQL tables:

### `users`

| Column        | Type                  | Constraints                    |
|---------------|-----------------------|--------------------------------|
| id            | UUID                  | PK, DEFAULT gen_random_uuid()  |
| email         | VARCHAR(255)          | NOT NULL, UNIQUE               |
| username      | VARCHAR(100)          | NOT NULL, UNIQUE               |
| password_hash | VARCHAR(255)          | NOT NULL                       |
| first_name    | VARCHAR(100)          |                                |
| last_name     | VARCHAR(100)          |                                |
| role          | VARCHAR(20)           | NOT NULL, DEFAULT 'USER'       |
| created_at    | TIMESTAMP             | NOT NULL, DEFAULT NOW()        |
| updated_at    | TIMESTAMP             | NOT NULL, DEFAULT NOW()        |

### `products`

| Column      | Type                  | Constraints                      |
|-------------|-----------------------|----------------------------------|
| id          | UUID                  | PK, DEFAULT gen_random_uuid()    |
| name        | VARCHAR(255)          | NOT NULL                         |
| description | TEXT                  |                                  |
| price       | DECIMAL(10,2)         | NOT NULL                         |
| category    | VARCHAR(100)          |                                  |
| image_url   | VARCHAR(500)          |                                  |
| created_at  | TIMESTAMP             | NOT NULL, DEFAULT NOW()          |
| updated_at  | TIMESTAMP             | NOT NULL, DEFAULT NOW()          |

### `inventory`

| Column      | Type                  | Constraints                       |
|-------------|-----------------------|-----------------------------------|
| id          | UUID                  | PK, DEFAULT gen_random_uuid()     |
| product_id  | UUID                  | NOT NULL, UNIQUE, FK -> products   |
| quantity    | INTEGER               | NOT NULL, DEFAULT 0               |
| reserved    | INTEGER               | NOT NULL, DEFAULT 0               |
| updated_at  | TIMESTAMP             | NOT NULL, DEFAULT NOW()           |

---

## ER Diagram

```
+-------------------+          +-------------------+          +-------------------+
|      users        |          |     products      |          |    inventory      |
+-------------------+          +-------------------+          +-------------------+
| PK  id       UUID |          | PK  id       UUID |<---------| PK  id       UUID |
|     email    VCHAR |          |     name     VCHAR |     1:1  | FK  product_id   |
|     username VCHAR |          |     desc     TEXT  |          |     quantity INT  |
|     password VCHAR |          |     price    DEC   |          |     reserved INT  |
|     first_nm VCHAR |          |     category VCHAR |          |     updated_at TS |
|     last_nm  VCHAR |          |     image_url VCHAR|          +-------------------+
|     role     VCHAR |          |     created_at TS  |
|     created  TS    |          |     updated_at TS  |
|     updated  TS    |          +-------------------+
+-------------------+

Relationships:
  products.id  <---1:1--->  inventory.product_id (UNIQUE FK)
  users -- no direct FK to products/inventory (orders live in MongoDB)
```

**Design note**: There is no `orders` table in PostgreSQL. Orders are stored in
MongoDB as documents because each order contains nested items, a shipping
address, and a timeline -- a natural fit for the document model. The `userId`
stored in MongoDB orders is a string reference to the PostgreSQL `users.id` UUID.

---

## Flyway Migration Strategy

### File Naming Convention

```
V{version}__{description}.sql

Examples:
  V1__create_users_table.sql
  V2__create_products_table.sql
  V3__create_inventory_table.sql
  V4__add_phone_to_users.sql         (future)
  V5__create_payment_methods.sql      (future)
```

**Rules**:
- Version numbers are sequential integers
- Double underscore `__` separates version from description
- Description uses snake_case
- Each migration is a forward-only script (no rollback files by default)
- Flyway checksums prevent tampering with already-applied migrations

### Configuration in `application.yml`

```yaml
spring:
  flyway:
    enabled: true
    locations: classpath:db/migration
  jpa:
    hibernate:
      ddl-auto: validate   # Hibernate validates schema, Flyway manages it
```

**Critical**: `ddl-auto` is set to `validate`, not `update` or `create-drop`.
Flyway owns schema changes. Hibernate only validates that JPA entities match
the current schema. This prevents accidental schema drift in production.

### Migration Examples

**V1__create_users_table.sql**:

```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    username VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    role VARCHAR(20) NOT NULL DEFAULT 'USER',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_email ON users(email);
```

**V3__create_inventory_table.sql**:

```sql
CREATE TABLE inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL UNIQUE REFERENCES products(id),
    quantity INTEGER NOT NULL DEFAULT 0,
    reserved INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_inventory_product ON inventory(product_id);
```

---

## JPA Entity Mappings

### User Entity

```java
@Entity
@Table(name = "users")
@EntityListeners(AuditingEntityListener.class)
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(nullable = false, unique = true)
    private String username;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Column(name = "first_name")
    private String firstName;

    @Column(name = "last_name")
    private String lastName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Role role;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public enum Role { USER, ADMIN }
}
```

### Inventory Entity (with Lazy OneToOne)

```java
@Entity
@Table(name = "inventory")
@EntityListeners(AuditingEntityListener.class)
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class Inventory {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id", nullable = false, unique = true)
    private Product product;

    @Column(nullable = false)
    private int quantity;

    @Builder.Default
    @Column(nullable = false)
    private int reserved = 0;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
```

**Key JPA annotations explained**:

| Annotation                     | Purpose                                              |
|--------------------------------|------------------------------------------------------|
| `@GeneratedValue(UUID)`        | Database generates UUID via `gen_random_uuid()`      |
| `@OneToOne(fetch = LAZY)`      | Avoids N+1 queries -- product loaded only when needed|
| `@JoinColumn(unique = true)`   | Enforces 1:1 at the database level                   |
| `@CreatedDate / @LastModified` | Spring Data JPA auditing fills timestamps            |
| `@Enumerated(EnumType.STRING)` | Stores enum as 'USER'/'ADMIN', not 0/1               |
| `@Builder.Default`             | Lombok sets `reserved = 0` even when using builder   |

### Spring Data JPA Repositories

```java
public interface ProductRepository extends JpaRepository<Product, UUID> {
    List<Product> findByCategory(String category);
    List<Product> findByNameContainingIgnoreCase(String name);
}

public interface InventoryRepository extends JpaRepository<Inventory, UUID> {
    Optional<Inventory> findByProductId(UUID productId);
    Optional<Inventory> findByProduct(Product product);
}
```

Spring Data generates SQL automatically from method names:

- `findByCategory("Electronics")` -> `SELECT * FROM products WHERE category = 'Electronics'`
- `findByNameContainingIgnoreCase("phone")` -> `SELECT * FROM products WHERE LOWER(name) LIKE LOWER('%phone%')`

---

## Transaction Management

### `@Transactional` in Practice

The `InventoryService.reserveStock()` method demonstrates transactional stock management:

```java
@Transactional
public void reserveStock(UUID productId, int quantity) {
    Inventory inventory = inventoryRepository.findByProductId(productId)
            .orElseThrow(() -> new ResourceNotFoundException("..."));

    int available = inventory.getQuantity() - inventory.getReserved();
    if (available < quantity) {
        throw new InsufficientStockException("...");
    }

    inventory.setReserved(inventory.getReserved() + quantity);
    inventoryRepository.save(inventory);
}
```

**What `@Transactional` guarantees here**:

1. The `SELECT` and `UPDATE` run within a single database transaction
2. If `InsufficientStockException` is thrown, the transaction rolls back
3. No partial updates -- either stock is fully reserved or nothing changes
4. Default isolation level is `READ_COMMITTED` (PostgreSQL default)

### Product Creation (Cross-Table Transaction)

```java
@Transactional
@CacheEvict(value = "products", allEntries = true)
public Product create(ProductDto dto) {
    Product product = productRepository.save(product);

    Inventory inventory = Inventory.builder()
            .product(product)
            .quantity(dto.getInitialStock() != null ? dto.getInitialStock() : 0)
            .reserved(0)
            .build();
    inventoryRepository.save(inventory);

    return product;
}
```

Both the `products` INSERT and the `inventory` INSERT happen in one transaction.
If the inventory insert fails, the product insert rolls back too.

---

## Indexing Strategy

### Current Indexes

| Table     | Index Name              | Column(s)    | Type     | Rationale                         |
|-----------|-------------------------|--------------|----------|-----------------------------------|
| users     | users_pkey              | id           | PK (B-tree) | Primary key lookup              |
| users     | users_email_key         | email        | UNIQUE   | Login by email                    |
| users     | users_username_key      | username     | UNIQUE   | Username uniqueness               |
| users     | idx_users_email         | email        | B-tree   | Fast email lookups                |
| products  | products_pkey           | id           | PK (B-tree) | Primary key lookup              |
| products  | idx_products_category   | category     | B-tree   | Filter by category                |
| products  | idx_products_name       | name         | B-tree   | Search by name                    |
| inventory | inventory_pkey          | id           | PK (B-tree) | Primary key lookup              |
| inventory | inventory_product_id_key| product_id   | UNIQUE   | 1:1 constraint + fast lookup      |
| inventory | idx_inventory_product   | product_id   | B-tree   | Join with products table          |

### When to Add More Indexes

Consider adding indexes when:
- A column appears in `WHERE`, `JOIN ON`, or `ORDER BY` frequently
- Query EXPLAIN shows sequential scans on large tables
- Response times degrade as data grows

**Trade-off**: Each index speeds up reads but slows down writes (INSERT/UPDATE
must update the index). For write-heavy tables, be selective.

---

## Connection Pooling (HikariCP)

Spring Boot uses HikariCP by default. The connection pool is configured in
`application.yml` via Spring's datasource properties:

```yaml
spring:
  datasource:
    url: jdbc:postgresql://postgres:5432/orderflow
    username: orderflow
    password: orderflow
    driver-class-name: org.postgresql.Driver
    # HikariCP defaults (can be overridden):
    # hikari:
    #   maximum-pool-size: 10
    #   minimum-idle: 5
    #   idle-timeout: 300000       # 5 minutes
    #   connection-timeout: 30000  # 30 seconds
    #   max-lifetime: 1800000      # 30 minutes
```

**Key HikariCP concepts**:

| Property            | Default | Meaning                                          |
|---------------------|---------|--------------------------------------------------|
| maximum-pool-size   | 10      | Max connections to PostgreSQL                    |
| minimum-idle        | 10      | Minimum idle connections kept open               |
| idle-timeout        | 600000  | Close idle connections after 10 min              |
| connection-timeout  | 30000   | Wait 30s for a connection before throwing        |
| max-lifetime        | 1800000 | Retire connections after 30 min                  |

**Sizing rule of thumb**: `pool_size = (core_count * 2) + disk_spindles`.
For a typical 4-core server: `(4 * 2) + 1 = 9 ~ 10 connections`.

---

## Query Optimization Tips

### 1. Use EXPLAIN ANALYZE

```sql
EXPLAIN ANALYZE SELECT * FROM products WHERE category = 'Electronics';
```

Look for:
- **Seq Scan** on large tables -> needs an index
- **Index Scan** or **Index Only Scan** -> good, using the index
- **Nested Loop** vs **Hash Join** -> understand join strategies

### 2. Avoid SELECT *

```sql
-- Bad: fetches all columns including large TEXT fields
SELECT * FROM products;

-- Better: fetch only what you need
SELECT id, name, price, category FROM products;
```

### 3. Use Pagination

```sql
-- Offset-based (simple, but slow for large offsets)
SELECT * FROM products ORDER BY created_at DESC LIMIT 20 OFFSET 100;

-- Keyset pagination (fast, cursor-based)
SELECT * FROM products
WHERE created_at < '2025-01-15T00:00:00'
ORDER BY created_at DESC
LIMIT 20;
```

### 4. Batch Inserts

```java
// Spring Data JPA saveAll() batches the inserts
productRepository.saveAll(listOfProducts);
```

Enable batching in `application.yml`:

```yaml
spring:
  jpa:
    properties:
      hibernate:
        jdbc.batch_size: 50
        order_inserts: true
        order_updates: true
```

---

## Interview Topics

### ACID Properties

| Property    | Meaning                                              | OrderFlow Example                                |
|-------------|------------------------------------------------------|--------------------------------------------------|
| Atomicity   | All operations in a transaction succeed or all fail  | `reserveStock()` -- read + update in one tx      |
| Consistency | Database moves from one valid state to another       | UNIQUE constraints on email, foreign keys        |
| Isolation   | Concurrent transactions do not interfere             | Two users reserving stock see consistent inventory|
| Durability  | Committed data survives crashes                      | PostgreSQL WAL ensures writes are durable        |

### Isolation Levels (PostgreSQL supports all four)

| Level             | Dirty Read | Non-Repeatable Read | Phantom Read | PostgreSQL Default |
|-------------------|------------|---------------------|--------------|--------------------|
| READ UNCOMMITTED  | Possible   | Possible            | Possible     | No                 |
| READ COMMITTED    | No         | Possible            | Possible     | **Yes (default)**  |
| REPEATABLE READ   | No         | No                  | No*          | No                 |
| SERIALIZABLE      | No         | No                  | No           | No                 |

*PostgreSQL's REPEATABLE READ actually prevents phantom reads too, unlike the
SQL standard minimum. It uses MVCC (Multi-Version Concurrency Control) to
provide a snapshot of the database at the start of the transaction.

### MVCC (Multi-Version Concurrency Control)

PostgreSQL does not use read locks. Instead:

1. Each row version has `xmin` (transaction that created it) and `xmax`
   (transaction that deleted/updated it)
2. Readers see a **snapshot** of the database at their transaction's start time
3. Writers create a **new version** of the row, leaving the old version for
   concurrent readers
4. **Readers never block writers. Writers never block readers.**

This is why PostgreSQL outperforms traditional lock-based databases for
mixed read/write workloads.

### WAL (Write-Ahead Logging)

1. Before data is written to the actual table files, it is written to the WAL
2. The WAL is an append-only log on disk -- very fast sequential writes
3. On crash recovery, PostgreSQL replays the WAL to restore committed transactions
4. WAL is also used for streaming replication to read replicas

### VACUUM

PostgreSQL's MVCC creates dead tuples (old row versions). VACUUM reclaims this
space:

- **VACUUM** -- marks dead tuples as reusable (does not return space to OS)
- **VACUUM FULL** -- rewrites the entire table, returning space to OS (locks table)
- **autovacuum** -- background process that runs VACUUM automatically

```sql
-- Check dead tuples
SELECT relname, n_dead_tup, last_vacuum, last_autovacuum
FROM pg_stat_user_tables
ORDER BY n_dead_tup DESC;
```

### N+1 Problem

```java
// BAD: fetches inventory, then issues N separate queries for each product
List<Inventory> items = inventoryRepository.findAll();
items.forEach(i -> System.out.println(i.getProduct().getName()));

// FIX: use JOIN FETCH in a custom query
@Query("SELECT i FROM Inventory i JOIN FETCH i.product")
List<Inventory> findAllWithProducts();
```

In OrderFlow, the `@OneToOne(fetch = FetchType.LAZY)` annotation prevents eager
loading. When you *do* need the product, use `JOIN FETCH` or a DTO projection.

---

## Useful psql Commands

```bash
# Connect to the database
docker compose exec postgres psql -U orderflow -d orderflow

# Or from your host (if psql is installed)
psql -h localhost -p 5432 -U orderflow -d orderflow
```

Once connected:

```sql
-- List all tables
\dt

-- Describe a table's columns
\d users
\d+ products   -- with extra details (size, description)

-- Show indexes
\di

-- Show table sizes
SELECT
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname || '.' || tablename)) AS total_size
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname || '.' || tablename) DESC;

-- Show running queries
SELECT pid, now() - pg_stat_activity.query_start AS duration, query, state
FROM pg_stat_activity
WHERE state != 'idle'
ORDER BY duration DESC;

-- Show Flyway migration history
SELECT * FROM flyway_schema_history ORDER BY installed_rank;

-- Check connection count
SELECT count(*) FROM pg_stat_activity WHERE datname = 'orderflow';

-- Show table statistics (row counts, dead tuples)
SELECT relname, n_live_tup, n_dead_tup, last_vacuum, last_autovacuum
FROM pg_stat_user_tables
ORDER BY n_live_tup DESC;

-- Kill a long-running query
SELECT pg_cancel_backend(pid);    -- graceful
SELECT pg_terminate_backend(pid); -- forceful

-- Export query results to CSV
\copy (SELECT * FROM products) TO '/tmp/products.csv' WITH CSV HEADER;
```

### Check Index Usage

```sql
SELECT
    indexrelname AS index_name,
    idx_scan AS times_used,
    pg_size_pretty(pg_relation_size(indexrelid)) AS index_size
FROM pg_stat_user_indexes
ORDER BY idx_scan DESC;
```

If an index shows `idx_scan = 0`, it is unused and may be a candidate for removal
(saving write overhead).
