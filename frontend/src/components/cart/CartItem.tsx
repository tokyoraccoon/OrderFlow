import { Minus, Plus, Trash2, Package } from 'lucide-react';
import type { CartItem } from '@/types';
import { formatCurrency } from '@/utils/format';
import { useCartStore } from '@/store/cartStore';
import { cn } from '@/utils/cn';

interface CartItemRowProps {
  item: CartItem;
  compact?: boolean;
}

export default function CartItemRow({ item, compact = false }: CartItemRowProps) {
  const { updateQuantity, removeItem } = useCartStore();

  return (
    <div className={cn(
      'flex gap-4 rounded-xl bg-gray-50 dark:bg-gray-800/50 transition-all duration-200',
      compact ? 'p-3' : 'p-4',
    )}>
      {/* Product thumbnail */}
      <div className="flex-shrink-0 h-16 w-16 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center">
        <Package className="h-6 w-6 text-white/50" />
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <h4 className="text-sm font-medium text-gray-900 dark:text-white truncate">
          {item.productName}
        </h4>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
          {formatCurrency(item.price)}
        </p>

        {/* Quantity controls */}
        <div className="flex items-center gap-3 mt-2">
          <div className="flex items-center gap-1 bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700">
            <button
              onClick={() => updateQuantity(item.itemId, item.quantity - 1)}
              className="p-1.5 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="px-2 text-sm font-medium text-gray-900 dark:text-white min-w-[20px] text-center">
              {item.quantity}
            </span>
            <button
              onClick={() => updateQuantity(item.itemId, item.quantity + 1)}
              className="p-1.5 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            onClick={() => removeItem(item.itemId)}
            className="p-1.5 text-gray-400 hover:text-red-500 transition-colors"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Line total */}
      <div className="flex-shrink-0 text-right">
        <p className="text-sm font-semibold text-gray-900 dark:text-white">
          {formatCurrency(item.price * item.quantity)}
        </p>
      </div>
    </div>
  );
}
