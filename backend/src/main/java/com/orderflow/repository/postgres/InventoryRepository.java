package com.orderflow.repository.postgres;

import com.orderflow.model.entity.Inventory;
import com.orderflow.model.entity.Product;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface InventoryRepository extends JpaRepository<Inventory, UUID> {
    Optional<Inventory> findByProductId(UUID productId);
    Optional<Inventory> findByProduct(Product product);
}
