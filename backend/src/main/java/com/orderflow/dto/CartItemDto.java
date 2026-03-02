package com.orderflow.dto;

import lombok.*;

import java.math.BigDecimal;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class CartItemDto {
    private String productId;
    private String productName;
    private BigDecimal price;
    private int quantity;
}
