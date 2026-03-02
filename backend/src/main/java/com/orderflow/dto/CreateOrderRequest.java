package com.orderflow.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import lombok.*;
import java.math.BigDecimal;
import java.util.List;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class CreateOrderRequest {
    @NotBlank
    private String userId;
    @NotEmpty @Valid
    private List<OrderItemDto> items;
    @Valid
    private ShippingAddressDto shippingAddress;

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class OrderItemDto {
        @NotBlank private String productId;
        @NotBlank private String name;
        private BigDecimal price;
        private int quantity;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class ShippingAddressDto {
        private String street;
        private String city;
        private String state;
        private String zipCode;
        private String country;
    }
}
