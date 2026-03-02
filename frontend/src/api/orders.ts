import client from './client';
import type { Order, OrderEvent } from '@/types';

export async function createOrder(order: {
  userId: string;
  items: { productId: string; quantity: number }[];
  shippingAddress: string;
}): Promise<Order> {
  const { data } = await client.post<Order>('/orders', order);
  return data;
}

export async function getOrders(userId?: string): Promise<Order[]> {
  const params = userId ? `?userId=${userId}` : '';
  const { data } = await client.get<Order[]>(`/orders${params}`);
  return data;
}

export async function getOrder(id: string): Promise<Order> {
  const { data } = await client.get<Order>(`/orders/${id}`);
  return data;
}

export function subscribeToOrderEvents(
  orderId: string,
  onEvent: (event: OrderEvent) => void,
  onError?: (error: Event) => void,
): () => void {
  const eventSource = new EventSource(`/api/orders/${orderId}/events`);

  eventSource.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data) as OrderEvent;
      onEvent(data);
    } catch {
      console.error('Failed to parse SSE event');
    }
  };

  eventSource.onerror = (error) => {
    onError?.(error);
    eventSource.close();
  };

  return () => eventSource.close();
}
