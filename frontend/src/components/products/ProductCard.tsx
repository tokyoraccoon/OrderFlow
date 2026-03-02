import { motion } from 'framer-motion';
import { ShoppingCart, Package } from 'lucide-react';
import type { Product } from '@/types';
import { formatCurrency } from '@/utils/format';
import { cn } from '@/utils/cn';
import Badge from '@/components/common/Badge';
import Button from '@/components/common/Button';
import { useCartStore } from '@/store/cartStore';
import { useToast } from '@/components/common/Toast';
import { productGradients } from '@/data/mockData';

interface ProductCardProps {
  product: Product;
  index: number;
  onClick: (product: Product) => void;
}

export default function ProductCard({ product, index, onClick }: ProductCardProps) {
  const addItem = useCartStore((s) => s.addItem);
  const toast = useToast();
  const gradient = productGradients[product.category] || 'from-indigo-500 to-violet-600';

  const handleAddToCart = (e: React.MouseEvent) => {
    e.stopPropagation();
    addItem({
      productId: product.id,
      productName: product.name,
      price: product.price,
      quantity: 1,
    });
    toast.success('Added to cart', `${product.name} has been added to your cart`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.05 }}
      onClick={() => onClick(product)}
      className="group rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-hidden cursor-pointer card-hover"
    >
      {/* Image placeholder with gradient */}
      <div className={cn('relative h-48 bg-gradient-to-br', gradient, 'flex items-center justify-center overflow-hidden')}>
        <Package className="h-16 w-16 text-white/30" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />

        {/* Stock indicator */}
        <div className="absolute top-3 right-3">
          {product.stock > 50 ? (
            <Badge variant="success" dot>In Stock</Badge>
          ) : product.stock > 0 ? (
            <Badge variant="warning" dot>Low Stock ({product.stock})</Badge>
          ) : (
            <Badge variant="danger" dot>Out of Stock</Badge>
          )}
        </div>

        {/* Hover overlay */}
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-300" />
      </div>

      {/* Content */}
      <div className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-gray-900 dark:text-white truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
              {product.name}
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">
              {product.description}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="purple">{product.category}</Badge>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-gray-800">
          <span className="text-lg font-bold text-gray-900 dark:text-white">
            {formatCurrency(product.price)}
          </span>
          <Button
            size="sm"
            onClick={handleAddToCart}
            disabled={product.stock === 0}
            leftIcon={<ShoppingCart className="h-4 w-4" />}
          >
            Add
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
