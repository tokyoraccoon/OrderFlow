import { useState, useEffect, useCallback } from 'react';
import type { Order, OrderEvent } from '@/types';
import * as ordersApi from '@/api/orders';
import { mockOrders } from '@/data/mockData';

export function useOrders(userId?: string) {
  const [orders, setOrders] = useState<Order[]>(mockOrders);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchOrders = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await ordersApi.getOrders(userId);
      setOrders(data);
    } catch {
      setOrders(mockOrders);
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  return { orders, isLoading, error, refetch: fetchOrders };
}

export function useOrderEvents(orderId: string | null) {
  const [events, setEvents] = useState<OrderEvent[]>([]);

  useEffect(() => {
    if (!orderId) return;

    const unsubscribe = ordersApi.subscribeToOrderEvents(
      orderId,
      (event) => {
        setEvents((prev) => [...prev, event]);
      },
      () => {
        // SSE connection error - use mock events
      },
    );

    return unsubscribe;
  }, [orderId]);

  return { events };
}
