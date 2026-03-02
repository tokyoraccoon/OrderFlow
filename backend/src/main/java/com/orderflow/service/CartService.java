package com.orderflow.service;

import com.orderflow.dto.CartItemDto;
import com.orderflow.model.dynamo.CartItem;
import com.orderflow.repository.dynamo.CartRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class CartService {

    private final CartRepository cartRepository;

    public List<CartItem> getCart(String userId) {
        log.info("Fetching cart for user {}", userId);
        return cartRepository.getCartItems(userId);
    }

    public void addItem(String userId, CartItemDto dto) {
        CartItem item = CartItem.builder()
                .userId(userId)
                .itemId(UUID.randomUUID().toString())
                .productId(dto.getProductId())
                .productName(dto.getProductName())
                .price(dto.getPrice())
                .quantity(dto.getQuantity())
                .addedAt(Instant.now().toString())
                .build();
        cartRepository.addItem(item);
        log.info("Added item {} to cart for user {}", dto.getProductId(), userId);
    }

    public void updateQuantity(String userId, String itemId, int quantity) {
        cartRepository.updateItemQuantity(userId, itemId, quantity);
        log.info("Updated item {} quantity to {} for user {}", itemId, quantity, userId);
    }

    public void removeItem(String userId, String itemId) {
        cartRepository.removeItem(userId, itemId);
        log.info("Removed item {} from cart for user {}", itemId, userId);
    }
}
