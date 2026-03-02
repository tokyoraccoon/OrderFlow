import { Package, ShoppingCart, Star, Truck, Shield } from 'lucide-react';
import type { Product } from '@/types';
import { formatCurrency } from '@/utils/format';
import { cn } from '@/utils/cn';
import Modal from '@/components/common/Modal';
import Button from '@/components/common/Button';
import Badge from '@/components/common/Badge';
import { useCartStore } from '@/store/cartStore';
import { useToast } from '@/components/common/Toast';
import { productGradients } from '@/data/mockData';

interface ProductDetailProps {
  product: Product | null;
  isOpen: boolean;
  onClose: () => void;
}

const mockReviews = [
  { id: 1, user: 'Alex M.', rating: 5, comment: 'Excellent quality! Exceeded my expectations.', date: '2024-02-15' },
  { id: 2, user: 'Sarah K.', rating: 4, comment: 'Great product, fast shipping. Would recommend.', date: '2024-02-10' },
  { id: 3, user: 'James R.', rating: 5, comment: 'Perfect for what I needed. Very satisfied.', date: '2024-02-05' },
];

export default function ProductDetail({ product, isOpen, onClose }: ProductDetailProps) {
  const addItem = useCartStore((s) => s.addItem);
  const toast = useToast();

  if (!product) return null;

  const gradient = productGradients[product.category] || 'from-indigo-500 to-violet-600';

  const handleAddToCart = () => {
    addItem({
      productId: product.id,
      productName: product.name,
      price: product.price,
      quantity: 1,
    });
    toast.success('Added to cart', `${product.name} has been added to your cart`);
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={product.name} size="lg">
      <div className="space-y-6">
        {/* Image & Info */}
        <div className="flex flex-col md:flex-row gap-6">
          {/* Image */}
          <div className={cn('w-full md:w-1/2 h-64 rounded-xl bg-gradient-to-br flex items-center justify-center', gradient)}>
            <Package className="h-20 w-20 text-white/30" />
          </div>

          {/* Info */}
          <div className="flex-1 space-y-4">
            <div className="flex items-center gap-2">
              <Badge variant="purple">{product.category}</Badge>
              {product.stock > 50 ? (
                <Badge variant="success" dot>In Stock</Badge>
              ) : product.stock > 0 ? (
                <Badge variant="warning" dot>Low Stock ({product.stock} left)</Badge>
              ) : (
                <Badge variant="danger" dot>Out of Stock</Badge>
              )}
            </div>

            <p className="text-2xl font-bold text-gray-900 dark:text-white">
              {formatCurrency(product.price)}
            </p>

            <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
              {product.description}
            </p>

            {/* Features */}
            <div className="flex flex-col gap-2 pt-2">
              <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                <Truck className="h-4 w-4 text-indigo-500" />
                <span>Free shipping on orders over $50</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                <Shield className="h-4 w-4 text-indigo-500" />
                <span>30-day return policy</span>
              </div>
            </div>

            <Button
              onClick={handleAddToCart}
              disabled={product.stock === 0}
              leftIcon={<ShoppingCart className="h-4 w-4" />}
              size="lg"
              className="w-full mt-4"
            >
              Add to Cart
            </Button>
          </div>
        </div>

        {/* Reviews */}
        <div className="border-t border-gray-200 dark:border-gray-800 pt-6">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Customer Reviews</h3>
          <div className="space-y-4">
            {mockReviews.map((review) => (
              <div key={review.id} className="p-4 rounded-lg bg-gray-50 dark:bg-gray-800/50 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-900 dark:text-white">{review.user}</span>
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={cn(
                            'h-3.5 w-3.5',
                            i < review.rating
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-gray-300 dark:text-gray-600',
                          )}
                        />
                      ))}
                    </div>
                  </div>
                  <span className="text-xs text-gray-500 dark:text-gray-400">{review.date}</span>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400">{review.comment}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
