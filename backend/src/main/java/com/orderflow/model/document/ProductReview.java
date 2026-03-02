package com.orderflow.model.document;

import lombok.*;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.LocalDateTime;

@Document("reviews")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductReview {

    @Id
    private String id;

    private String productId;

    private String userId;

    private int rating;

    private String comment;

    @CreatedDate
    private LocalDateTime createdAt;
}
