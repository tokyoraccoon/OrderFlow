package com.orderflow.repository.mongo;

import com.orderflow.model.document.ProductReview;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;

public interface ProductReviewRepository extends MongoRepository<ProductReview, String> {
    List<ProductReview> findByProductId(String productId);
    List<ProductReview> findByUserId(String userId);
}
