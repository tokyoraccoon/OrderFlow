import client from './client';
import type { CartItem } from '@/types';

export async function getCart(userId: string): Promise<CartItem[]> {
  const { data } = await client.get<CartItem[]>(`/cart/${userId}`);
  return data;
}

export async function addToCart(userId: string, item: {
  productId: string;
  productName: string;
  price: number;
  quantity: number;
}): Promise<CartItem> {
  const { data } = await client.post<CartItem>(`/cart/${userId}`, item);
  return data;
}

export async function updateCartItem(userId: string, itemId: string, quantity: number): Promise<CartItem> {
  const { data } = await client.put<CartItem>(`/cart/${userId}/${itemId}`, { quantity });
  return data;
}

export async function removeCartItem(userId: string, itemId: string): Promise<void> {
  await client.delete(`/cart/${userId}/${itemId}`);
}
