package com.orderflow.repository.mongo;

import com.orderflow.model.document.OrderDocument;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;

public interface OrderRepository extends MongoRepository<OrderDocument, String> {
    List<OrderDocument> findByUserId(String userId);
    List<OrderDocument> findByStatus(String status);
    long countByStatus(String status);
    List<OrderDocument> findTop10ByOrderByCreatedAtDesc();
}
