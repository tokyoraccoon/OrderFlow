package com.orderflow.kafka.producer;

import com.orderflow.model.document.OrderDocument;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.Map;

@Component
@RequiredArgsConstructor
@Slf4j
public class OrderEventProducer {
    private final KafkaTemplate<String, Object> kafkaTemplate;
    private static final String TOPIC = "order-events";

    public void publishOrderEvent(OrderDocument order) {
        Map<String, Object> event = new HashMap<>();
        event.put("orderId", order.getId());
        event.put("userId", order.getUserId());
        event.put("status", order.getStatus());
        event.put("totalAmount", order.getTotalAmount());
        event.put("itemCount", order.getItems().size());
        event.put("timestamp", order.getCreatedAt().toString());

        kafkaTemplate.send(TOPIC, order.getId(), event);
        log.info("Published order event for order {}: status={}", order.getId(), order.getStatus());
    }
}
