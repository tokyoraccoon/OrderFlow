import { create } from 'zustand';
import type { Order } from '@/types';
import * as ordersApi from '@/api/orders';

interface OrderState {
  orders: Order[];
  currentOrder: Order | null;
  isLoading: boolean;
  error: string | null;
  fetchOrders: (userId?: string) => Promise<void>;
  fetchOrder: (id: string) => Promise<void>;
  createOrder: (order: {
    userId: string;
    items: { productId: string; quantity: number }[];
    shippingAddress: string;
  }) => Promise<Order>;
  setCurrentOrder: (order: Order | null) => void;
}

export const useOrderStore = create<OrderState>()((set) => ({
  orders: [],
  currentOrder: null,
  isLoading: false,
  error: null,

  fetchOrders: async (userId?: string) => {
    set({ isLoading: true, error: null });
    try {
      const orders = await ordersApi.getOrders(userId);
      set({ orders, isLoading: false });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to fetch orders',
        isLoading: false,
      });
    }
  },

  fetchOrder: async (id: string) => {
    set({ isLoading: true, error: null });
    try {
      const order = await ordersApi.getOrder(id);
      set({ currentOrder: order, isLoading: false });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to fetch order',
        isLoading: false,
      });
    }
  },

  createOrder: async (orderData) => {
    set({ isLoading: true, error: null });
    try {
      const order = await ordersApi.createOrder(orderData);
      set((state) => ({
        orders: [order, ...state.orders],
        currentOrder: order,
        isLoading: false,
      }));
      return order;
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to create order',
        isLoading: false,
      });
      throw err;
    }
  },

  setCurrentOrder: (order: Order | null) => set({ currentOrder: order }),
}));
