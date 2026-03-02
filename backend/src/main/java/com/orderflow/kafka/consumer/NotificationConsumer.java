package com.orderflow.kafka.consumer;

import com.orderflow.service.NotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
@Slf4j
public class NotificationConsumer {

    private final NotificationService notificationService;

    @KafkaListener(topics = "order-events", groupId = "notification-group")
    public void handleOrderEvent(Map<String, Object> event) {
        String orderId = (String) event.get("orderId");
        String status = (String) event.get("status");
        log.info("Notification consumer received event for order {}: status={}", orderId, status);

        notificationService.notifyOrderUpdate(orderId, status);
    }
}
