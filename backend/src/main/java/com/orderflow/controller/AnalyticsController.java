package com.orderflow.controller;

import com.orderflow.dto.DashboardStats;
import com.orderflow.service.AnalyticsService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/analytics")
@RequiredArgsConstructor
public class AnalyticsController {
    private final AnalyticsService analyticsService;

    @GetMapping("/dashboard")
    public ResponseEntity<DashboardStats> getDashboard() {
        return ResponseEntity.ok(analyticsService.getDashboardStats());
    }

    @GetMapping("/orders")
    public ResponseEntity<List<com.orderflow.dto.OrderAnalytics>> getOrderAnalytics(
            @RequestParam(defaultValue = "7") int days) {
        return ResponseEntity.ok(analyticsService.getOrderAnalytics(days));
    }

    @GetMapping("/revenue/categories")
    public ResponseEntity<List<com.orderflow.dto.CategoryRevenue>> getCategoryRevenue() {
        return ResponseEntity.ok(analyticsService.getCategoryRevenue());
    }
}
