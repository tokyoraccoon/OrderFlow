# Docker in OrderFlow

## Overview

OrderFlow uses Docker for local development, CI/CD builds, and production container images. Each microservice has a multi-stage Dockerfile optimized for build speed and image size. Docker Compose orchestrates the full local stack, including all infrastructure dependencies.

---

## Multi-Stage Dockerfile Best Practices

### Order Service Dockerfile

```dockerfile
# ============================================================
# Stage 1: Build
# ============================================================
FROM eclipse-temurin:21-jdk-alpine AS builder

WORKDIR /build

# Copy dependency descriptor first (layer caching)
COPY build.gradle settings.gradle gradlew ./
COPY gradle gradle

# Download dependencies (cached unless build.gradle changes)
RUN ./gradlew dependencies --no-daemon

# Copy source code
COPY src ./src

# Build the application (skip tests -- they run in CI)
RUN ./gradlew bootJar --no-daemon -x test

# Extract layers for Spring Boot layered JAR
RUN java -Djarmode=layertools -jar build/libs/order-service.jar extract --destination /extracted

# ============================================================
# Stage 2: Runtime
# ============================================================
FROM eclipse-temurin:21-jre-alpine AS runtime

# Security: run as non-root user
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app

# Copy Datadog agent
ADD https://dtdg.co/latest-java-tracer /opt/dd-java-agent.jar

# Copy Spring Boot layers (most stable first for caching)
COPY --from=builder /extracted/dependencies/ ./
COPY --from=builder /extracted/spring-boot-loader/ ./
COPY --from=builder /extracted/snapshot-dependencies/ ./
COPY --from=builder /extracted/application/ ./

# Switch to non-root user
USER appuser

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:8081/actuator/health || exit 1

EXPOSE 8080 8081

ENTRYPOINT ["java", \
  "-javaagent:/opt/dd-java-agent.jar", \
  "-XX:+UseG1GC", \
  "-XX:MaxRAMPercentage=75.0", \
  "-Djava.security.egd=file:/dev/./urandom", \
  "org.springframework.boot.loader.launch.JarLauncher"]
```

### Why Multi-Stage?

1. **Smaller images**: The build stage uses the full JDK (400+ MB). The runtime stage uses the JRE (200 MB). The final image contains only what is needed to run.
2. **Layer caching**: Dependencies are downloaded in a separate step from source compilation. Since `build.gradle` changes rarely, this layer is cached and rebuilds only take seconds.
3. **Security**: The final image has no compiler, build tools, or source code. This reduces the attack surface.

### Spring Boot Layered JARs

Spring Boot's layered JAR feature splits the application into four layers:

| Layer                    | Contents                    | Change Frequency |
|--------------------------|-----------------------------|------------------|
| `dependencies`           | Third-party JARs            | Rarely           |
| `spring-boot-loader`     | Spring Boot loader classes  | Almost never     |
| `snapshot-dependencies`  | Snapshot JARs               | Sometimes        |
| `application`            | Your compiled code          | Every build      |

By copying these layers separately in the Dockerfile, Docker caches the stable layers and only rebuilds the `application` layer on code changes. This can reduce build time from minutes to seconds.

---

## Docker Compose Networking

### Network Configuration

```yaml
# docker-compose.yml
networks:
  orderflow-network:
    driver: bridge
    ipam:
      config:
        - subnet: 172.20.0.0/16

services:
  order-service:
    build: ./order-service
    networks:
      - orderflow-network
    depends_on:
      postgres:
        condition: service_healthy
      kafka:
        condition: service_healthy

  inventory-service:
    build: ./inventory-service
    networks:
      - orderflow-network
    depends_on:
      mongodb:
        condition: service_healthy
      kafka:
        condition: service_healthy

  postgres:
    image: postgres:16-alpine
    networks:
      - orderflow-network
    hostname: postgres

  mongodb:
    image: mongo:7
    networks:
      - orderflow-network
    hostname: mongodb

  kafka:
    image: confluentinc/cp-kafka:7.5.0
    networks:
      - orderflow-network
    hostname: kafka
```

### Service DNS Resolution

Within the Docker Compose network, services can reach each other by service name:

```yaml
# In order-service application.yml
spring:
  datasource:
    url: jdbc:postgresql://postgres:5432/orderflow   # "postgres" resolves to the container
  kafka:
    bootstrap-servers: kafka:9092                      # "kafka" resolves to the container
  redis:
    host: redis                                        # "redis" resolves to the container
```

Docker Compose creates an embedded DNS server that maps each service name to its container IP on the bridge network. This works identically to Kubernetes service DNS, making local development closely mirror production.

---

## Volume Mounts

### Named Volumes (Persistent Data)

```yaml
services:
  postgres:
    image: postgres:16-alpine
    volumes:
      - postgres-data:/var/lib/postgresql/data

  mongodb:
    image: mongo:7
    volumes:
      - mongodb-data:/data/db

  kafka:
    image: confluentinc/cp-kafka:7.5.0
    volumes:
      - kafka-data:/var/lib/kafka/data

  redis:
    image: redis:7-alpine
    volumes:
      - redis-data:/data

volumes:
  postgres-data:
    driver: local
  mongodb-data:
    driver: local
  kafka-data:
    driver: local
  redis-data:
    driver: local
```

Named volumes persist data across `docker-compose down` and `docker-compose up` cycles. Data is stored in Docker's managed directory (`/var/lib/docker/volumes/` on Linux). Use `docker-compose down -v` to explicitly remove volumes when you want a clean slate.

### Bind Mounts (Development Hot Reload)

```yaml
services:
  order-service:
    build: ./order-service
    volumes:
      - ./order-service/src:/app/src:ro          # Source code (read-only in container)
      - ./order-service/target:/app/target       # Compiled output
    environment:
      - SPRING_DEVTOOLS_RESTART_ENABLED=true
```

Bind mounts map a host directory directly into the container. They are useful for development hot-reload but should never be used in production (they break portability and can expose sensitive host files).

### Named Volumes vs Bind Mounts

| Feature          | Named Volume                    | Bind Mount                     |
|------------------|---------------------------------|--------------------------------|
| Managed by       | Docker                          | Host filesystem                |
| Portability      | Works on any Docker host        | Host path must exist           |
| Performance      | Optimized by Docker             | Native (varies by OS)          |
| Use case         | Database data, persistent state | Development source code        |
| Backup           | `docker volume` commands        | Standard filesystem tools      |

---

## Health Checks in Docker Compose

```yaml
services:
  postgres:
    image: postgres:16-alpine
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U orderflow -d orderflow"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 30s

  mongodb:
    image: mongo:7
    healthcheck:
      test: ["CMD", "mongosh", "--eval", "db.adminCommand('ping')"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 30s

  redis:
    image: redis:7-alpine
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 3s
      retries: 5

  kafka:
    image: confluentinc/cp-kafka:7.5.0
    healthcheck:
      test: ["CMD-SHELL", "kafka-broker-api-versions --bootstrap-server localhost:9092"]
      interval: 15s
      timeout: 10s
      retries: 10
      start_period: 60s

  order-service:
    build: ./order-service
    healthcheck:
      test: ["CMD-SHELL", "wget --no-verbose --tries=1 --spider http://localhost:8081/actuator/health || exit 1"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 60s
    depends_on:
      postgres:
        condition: service_healthy
      kafka:
        condition: service_healthy
```

The `depends_on` with `condition: service_healthy` ensures services start in the correct order. Without health checks, Docker only waits for the container process to start, not for the application inside to be ready.

---

## Environment Variables and .env Files

### .env File

```bash
# .env (root of project - NOT committed to git)
COMPOSE_PROJECT_NAME=orderflow

# Database
POSTGRES_USER=orderflow
POSTGRES_PASSWORD=local_dev_password
POSTGRES_DB=orderflow

# MongoDB
MONGO_INITDB_ROOT_USERNAME=orderflow
MONGO_INITDB_ROOT_PASSWORD=local_dev_password

# Redis
REDIS_PASSWORD=local_dev_password

# Kafka
KAFKA_BROKER_ID=1
KAFKA_NUM_PARTITIONS=6

# Datadog (optional for local dev)
DD_API_KEY=
DD_ENV=development

# Application
ORDER_SERVICE_PORT=8080
INVENTORY_SERVICE_PORT=8081
```

### Using .env in docker-compose.yml

```yaml
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}

  order-service:
    build: ./order-service
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://postgres:5432/${POSTGRES_DB}
      SPRING_DATASOURCE_USERNAME: ${POSTGRES_USER}
      SPRING_DATASOURCE_PASSWORD: ${POSTGRES_PASSWORD}
    ports:
      - "${ORDER_SERVICE_PORT}:8080"
```

### .env.example (Committed to Git)

```bash
# .env.example - Copy to .env and fill in values
POSTGRES_USER=orderflow
POSTGRES_PASSWORD=changeme
POSTGRES_DB=orderflow
MONGO_INITDB_ROOT_USERNAME=orderflow
MONGO_INITDB_ROOT_PASSWORD=changeme
REDIS_PASSWORD=changeme
DD_API_KEY=your_datadog_api_key_here
```

---

## Docker Compose Profiles

Profiles let you optionally include services without separate Compose files.

```yaml
services:
  # Core services (always started)
  order-service:
    build: ./order-service
    # ...

  postgres:
    image: postgres:16-alpine
    # ...

  kafka:
    image: confluentinc/cp-kafka:7.5.0
    # ...

  # Monitoring (only started with --profile monitoring)
  datadog-agent:
    image: gcr.io/datadoghq/agent:7
    profiles: ["monitoring"]
    environment:
      DD_API_KEY: ${DD_API_KEY}
    # ...

  grafana:
    image: grafana/grafana:latest
    profiles: ["monitoring"]
    ports:
      - "3000:3000"
    # ...

  prometheus:
    image: prom/prometheus:latest
    profiles: ["monitoring"]
    ports:
      - "9090:9090"
    # ...

  # Debugging tools (only started with --profile debug)
  kafka-ui:
    image: provectuslabs/kafka-ui:latest
    profiles: ["debug"]
    ports:
      - "9080:8080"
    environment:
      KAFKA_CLUSTERS_0_BOOTSTRAPSERVERS: kafka:9092
    # ...

  mongo-express:
    image: mongo-express:latest
    profiles: ["debug"]
    ports:
      - "8888:8081"
    # ...
```

```bash
# Start only core services
docker-compose up -d

# Start core + monitoring
docker-compose --profile monitoring up -d

# Start core + debug tools
docker-compose --profile debug up -d

# Start everything
docker-compose --profile monitoring --profile debug up -d
```

---

## Image Optimization Tips

### 1. Use Alpine Base Images

```dockerfile
# Instead of:
FROM eclipse-temurin:21-jre          # ~280 MB
# Use:
FROM eclipse-temurin:21-jre-alpine   # ~150 MB
```

### 2. Minimize Layers

```dockerfile
# Bad: Each RUN creates a new layer
RUN apt-get update
RUN apt-get install -y curl
RUN apt-get clean

# Good: Single layer, clean up in the same command
RUN apt-get update && \
    apt-get install -y --no-install-recommends curl && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/*
```

### 3. Use .dockerignore

```
# .dockerignore
.git
.gitignore
.idea
*.iml
target/
build/
node_modules/
*.md
docker-compose*.yml
.env
.env.*
```

### 4. Leverage Build Cache Order

Order Dockerfile instructions from least frequently changed to most frequently changed:

```dockerfile
# 1. Base image (almost never changes)
FROM eclipse-temurin:21-jre-alpine

# 2. System dependencies (rarely change)
RUN apk add --no-cache curl

# 3. Application dependencies (change with build.gradle)
COPY build.gradle settings.gradle ./
RUN gradle dependencies

# 4. Application code (changes every build)
COPY src ./src
RUN gradle bootJar
```

### 5. Use Specific Tags

```dockerfile
# Bad: "latest" is unpredictable
FROM postgres:latest

# Good: Pinned version
FROM postgres:16.1-alpine
```

### 6. Non-Root User

```dockerfile
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
USER appuser
```

### Image Size Comparison

| Approach                      | Image Size |
|-------------------------------|------------|
| JDK + full Ubuntu             | ~800 MB    |
| JDK + Alpine                  | ~400 MB    |
| JRE + Alpine (single-stage)  | ~250 MB    |
| JRE + Alpine (multi-stage)   | ~180 MB    |
| JRE + Alpine + layered JAR   | ~180 MB (but faster rebuilds) |

---

## Useful Docker Commands

### Container Management

```bash
# Start all services in detached mode
docker-compose up -d

# Start and rebuild images
docker-compose up -d --build

# Stop all services
docker-compose down

# Stop and remove volumes
docker-compose down -v

# View logs for a specific service
docker-compose logs -f order-service

# View logs for all services
docker-compose logs -f

# Restart a single service
docker-compose restart order-service

# Scale a service
docker-compose up -d --scale order-service=3

# Execute a command in a running container
docker-compose exec postgres psql -U orderflow -d orderflow
docker-compose exec kafka kafka-topics.sh --bootstrap-server localhost:9092 --list
docker-compose exec redis redis-cli
```

### Image Management

```bash
# Build a specific service image
docker-compose build order-service

# Build with no cache
docker-compose build --no-cache order-service

# List images
docker images | grep orderflow

# Remove unused images
docker image prune -a

# Inspect image layers
docker history orderflow/order-service:latest

# View image size
docker images orderflow/order-service --format "{{.Repository}}:{{.Tag}} {{.Size}}"
```

### Debugging

```bash
# Inspect a container's network settings
docker inspect order-service --format '{{json .NetworkSettings.Networks}}'

# View container resource usage
docker stats

# View container processes
docker top order-service

# Copy files from a container
docker cp order-service:/app/logs/app.log ./app.log

# Get a shell in a running container
docker exec -it order-service /bin/sh

# Check container health status
docker inspect --format='{{.State.Health.Status}}' order-service

# View Docker network details
docker network inspect orderflow_orderflow-network
```

### Cleanup

```bash
# Remove stopped containers
docker container prune

# Remove unused volumes
docker volume prune

# Remove unused networks
docker network prune

# Remove everything unused (containers, images, volumes, networks)
docker system prune -a --volumes

# Check disk usage
docker system df
```

---

## Common Interview Topics

### 1. Container vs Virtual Machine

| Aspect           | Container                          | Virtual Machine                    |
|------------------|------------------------------------|------------------------------------|
| Isolation        | Process-level (shared kernel)      | Hardware-level (own kernel)        |
| Startup time     | Milliseconds to seconds            | Minutes                            |
| Size             | Megabytes                          | Gigabytes                          |
| Overhead         | Minimal (no hypervisor)            | Significant (full OS)              |
| Density          | Hundreds per host                  | Tens per host                      |
| Security         | Weaker isolation (shared kernel)   | Stronger isolation (separate kernels)|
| Portability      | Runs anywhere Docker runs          | Requires compatible hypervisor     |

### 2. Namespaces and Cgroups

Linux containers rely on two kernel features:

- **Namespaces** provide isolation. Each container has its own PID namespace (it sees only its own processes), network namespace (its own IP address, ports), mount namespace (its own filesystem), and more.
- **Cgroups** (control groups) provide resource limits. They cap how much CPU, memory, and I/O a container can consume, preventing one container from starving others.

### 3. Overlay Networking

In Docker Swarm or Kubernetes, containers on different hosts need to communicate. Overlay networks use VXLAN encapsulation to tunnel traffic between hosts. Each container gets an IP on a virtual subnet, and the overlay driver handles routing. In Docker Compose on a single host, the default bridge network is sufficient.

### 4. Image Layers

A Docker image is a stack of read-only layers. Each Dockerfile instruction creates a new layer. When you pull an image, Docker downloads only the layers you do not already have. When you build, Docker reuses cached layers until it encounters a changed instruction. This is why instruction ordering matters: put rarely-changing instructions first.

The container adds a thin read-write layer on top. Writes go to this layer (copy-on-write). When the container is deleted, the read-write layer is discarded, but the image layers remain.

### 5. Docker Security Best Practices

- Run containers as non-root users.
- Use read-only filesystems where possible (`--read-only`).
- Scan images for vulnerabilities (Trivy, Snyk).
- Use minimal base images (Alpine, distroless).
- Do not store secrets in images or environment variables; use Docker secrets or external vaults.
- Limit container capabilities (`--cap-drop=ALL --cap-add=NET_BIND_SERVICE`).
- Use content trust for image signing (`DOCKER_CONTENT_TRUST=1`).
