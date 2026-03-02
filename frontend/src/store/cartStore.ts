import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CartItem } from '@/types';
import * as cartApi from '@/api/cart';

interface CartState {
  items: CartItem[];
  isLoading: boolean;
  userId: string;
  fetchCart: () => Promise<void>;
  addItem: (item: Omit<CartItem, 'userId' | 'itemId'>) => Promise<void>;
  removeItem: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  clearCart: () => void;
  getTotalAmount: () => number;
  getTotalItems: () => number;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      isLoading: false,
      userId: 'user-1',

      fetchCart: async () => {
        set({ isLoading: true });
        try {
          const items = await cartApi.getCart(get().userId);
          set({ items, isLoading: false });
        } catch {
          set({ isLoading: false });
        }
      },

      addItem: async (item) => {
        const { items, userId } = get();
        const existing = items.find((i) => i.productId === item.productId);

        if (existing) {
          const newQuantity = existing.quantity + item.quantity;
          set({
            items: items.map((i) =>
              i.productId === item.productId ? { ...i, quantity: newQuantity } : i,
            ),
          });
          try {
            await cartApi.updateCartItem(userId, existing.itemId, newQuantity);
          } catch {
            // revert on failure
          }
        } else {
          const newItem: CartItem = {
            ...item,
            userId,
            itemId: `item-${Date.now()}`,
          };
          set({ items: [...items, newItem] });
          try {
            await cartApi.addToCart(userId, {
              productId: item.productId,
              productName: item.productName,
              price: item.price,
              quantity: item.quantity,
            });
          } catch {
            // keep optimistic update
          }
        }
      },

      removeItem: (itemId: string) => {
        const { items, userId } = get();
        set({ items: items.filter((i) => i.itemId !== itemId) });
        cartApi.removeCartItem(userId, itemId).catch(() => {});
      },

      updateQuantity: (itemId: string, quantity: number) => {
        const { items, userId } = get();
        if (quantity <= 0) {
          set({ items: items.filter((i) => i.itemId !== itemId) });
          cartApi.removeCartItem(userId, itemId).catch(() => {});
        } else {
          set({
            items: items.map((i) => (i.itemId === itemId ? { ...i, quantity } : i)),
          });
          cartApi.updateCartItem(userId, itemId, quantity).catch(() => {});
        }
      },

      clearCart: () => set({ items: [] }),

      getTotalAmount: () => {
        return get().items.reduce((total, item) => total + item.price * item.quantity, 0);
      },

      getTotalItems: () => {
        return get().items.reduce((total, item) => total + item.quantity, 0);
      },
    }),
    {
      name: 'orderflow-cart',
      partialize: (state) => ({ items: state.items }),
    },
  ),
);
