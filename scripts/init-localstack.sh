#!/bin/bash
# init-localstack.sh - Create DynamoDB tables in LocalStack
# Usage: ./scripts/init-localstack.sh [endpoint]

set -euo pipefail

ENDPOINT="${1:-http://localhost:4566}"
REGION="us-east-1"

echo "========================================="
echo "  OrderFlow - LocalStack DynamoDB Setup"
echo "========================================="
echo "Endpoint: $ENDPOINT"
echo ""

# Wait for LocalStack to be ready
echo "Waiting for LocalStack to be ready..."
for i in $(seq 1 30); do
    if curl -s "$ENDPOINT/_localstack/health" 2>/dev/null | grep -q 'available'; then
        echo "LocalStack is ready!"
        break
    fi
    if [ "$i" -eq 30 ]; then
        echo "ERROR: LocalStack failed to start within 30 seconds"
        exit 1
    fi
    echo "  Attempt $i/30 - waiting..."
    sleep 1
done

echo ""

# Create shopping-cart table
echo "Creating 'shopping-cart' table..."
docker compose exec -T localstack awslocal dynamodb create-table \
    --table-name shopping-cart \
    --attribute-definitions \
        AttributeName=userId,AttributeType=S \
        AttributeName=itemId,AttributeType=S \
    --key-schema \
        AttributeName=userId,KeyType=HASH \
        AttributeName=itemId,KeyType=RANGE \
    --billing-mode PAY_PER_REQUEST \
    2>/dev/null && echo "  Table 'shopping-cart' created successfully!" \
    || echo "  Table 'shopping-cart' already exists (skipping)"

# Create sessions table (for future session store)
echo "Creating 'sessions' table..."
docker compose exec -T localstack awslocal dynamodb create-table \
    --table-name sessions \
    --attribute-definitions \
        AttributeName=sessionId,AttributeType=S \
    --key-schema \
        AttributeName=sessionId,KeyType=HASH \
    --billing-mode PAY_PER_REQUEST \
    2>/dev/null && echo "  Table 'sessions' created successfully!" \
    || echo "  Table 'sessions' already exists (skipping)"

echo ""
echo "Listing all tables:"
docker compose exec -T localstack awslocal dynamodb list-tables

echo ""
echo "DynamoDB setup complete!"
