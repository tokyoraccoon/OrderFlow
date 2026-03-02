#!/bin/bash
# seed-data.sh - Seed sample data into OrderFlow services
# Usage: ./scripts/seed-data.sh [backend-url]

set -euo pipefail

BACKEND_URL="${1:-http://localhost:8080}"

echo "========================================="
echo "  OrderFlow - Seed Sample Data"
echo "========================================="
echo "Backend URL: $BACKEND_URL"
echo ""

# Wait for backend to be ready
echo "Waiting for backend to be ready..."
for i in $(seq 1 60); do
    if curl -sf "$BACKEND_URL/actuator/health" > /dev/null 2>&1; then
        echo "Backend is ready!"
        break
    fi
    if [ "$i" -eq 60 ]; then
        echo "ERROR: Backend failed to start within 60 seconds"
        exit 1
    fi
    echo "  Attempt $i/60 - waiting..."
    sleep 2
done

echo ""

# ---- Register Users ----
echo "=== Creating Users ==="

curl -sf -X POST "$BACKEND_URL/api/users/register" \
    -H "Content-Type: application/json" \
    -d '{
        "email": "alice@example.com",
        "username": "alice",
        "password": "password123",
        "firstName": "Alice",
        "lastName": "Johnson"
    }' | echo "  Created user: alice@example.com"

curl -sf -X POST "$BACKEND_URL/api/users/register" \
    -H "Content-Type: application/json" \
    -d '{
        "email": "bob@example.com",
        "username": "bob",
        "password": "password123",
        "firstName": "Bob",
        "lastName": "Smith"
    }' | echo "  Created user: bob@example.com"

curl -sf -X POST "$BACKEND_URL/api/users/register" \
    -H "Content-Type: application/json" \
    -d '{
        "email": "carol@example.com",
        "username": "carol",
        "password": "password123",
        "firstName": "Carol",
        "lastName": "Williams"
    }' | echo "  Created user: carol@example.com"

echo ""

# ---- Create Products ----
echo "=== Creating Products ==="

curl -sf -X POST "$BACKEND_URL/api/products" \
    -H "Content-Type: application/json" \
    -d '{
        "name": "Wireless Bluetooth Headphones",
        "description": "Premium noise-cancelling over-ear headphones with 30-hour battery life",
        "price": 149.99,
        "category": "Electronics",
        "imageUrl": "https://picsum.photos/seed/headphones/400/400",
        "initialStock": 100
    }' | echo "  Created product: Wireless Bluetooth Headphones"

curl -sf -X POST "$BACKEND_URL/api/products" \
    -H "Content-Type: application/json" \
    -d '{
        "name": "Mechanical Keyboard",
        "description": "RGB backlit mechanical keyboard with Cherry MX switches",
        "price": 89.99,
        "category": "Electronics",
        "imageUrl": "https://picsum.photos/seed/keyboard/400/400",
        "initialStock": 75
    }' | echo "  Created product: Mechanical Keyboard"

curl -sf -X POST "$BACKEND_URL/api/products" \
    -H "Content-Type: application/json" \
    -d '{
        "name": "Ergonomic Office Chair",
        "description": "Adjustable lumbar support mesh office chair with headrest",
        "price": 299.99,
        "category": "Furniture",
        "imageUrl": "https://picsum.photos/seed/chair/400/400",
        "initialStock": 30
    }' | echo "  Created product: Ergonomic Office Chair"

curl -sf -X POST "$BACKEND_URL/api/products" \
    -H "Content-Type: application/json" \
    -d '{
        "name": "4K Ultra HD Monitor",
        "description": "27-inch IPS display with HDR10 support and USB-C connectivity",
        "price": 449.99,
        "category": "Electronics",
        "imageUrl": "https://picsum.photos/seed/monitor/400/400",
        "initialStock": 50
    }' | echo "  Created product: 4K Ultra HD Monitor"

curl -sf -X POST "$BACKEND_URL/api/products" \
    -H "Content-Type: application/json" \
    -d '{
        "name": "Standing Desk Converter",
        "description": "Height-adjustable sit-stand desk riser with dual monitor support",
        "price": 199.99,
        "category": "Furniture",
        "imageUrl": "https://picsum.photos/seed/desk/400/400",
        "initialStock": 40
    }' | echo "  Created product: Standing Desk Converter"

curl -sf -X POST "$BACKEND_URL/api/products" \
    -H "Content-Type: application/json" \
    -d '{
        "name": "USB-C Hub Adapter",
        "description": "7-in-1 USB-C hub with HDMI, SD card reader, and Ethernet",
        "price": 49.99,
        "category": "Accessories",
        "imageUrl": "https://picsum.photos/seed/usbhub/400/400",
        "initialStock": 200
    }' | echo "  Created product: USB-C Hub Adapter"

curl -sf -X POST "$BACKEND_URL/api/products" \
    -H "Content-Type: application/json" \
    -d '{
        "name": "Laptop Backpack",
        "description": "Water-resistant 15.6-inch laptop backpack with anti-theft pocket",
        "price": 59.99,
        "category": "Accessories",
        "imageUrl": "https://picsum.photos/seed/backpack/400/400",
        "initialStock": 150
    }' | echo "  Created product: Laptop Backpack"

curl -sf -X POST "$BACKEND_URL/api/products" \
    -H "Content-Type: application/json" \
    -d '{
        "name": "Wireless Mouse",
        "description": "Ergonomic vertical wireless mouse with adjustable DPI",
        "price": 34.99,
        "category": "Electronics",
        "imageUrl": "https://picsum.photos/seed/mouse/400/400",
        "initialStock": 120
    }' | echo "  Created product: Wireless Mouse"

echo ""
echo "=== Seed data complete! ==="
echo ""
echo "You can now:"
echo "  - Browse products at http://localhost:5173"
echo "  - View API docs at http://localhost:8080/swagger-ui.html"
echo "  - Check health at http://localhost:8080/actuator/health"
