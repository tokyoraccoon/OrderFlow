package com.orderflow.dto;

import com.orderflow.model.document.OrderDocument;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class OrderResponse {
    private String id;
    private String userId;
    private List<OrderItemResponse> items;
    private BigDecimal totalAmount;
    private String status;
    private ShippingAddressResponse shippingAddress;
    private List<TimelineEvent> timeline;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class OrderItemResponse {
        private String productId;
        private String productName;
        private BigDecimal price;
        private int quantity;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class ShippingAddressResponse {
        private String street;
        private String city;
        private String state;
        private String zipCode;
        private String country;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class TimelineEvent {
        private String status;
        private LocalDateTime timestamp;
        private String message;
    }

    public static OrderResponse fromDocument(OrderDocument doc) {
        return OrderResponse.builder()
                .id(doc.getId())
                .userId(doc.getUserId())
                .items(doc.getItems() != null
                        ? doc.getItems().stream()
                            .map(item -> OrderItemResponse.builder()
                                    .productId(item.getProductId())
                                    .productName(item.getProductName())
                                    .price(item.getPrice())
                                    .quantity(item.getQuantity())
                                    .build())
                            .collect(Collectors.toList())
                        : List.of())
                .totalAmount(doc.getTotalAmount())
                .status(doc.getStatus())
                .shippingAddress(doc.getShippingAddress() != null
                        ? ShippingAddressResponse.builder()
                            .street(doc.getShippingAddress().getStreet())
                            .city(doc.getShippingAddress().getCity())
                            .state(doc.getShippingAddress().getState())
                            .zipCode(doc.getShippingAddress().getZipCode())
                            .country(doc.getShippingAddress().getCountry())
                            .build()
                        : null)
                .timeline(doc.getTimeline() != null
                        ? doc.getTimeline().stream()
                            .map(event -> TimelineEvent.builder()
                                    .status(event.getStatus())
                                    .timestamp(event.getTimestamp())
                                    .message(event.getMessage())
                                    .build())
                            .collect(Collectors.toList())
                        : List.of())
                .createdAt(doc.getCreatedAt())
                .updatedAt(doc.getUpdatedAt())
                .build();
    }
}
