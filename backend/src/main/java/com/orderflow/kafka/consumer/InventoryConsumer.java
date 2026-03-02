package com.orderflow.kafka.consumer;

import com.orderflow.exception.InsufficientStockException;
import com.orderflow.model.document.OrderDocument;
import com.orderflow.repository.mongo.OrderRepository;
import com.orderflow.service.InventoryService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.UUID;

@Component
@RequiredArgsConstructor
@Slf4j
public class InventoryConsumer {

    private final InventoryService inventoryService;
    private final OrderRepository orderRepository;

    @KafkaListener(topics = "order-events", groupId = "inventory-group")
    public void handleOrderEvent(Map<String, Object> event) {
        String orderId = (String) event.get("orderId");
        log.info("Inventory consumer received event for order {}", orderId);

        OrderDocument order = orderRepository.findById(orderId).orElse(null);
        if (order == null) {
            log.warn("Order {} not found, skipping inventory processing", orderId);
            return;
        }

        for (OrderDocument.OrderItem item : order.getItems()) {
            try {
                UUID productId = UUID.fromString(item.getProductId());
                inventoryService.reserveStock(productId, item.getQuantity());
                log.info("Reserved {} units of product {} for order {}", item.getQuantity(), item.getProductId(), orderId);
            } catch (InsufficientStockException ex) {
                log.warn("Insufficient stock for product {} in order {}: {}", item.getProductId(), orderId, ex.getMessage());
            } catch (IllegalArgumentException ex) {
                log.warn("Invalid product ID {} in order {}: {}", item.getProductId(), orderId, ex.getMessage());
            }
        }
    }
}
