import client from './client';
import type { DashboardStats, OrderAnalytics, CategoryRevenue } from '@/types';

export async function getDashboardStats(): Promise<DashboardStats> {
  const { data } = await client.get<DashboardStats>('/analytics/dashboard');
  return data;
}

export async function getOrderAnalytics(days: number = 7): Promise<OrderAnalytics[]> {
  const { data } = await client.get<OrderAnalytics[]>(`/analytics/orders?days=${days}`);
  return data;
}

export async function getRevenueByCategory(): Promise<CategoryRevenue[]> {
  const { data } = await client.get<CategoryRevenue[]>('/analytics/revenue/categories');
  return data;
}
