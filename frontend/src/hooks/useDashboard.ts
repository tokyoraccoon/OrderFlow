import { useState, useEffect, useCallback } from 'react';
import type { DashboardStats, OrderAnalytics, CategoryRevenue } from '@/types';
import * as analyticsApi from '@/api/analytics';
import { mockDashboardStats, mockOrderAnalytics, mockCategoryRevenue } from '@/data/mockData';

export function useDashboard() {
  const [stats, setStats] = useState<DashboardStats>(mockDashboardStats);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await analyticsApi.getDashboardStats();
      setStats(data);
    } catch {
      setStats(mockDashboardStats);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return { stats, isLoading, error, refetch: fetchStats };
}

export function useOrderAnalytics(days: number = 7) {
  const [analytics, setAnalytics] = useState<OrderAnalytics[]>(mockOrderAnalytics);
  const [isLoading, setIsLoading] = useState(false);

  const fetchAnalytics = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await analyticsApi.getOrderAnalytics(days);
      setAnalytics(data);
    } catch {
      setAnalytics(mockOrderAnalytics);
    } finally {
      setIsLoading(false);
    }
  }, [days]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  return { analytics, isLoading };
}

export function useCategoryRevenue() {
  const [revenue, setRevenue] = useState<CategoryRevenue[]>(mockCategoryRevenue);
  const [isLoading, setIsLoading] = useState(false);

  const fetchRevenue = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await analyticsApi.getRevenueByCategory();
      setRevenue(data);
    } catch {
      setRevenue(mockCategoryRevenue);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRevenue();
  }, [fetchRevenue]);

  return { revenue, isLoading };
}
