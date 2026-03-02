import { useState, useEffect, useCallback } from 'react';
import type { Product } from '@/types';
import * as productsApi from '@/api/products';
import { mockProducts } from '@/data/mockData';

export function useProducts(category?: string, search?: string) {
  const [products, setProducts] = useState<Product[]>(mockProducts);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchProducts = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await productsApi.getProducts(category, search);
      setProducts(data);
    } catch {
      // Use mock data as fallback
      let filtered = mockProducts;
      if (category && category !== 'All') {
        filtered = filtered.filter((p) => p.category === category);
      }
      if (search) {
        const q = search.toLowerCase();
        filtered = filtered.filter(
          (p) => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q),
        );
      }
      setProducts(filtered);
    } finally {
      setIsLoading(false);
    }
  }, [category, search]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  return { products, isLoading, error, refetch: fetchProducts };
}

export function useProduct(id: string | null) {
  const [product, setProduct] = useState<Product | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setProduct(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    productsApi
      .getProduct(id)
      .then(setProduct)
      .catch(() => {
        const mock = mockProducts.find((p) => p.id === id) || null;
        setProduct(mock);
      })
      .finally(() => setIsLoading(false));
  }, [id]);

  return { product, isLoading, error };
}
