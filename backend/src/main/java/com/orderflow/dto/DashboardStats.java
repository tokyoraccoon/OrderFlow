package com.orderflow.dto;

import lombok.*;

import java.math.BigDecimal;
import java.util.List;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class DashboardStats {
    private long totalOrders;
    private BigDecimal totalRevenue;
    private long activeUsers;
    private List<OrderResponse> recentOrders;
}
