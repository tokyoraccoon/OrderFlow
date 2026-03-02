package com.orderflow.service;

import com.orderflow.exception.InsufficientStockException;
import com.orderflow.exception.ResourceNotFoundException;
import com.orderflow.model.entity.Inventory;
import com.orderflow.repository.postgres.InventoryRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class InventoryService {

    private final InventoryRepository inventoryRepository;

    public int checkStock(UUID productId) {
        Inventory inventory = inventoryRepository.findByProductId(productId)
                .orElseThrow(() -> new ResourceNotFoundException("Inventory not found for product: " + productId));
        return inventory.getQuantity() - inventory.getReserved();
    }

    @Transactional
    public void reserveStock(UUID productId, int quantity) {
        Inventory inventory = inventoryRepository.findByProductId(productId)
                .orElseThrow(() -> new ResourceNotFoundException("Inventory not found for product: " + productId));

        int available = inventory.getQuantity() - inventory.getReserved();
        if (available < quantity) {
            throw new InsufficientStockException(
                    "Insufficient stock for product " + productId + ": requested " + quantity + ", available " + available);
        }

        inventory.setReserved(inventory.getReserved() + quantity);
        inventoryRepository.save(inventory);
        log.info("Reserved {} units for product {}. Available: {}", quantity, productId, available - quantity);
    }

    @Transactional
    public void releaseStock(UUID productId, int quantity) {
        Inventory inventory = inventoryRepository.findByProductId(productId)
                .orElseThrow(() -> new ResourceNotFoundException("Inventory not found for product: " + productId));

        int newReserved = Math.max(0, inventory.getReserved() - quantity);
        inventory.setReserved(newReserved);
        inventoryRepository.save(inventory);
        log.info("Released {} units for product {}. Reserved now: {}", quantity, productId, newReserved);
    }
}
