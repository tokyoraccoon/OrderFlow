package com.orderflow.service;

import com.orderflow.model.document.AuditLog;
import com.orderflow.repository.mongo.AuditLogRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class NotificationService {

    private final AuditLogRepository auditLogRepository;

    public void notifyOrderUpdate(String orderId, String status) {
        log.info("Sending notification for order {}: status updated to {}", orderId, status);

        AuditLog auditLog = AuditLog.builder()
                .action("ORDER_NOTIFICATION")
                .entityType("Order")
                .entityId(orderId)
                .details(Map.of(
                        "status", status,
                        "notificationType", "ORDER_UPDATE",
                        "channel", "LOG"
                ))
                .timestamp(LocalDateTime.now())
                .build();
        auditLogRepository.save(auditLog);

        log.info("Notification sent and audit log saved for order {} with status {}", orderId, status);
    }
}
