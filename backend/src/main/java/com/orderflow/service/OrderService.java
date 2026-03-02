package com.orderflow.service;

import com.orderflow.dto.CreateOrderRequest;
import com.orderflow.dto.OrderResponse;
import com.orderflow.exception.ResourceNotFoundException;
import com.orderflow.kafka.producer.OrderEventProducer;
import com.orderflow.model.document.AuditLog;
import com.orderflow.model.document.OrderDocument;
import com.orderflow.repository.mongo.AuditLogRepository;
import com.orderflow.repository.mongo.OrderRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class OrderService {

        private final OrderRepository orderRepository;
        private final OrderEventProducer orderEventProducer;
        private final AuditLogRepository auditLogRepository;

        public OrderResponse createOrder(CreateOrderRequest request) {
                List<OrderDocument.OrderItem> items = request.getItems().stream()
                                .map(dto -> OrderDocument.OrderItem.builder()
                                                .productId(dto.getProductId())
                                                .productName(dto.getName())
                                                .price(dto.getPrice())
                                                .quantity(dto.getQuantity())
                                                .build())
                                .collect(Collectors.toList());

                BigDecimal totalAmount = items.stream()
                                .map(item -> item.getPrice().multiply(BigDecimal.valueOf(item.getQuantity())))
                                .reduce(BigDecimal.ZERO, BigDecimal::add);

                OrderDocument.ShippingAddress shippingAddress = null;
                if (request.getShippingAddress() != null) {
                        shippingAddress = OrderDocument.ShippingAddress.builder()
                                        .street(request.getShippingAddress().getStreet())
                                        .city(request.getShippingAddress().getCity())
                                        .state(request.getShippingAddress().getState())
                                        .zipCode(request.getShippingAddress().getZipCode())
                                        .country(request.getShippingAddress().getCountry())
                                        .build();
                }

                OrderDocument.OrderEvent initialEvent = OrderDocument.OrderEvent.builder()
                                .status("PENDING")
                                .timestamp(LocalDateTime.now())
                                .message("Order created")
                                .build();

                OrderDocument order = OrderDocument.builder()
                                .userId(request.getUserId())
                                .items(items)
                                .totalAmount(totalAmount)
                                .status("PENDING")
                                .shippingAddress(shippingAddress)
                                .timeline(new ArrayList<>(List.of(initialEvent)))
                                .build();

                order = orderRepository.save(order);
                log.info("Created order {} for user {}", order.getId(), order.getUserId());

                orderEventProducer.publishOrderEvent(order);

                AuditLog auditLog = AuditLog.builder()
                                .action("ORDER_CREATED")
                                .entityType("Order")
                                .entityId(order.getId())
                                .userId(request.getUserId())
                                .details(Map.of(
                                                "totalAmount", totalAmount.toString(),
                                                "itemCount", items.size(),
                                                "status", "PENDING"))
                                .timestamp(LocalDateTime.now())
                                .build();
                auditLogRepository.save(auditLog);

                return OrderResponse.fromDocument(order);
        }

        public List<OrderResponse> findAll() {
                return orderRepository.findAll().stream()
                                .map(OrderResponse::fromDocument)
                                .collect(Collectors.toList());
        }

        public OrderResponse findById(String id) {
                OrderDocument order = orderRepository.findById(id)
                                .orElseThrow(() -> new ResourceNotFoundException("Order not found: " + id));
                return OrderResponse.fromDocument(order);
        }

        public List<OrderResponse> findByUserId(String userId) {
                return orderRepository.findByUserId(userId).stream()
                                .map(OrderResponse::fromDocument)
                                .collect(Collectors.toList());
        }

        public List<OrderResponse> findByStatus(String status) {
                return orderRepository.findByStatus(status).stream()
                                .map(OrderResponse::fromDocument)
                                .collect(Collectors.toList());
        }

        public OrderResponse updateStatus(String id, String newStatus) {
                OrderDocument order = orderRepository.findById(id)
                                .orElseThrow(() -> new ResourceNotFoundException("Order not found: " + id));

                OrderDocument.OrderEvent statusEvent = OrderDocument.OrderEvent.builder()
                                .status(newStatus)
                                .timestamp(LocalDateTime.now())
                                .message("Order status updated to " + newStatus)
                                .build();

                if (order.getTimeline() == null) {
                        order.setTimeline(new ArrayList<>());
                }
                order.getTimeline().add(statusEvent);
                order.setStatus(newStatus);

                order = orderRepository.save(order);
                log.info("Updated order {} status to {}", id, newStatus);

                return OrderResponse.fromDocument(order);
        }
}
