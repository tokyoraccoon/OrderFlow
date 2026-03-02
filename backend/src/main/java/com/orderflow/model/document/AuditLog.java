package com.orderflow.model.document;

import lombok.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.LocalDateTime;
import java.util.Map;

@Document("audit_logs")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AuditLog {

    @Id
    private String id;

    private String action;

    private String entityType;

    private String entityId;

    private String userId;

    private Map<String, Object> details;

    private LocalDateTime timestamp;
}
