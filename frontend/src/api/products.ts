import client from './client';
import type { Product } from '@/types';

export async function getProducts(category?: string, search?: string): Promise<Product[]> {
  const params = new URLSearchParams();
  if (category) params.append('category', category);
  if (search) params.append('search', search);

  const { data } = await client.get<Product[]>(`/products?${params.toString()}`);
  return data;
}

export async function getProduct(id: string): Promise<Product> {
  const { data } = await client.get<Product>(`/products/${id}`);
  return data;
}

export async function createProduct(product: Omit<Product, 'id' | 'createdAt'>): Promise<Product> {
  const { data } = await client.post<Product>('/products', product);
  return data;
}

export async function updateProduct(id: string, product: Partial<Product>): Promise<Product> {
  const { data } = await client.put<Product>(`/products/${id}`, product);
  return data;
}
