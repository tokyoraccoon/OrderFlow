package com.orderflow.service;

import com.orderflow.dto.CategoryRevenue;
import com.orderflow.dto.DashboardStats;
import com.orderflow.dto.OrderAnalytics;
import com.orderflow.dto.OrderResponse;
import com.orderflow.model.document.OrderDocument;
import com.orderflow.repository.mongo.OrderRepository;
import com.orderflow.repository.postgres.ProductRepository;
import com.orderflow.repository.postgres.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.bson.Document;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.aggregation.Aggregation;
import org.springframework.data.mongodb.core.aggregation.AggregationResults;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class AnalyticsService {

    private final OrderRepository orderRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final MongoTemplate mongoTemplate;

    public DashboardStats getDashboardStats() {
        long totalOrders = orderRepository.count();

        BigDecimal totalRevenue = calculateTotalRevenue();

        long activeUsers = userRepository.count();

        List<OrderResponse> recentOrders = orderRepository.findTop10ByOrderByCreatedAtDesc().stream()
                .map(OrderResponse::fromDocument)
                .collect(Collectors.toList());

        return DashboardStats.builder()
                .totalOrders(totalOrders)
                .totalRevenue(totalRevenue)
                .activeUsers(activeUsers)
                .recentOrders(recentOrders)
                .build();
    }

    public List<OrderAnalytics> getOrderAnalytics(int days) {
        LocalDateTime startDate = LocalDateTime.now().minusDays(days);

        List<OrderDocument> recentOrders = orderRepository.findAll().stream()
                .filter(o -> o.getCreatedAt() != null && o.getCreatedAt().isAfter(startDate))
                .collect(Collectors.toList());

        Map<LocalDate, List<OrderDocument>> ordersByDate = recentOrders.stream()
                .collect(Collectors.groupingBy(o -> o.getCreatedAt().toLocalDate()));

        List<OrderAnalytics> result = new ArrayList<>();
        for (int i = days - 1; i >= 0; i--) {
            LocalDate date = LocalDate.now().minusDays(i);
            List<OrderDocument> dailyOrders = ordersByDate.getOrDefault(date, List.of());

            long count = dailyOrders.size();
            BigDecimal revenue = dailyOrders.stream()
                    .map(OrderDocument::getTotalAmount)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            result.add(OrderAnalytics.builder()
                    .date(date.toString())
                    .orders(count)
                    .revenue(revenue)
                    .build());
        }
        return result;
    }

    public List<CategoryRevenue> getCategoryRevenue() {
        List<OrderDocument> allOrders = orderRepository.findAll();
        List<com.orderflow.model.entity.Product> allProducts = productRepository.findAll();

        Map<String, String> productCategoryMap = allProducts.stream()
                .collect(Collectors.toMap(p -> p.getId().toString(), com.orderflow.model.entity.Product::getCategory));

        Map<String, BigDecimal> revenueByCategory = new HashMap<>();

        for (OrderDocument order : allOrders) {
            if (order.getItems() != null) {
                for (OrderDocument.OrderItem item : order.getItems()) {
                    String category = productCategoryMap.getOrDefault(item.getProductId(), "Unknown");
                    BigDecimal itemRevenue = item.getPrice().multiply(BigDecimal.valueOf(item.getQuantity()));

                    revenueByCategory.merge(category, itemRevenue, BigDecimal::add);
                }
            }
        }

        return revenueByCategory.entrySet().stream()
                .map(e -> CategoryRevenue.builder()
                        .category(e.getKey())
                        .revenue(e.getValue())
                        .build())
                .sorted((a, b) -> b.getRevenue().compareTo(a.getRevenue()))
                .collect(Collectors.toList());
    }

    private BigDecimal calculateTotalRevenue() {
        Aggregation aggregation = Aggregation.newAggregation(
                Aggregation.group().sum("totalAmount").as("totalRevenue"));

        AggregationResults<Document> results = mongoTemplate.aggregate(
                aggregation, "orders", Document.class);

        Document result = results.getUniqueMappedResult();
        if (result != null && result.get("totalRevenue") != null) {
            Number revenue = result.get("totalRevenue", Number.class);
            return BigDecimal.valueOf(revenue.doubleValue());
        }
        return BigDecimal.ZERO;
    }
}
