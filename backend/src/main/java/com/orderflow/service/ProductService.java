package com.orderflow.service;

import com.orderflow.dto.ProductDto;
import com.orderflow.exception.ResourceNotFoundException;
import com.orderflow.model.entity.Inventory;
import com.orderflow.model.entity.Product;
import com.orderflow.repository.postgres.InventoryRepository;
import com.orderflow.repository.postgres.ProductRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class ProductService {
    private final ProductRepository productRepository;
    private final InventoryRepository inventoryRepository;

    @Cacheable(value = "products", key = "'all'")
    public List<Product> findAll() {
        log.info("Fetching all products from database (cache miss)");
        return productRepository.findAll();
    }

    @Cacheable(value = "products", key = "#id")
    public Product findById(UUID id) {
        log.info("Fetching product {} from database (cache miss)", id);
        return productRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Product not found: " + id));
    }

    public List<Product> findByCategory(String category) {
        return productRepository.findByCategory(category);
    }

    public List<Product> search(String query) {
        return productRepository.findByNameContainingIgnoreCase(query);
    }

    @Transactional
    @CacheEvict(value = "products", allEntries = true)
    public Product create(ProductDto dto) {
        Product product = Product.builder()
                .name(dto.getName())
                .description(dto.getDescription())
                .price(dto.getPrice())
                .category(dto.getCategory())
                .imageUrl(dto.getImageUrl())
                .build();
        product = productRepository.save(product);

        Inventory inventory = Inventory.builder()
                .product(product)
                .quantity(dto.getInitialStock() != null ? dto.getInitialStock() : 0)
                .reserved(0)
                .build();
        inventoryRepository.save(inventory);

        log.info("Created product {} with initial stock {}", product.getId(), inventory.getQuantity());
        return product;
    }

    @Transactional
    @CacheEvict(value = "products", allEntries = true)
    public Product update(UUID id, ProductDto dto) {
        Product product = findById(id);
        product.setName(dto.getName());
        product.setDescription(dto.getDescription());
        product.setPrice(dto.getPrice());
        product.setCategory(dto.getCategory());
        product.setImageUrl(dto.getImageUrl());
        return productRepository.save(product);
    }

    public int getStock(UUID productId) {
        return inventoryRepository.findByProductId(productId)
                .map(inv -> inv.getQuantity() - inv.getReserved())
                .orElse(0);
    }
}
