#!/bin/bash
# setup.sh - One-command local setup for OrderFlow
# Usage: ./scripts/setup.sh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

echo "╔══════════════════════════════════════════╗"
echo "║   OrderFlow - Local Environment Setup    ║"
echo "╚══════════════════════════════════════════╝"
echo ""
echo "Project root: $PROJECT_ROOT"
echo ""

# ---- Prerequisites Check ----
echo "=== Checking prerequisites ==="

check_command() {
    if command -v "$1" &> /dev/null; then
        echo "  ✓ $1 found: $($1 --version 2>&1 | head -1)"
    else
        echo "  ✗ $1 not found. Please install $1."
        return 1
    fi
}

MISSING=0
check_command docker || MISSING=1
check_command "docker compose" 2>/dev/null || check_command docker-compose || MISSING=1
check_command node || MISSING=1
check_command java || MISSING=1

if [ "$MISSING" -eq 1 ]; then
    echo ""
    echo "ERROR: Missing prerequisites. Please install the required tools."
    exit 1
fi

echo ""

# ---- Environment File ----
echo "=== Setting up environment ==="
if [ ! -f "$PROJECT_ROOT/.env" ]; then
    cp "$PROJECT_ROOT/.env.example" "$PROJECT_ROOT/.env"
    echo "  Created .env from .env.example"
else
    echo "  .env already exists (skipping)"
fi

echo ""

# ---- Start Infrastructure ----
echo "=== Starting infrastructure services ==="
cd "$PROJECT_ROOT"
docker compose up -d postgres mongodb redis zookeeper kafka localstack

echo ""
echo "Waiting for services to be healthy..."
sleep 10

# Check service health
echo "  Checking PostgreSQL..."
docker compose exec -T postgres pg_isready -U orderflow || echo "  WARNING: PostgreSQL not ready yet"

echo "  Checking MongoDB..."
docker compose exec -T mongodb mongosh --eval "db.runCommand({ping:1})" --quiet || echo "  WARNING: MongoDB not ready yet"

echo "  Checking Redis..."
docker compose exec -T redis redis-cli ping || echo "  WARNING: Redis not ready yet"

echo ""

# ---- Initialize DynamoDB (LocalStack) ----
echo "=== Initializing DynamoDB tables ==="
bash "$SCRIPT_DIR/init-localstack.sh" "http://localhost:4566"

echo ""

# ---- Install Frontend Dependencies ----
echo "=== Setting up frontend ==="
cd "$PROJECT_ROOT/frontend"
if [ -f "package.json" ]; then
    npm install
    echo "  Frontend dependencies installed"
else
    echo "  WARNING: frontend/package.json not found (skipping)"
fi

echo ""

# ---- Build Backend ----
echo "=== Building backend ==="
cd "$PROJECT_ROOT/backend"
if [ -f "build.gradle" ]; then
    ./gradlew classes 2>&1 | tail -5
    echo "  Backend compiled successfully"
else
    echo "  WARNING: backend/build.gradle not found (skipping)"
fi

echo ""

# ---- Start Application Services ----
echo "=== Starting application services ==="
cd "$PROJECT_ROOT"
docker compose up -d backend frontend

echo ""

# ---- Wait and Seed Data ----
echo "=== Seeding sample data ==="
sleep 15
bash "$SCRIPT_DIR/seed-data.sh" "http://localhost:8080" || echo "  WARNING: Seeding failed (backend may still be starting)"

echo ""
echo "╔══════════════════════════════════════════╗"
echo "║          Setup Complete!                 ║"
echo "╠══════════════════════════════════════════╣"
echo "║                                          ║"
echo "║  Frontend:  http://localhost:5173         ║"
echo "║  Backend:   http://localhost:8080         ║"
echo "║  API Docs:  http://localhost:8080/swagger-ui.html"
echo "║  Health:    http://localhost:8080/actuator/health"
echo "║                                          ║"
echo "║  PostgreSQL: localhost:5432               ║"
echo "║  MongoDB:    localhost:27017              ║"
echo "║  Redis:      localhost:6379               ║"
echo "║  Kafka:      localhost:9092               ║"
echo "║  DynamoDB:   localhost:4566               ║"
echo "║                                          ║"
echo "║  To stop: docker compose down             ║"
echo "║  With monitoring: docker compose          ║"
echo "║    --profile monitoring up -d             ║"
echo "║                                          ║"
echo "╚══════════════════════════════════════════╝"
