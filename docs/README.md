# OrderFlow

```
  ___          _            _____ _
 / _ \ _ __ __| | ___ _ __ |  ___| | _____      __
| | | | '__/ _` |/ _ \ '__|| |_  | |/ _ \ \ /\ / /
| |_| | | | (_| |  __/ |   |  _| | | (_) \ V  V /
 \___/|_|  \__,_|\___|_|   |_|   |_|\___/ \_/\_/

        Full-Stack E-Commerce Platform
     Polyglot Persistence | Event-Driven
```

---

## What is OrderFlow?

OrderFlow is a **production-grade e-commerce platform** designed to demonstrate
modern backend engineering practices. It combines a **React/TypeScript** frontend
with a **Spring Boot 3** backend that integrates **four distinct data stores**
and an **event-driven architecture** powered by Apache Kafka.

The project is purpose-built to showcase:

- **Polyglot persistence** -- choosing the right database for each workload
- **Event-driven architecture** -- decoupling services through Kafka topics
- **Cache-aside pattern** -- Redis caching with Spring's `@Cacheable` abstraction
- **Infrastructure as Code** -- fully containerized with Docker Compose
- **Observability** -- Datadog APM, health endpoints, and Prometheus metrics

---

## Architecture Overview

```
                           +-------------------+
                           |   React/Vite UI   |
                           |   (Port 5173)     |
                           +--------+----------+
                                    |
                                    | HTTP / SSE
                                    v
                           +-------------------+
                           | Spring Boot API   |
                           | (Port 8080)       |
                           +---+-----+-----+---+
                               |     |     |
             +-----------------+     |     +------------------+
             |                       |                        |
             v                       v                        v
 +-----------+------+   +-----------+------+   +-------------+-----+
 |   PostgreSQL 16  |   |   MongoDB 7      |   |  DynamoDB          |
 |   (Port 5432)    |   |   (Port 27017)   |   |  via LocalStack    |
 |                  |   |                  |   |  (Port 4566)       |
 |  - Users         |   |  - Orders        |   |  - Shopping Cart   |
 |  - Products      |   |  - Reviews       |   |                   |
 |  - Inventory     |   |  - Audit Logs    |   +-------------------+
 +------------------+   +------------------+
             |                       |
             |         +-------------+-----+
             |         |   Redis 7         |
             +-------->|   (Port 6379)     |
                       |  - Product cache  |
                       |  - Leaderboards   |
                       |  - Rate limiting  |
                       +-------------------+
                                |
                    +-----------+-----------+
                    |   Apache Kafka        |
                    |   (Port 9092)         |
                    |                       |
                    |   Topics:             |
                    |   - order-events      |
                    +---+---------------+---+
                        |               |
                        v               v
               +--------+---+   +------+--------+
               | Inventory  |   | Notification   |
               | Consumer   |   | Consumer       |
               +------------+   +----------------+

                    +---------------------------+
                    |   Datadog Agent           |
                    |   (Port 8126)             |
                    |   APM + Logs + Metrics    |
                    +---------------------------+
```

---

## Tech Stack

| Layer            | Technology                    | Version | Purpose                           |
|------------------|-------------------------------|---------|-----------------------------------|
| Frontend         | React + TypeScript + Vite     | 20 LTS  | Single-page application           |
| Styling          | Tailwind CSS                  | 3.x     | Utility-first CSS framework       |
| Backend          | Spring Boot                   | 3.x     | REST API + business logic         |
| Language         | Java                          | 21 LTS  | Backend language                  |
| Relational DB    | PostgreSQL                    | 16      | Users, products, inventory        |
| Document DB      | MongoDB                       | 7       | Orders, reviews, audit logs       |
| Key-Value Store  | DynamoDB (LocalStack)         | latest  | Shopping cart                     |
| Cache            | Redis                         | 7       | Product caching, leaderboards     |
| Message Broker   | Apache Kafka (Confluent)      | 7.6.0   | Event streaming                   |
| Migrations       | Flyway                        | latest  | PostgreSQL schema versioning      |
| Monitoring       | Datadog Agent                 | 7       | APM, distributed tracing, logs    |
| Containerization | Docker Compose                | 3.9     | Local development orchestration   |

---

## Prerequisites

Before running OrderFlow, ensure you have the following installed:

| Tool             | Minimum Version | Check Command            |
|------------------|-----------------|--------------------------|
| Docker           | 24+             | `docker --version`       |
| Docker Compose   | 2.20+           | `docker compose version` |
| Java JDK         | 21              | `java --version`         |
| Node.js          | 20 LTS          | `node --version`         |
| npm              | 9+              | `npm --version`          |

---

## Quick Start

### One-Command Setup

```bash
# Clone the repository and run setup
chmod +x scripts/setup.sh
./scripts/setup.sh
```

The setup script will:
1. Check all prerequisites
2. Copy `.env.example` to `.env`
3. Start infrastructure services (PostgreSQL, MongoDB, Redis, Kafka, LocalStack)
4. Initialize DynamoDB tables via LocalStack
5. Install frontend dependencies
6. Compile the backend
7. Start the application (backend + frontend)
8. Seed sample data

### Step-by-Step (Manual)

```bash
# 1. Start infrastructure
docker compose up -d postgres mongodb redis zookeeper kafka localstack

# 2. Wait for health checks to pass (~30 seconds)
docker compose ps

# 3. Initialize DynamoDB tables
bash scripts/init-localstack.sh http://localhost:4566

# 4. Start the backend
docker compose up -d backend

# 5. Start the frontend
docker compose up -d frontend

# 6. (Optional) Seed sample data
bash scripts/seed-data.sh http://localhost:8080
```

### Verify Everything Is Running

```bash
# Check all containers
docker compose ps

# Check backend health
curl http://localhost:8080/actuator/health

# Check Prometheus metrics
curl http://localhost:8080/actuator/prometheus
```

---

## Available Endpoints

### User Management

| Method | Endpoint              | Description          |
|--------|-----------------------|----------------------|
| POST   | `/api/users/register` | Register a new user  |
| POST   | `/api/users/login`    | Authenticate user    |
| GET    | `/api/users/profile`  | Get user profile     |

### Products

| Method | Endpoint                        | Description                      |
|--------|---------------------------------|----------------------------------|
| GET    | `/api/products`                 | List all products                |
| GET    | `/api/products?category=X`      | Filter products by category      |
| GET    | `/api/products?search=X`        | Search products by name          |
| GET    | `/api/products/{id}`            | Get product by ID                |
| POST   | `/api/products`                 | Create a new product             |
| PUT    | `/api/products/{id}`            | Update a product                 |
| GET    | `/api/products/{id}/stock`      | Check available stock            |

### Orders

| Method | Endpoint                        | Description                      |
|--------|---------------------------------|----------------------------------|
| POST   | `/api/orders`                   | Place a new order                |
| GET    | `/api/orders`                   | List all orders                  |
| GET    | `/api/orders?userId=X`          | Get orders for a user            |
| GET    | `/api/orders?status=X`          | Get orders by status             |
| GET    | `/api/orders/{id}`              | Get order details                |
| GET    | `/api/orders/{id}/events`       | SSE stream for order updates     |

### Shopping Cart

| Method | Endpoint                            | Description              |
|--------|-------------------------------------|--------------------------|
| GET    | `/api/cart/{userId}`                | Get user's cart           |
| POST   | `/api/cart/{userId}/items`          | Add item to cart          |
| PUT    | `/api/cart/{userId}/items/{itemId}` | Update item quantity      |
| DELETE | `/api/cart/{userId}/items/{itemId}` | Remove item from cart     |

### System

| Method | Endpoint                    | Description              |
|--------|-----------------------------|--------------------------|
| GET    | `/actuator/health`          | Health check             |
| GET    | `/actuator/info`            | Application info         |
| GET    | `/actuator/prometheus`      | Prometheus metrics       |

---

## Project Structure

```
OrderFlow/
|-- docker-compose.yml              # All services (infra + app)
|-- docker-compose.override.yml     # Local development overrides
|
|-- backend/
|   |-- src/main/java/com/orderflow/
|   |   |-- OrderFlowApplication.java
|   |   |-- config/                 # PostgresConfig, MongoConfig, RedisConfig,
|   |   |                           # KafkaConfig, DynamoDbConfig, WebConfig
|   |   |-- controller/             # ProductController, OrderController,
|   |   |                           # CartController, UserController
|   |   |-- service/                # ProductService, OrderService, CartService,
|   |   |                           # UserService, InventoryService,
|   |   |                           # NotificationService, AnalyticsService
|   |   |-- repository/
|   |   |   |-- postgres/           # UserRepository, ProductRepository,
|   |   |   |                       # InventoryRepository
|   |   |   |-- mongo/              # OrderRepository, ProductReviewRepository,
|   |   |   |                       # AuditLogRepository
|   |   |   |-- dynamo/             # CartRepository
|   |   |-- model/
|   |   |   |-- entity/             # User, Product, Inventory (JPA)
|   |   |   |-- document/           # OrderDocument, ProductReview, AuditLog (MongoDB)
|   |   |   |-- dynamo/             # CartItem (DynamoDB)
|   |   |-- dto/                    # Request/Response DTOs
|   |   |-- exception/              # Custom exceptions + GlobalExceptionHandler
|   |   |-- kafka/
|   |   |   |-- producer/           # OrderEventProducer
|   |   |   |-- consumer/           # InventoryConsumer, NotificationConsumer
|   |   |-- cache/                  # RedisCacheService
|   |
|   |-- src/main/resources/
|       |-- application.yml         # Main configuration
|       |-- application-local.yml   # Local profile overrides
|       |-- db/migration/           # Flyway SQL migrations
|           |-- V1__create_users_table.sql
|           |-- V2__create_products_table.sql
|           |-- V3__create_inventory_table.sql
|
|-- frontend/
|   |-- src/                        # React components + pages
|   |-- package.json
|   |-- vite.config.ts
|   |-- tailwind.config.js
|   |-- tsconfig.json
|
|-- scripts/
|   |-- setup.sh                    # One-command local setup
|   |-- init-localstack.sh          # Create DynamoDB tables
|   |-- seed-data.sh                # Populate sample data
|
|-- helm/                           # Kubernetes Helm charts
|-- docs/                           # Project documentation
```

---

## Related Documentation

| Document                          | Description                                         |
|-----------------------------------|-----------------------------------------------------|
| [ARCHITECTURE.md](ARCHITECTURE.md)| System architecture, data flows, design rationale   |
| [POSTGRESQL.md](POSTGRESQL.md)    | Schema design, Flyway, JPA, indexing, interview Q&A |
| [MONGODB.md](MONGODB.md)         | Document design, aggregation, Spring Data MongoDB   |
| [DYNAMODB.md](DYNAMODB.md)       | Table design, access patterns, LocalStack setup     |
| [REDIS.md](REDIS.md)             | Caching strategy, data structures, configuration    |

---

## Useful Commands

```bash
# Start everything
docker compose up -d

# Stop everything
docker compose down

# Stop and remove volumes (full reset)
docker compose down -v

# View logs for a specific service
docker compose logs -f backend

# Connect to PostgreSQL
docker compose exec postgres psql -U orderflow -d orderflow

# Connect to MongoDB
docker compose exec mongodb mongosh orderflow

# Connect to Redis
docker compose exec redis redis-cli

# List DynamoDB tables (LocalStack)
aws --endpoint-url=http://localhost:4566 dynamodb list-tables
```

---

## License

This project is for educational and portfolio purposes.
