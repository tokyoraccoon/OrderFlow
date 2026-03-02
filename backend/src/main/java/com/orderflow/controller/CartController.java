package com.orderflow.controller;

import com.orderflow.dto.CartItemDto;
import com.orderflow.model.dynamo.CartItem;
import com.orderflow.service.CartService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/cart")
@RequiredArgsConstructor
public class CartController {
    private final CartService cartService;

    @GetMapping("/{userId}")
    public ResponseEntity<List<CartItem>> getCart(@PathVariable String userId) {
        return ResponseEntity.ok(cartService.getCart(userId));
    }

    @PostMapping("/{userId}/items")
    public ResponseEntity<Void> addItem(@PathVariable String userId, @RequestBody CartItemDto dto) {
        cartService.addItem(userId, dto);
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }

    @PutMapping("/{userId}/items/{itemId}")
    public ResponseEntity<Void> updateItem(
            @PathVariable String userId,
            @PathVariable String itemId,
            @RequestParam int quantity) {
        cartService.updateQuantity(userId, itemId, quantity);
        return ResponseEntity.ok().build();
    }

    @DeleteMapping("/{userId}/items/{itemId}")
    public ResponseEntity<Void> removeItem(@PathVariable String userId, @PathVariable String itemId) {
        cartService.removeItem(userId, itemId);
        return ResponseEntity.noContent().build();
    }
}
