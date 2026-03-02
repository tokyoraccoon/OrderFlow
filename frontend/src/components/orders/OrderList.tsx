import { motion } from 'framer-motion';
import type { Order } from '@/types';
import { formatCurrency, formatDate, formatOrderId } from '@/utils/format';
import Badge, { getStatusVariant } from '@/components/common/Badge';
import { SkeletonTable } from '@/components/common/Loader';
import { ChevronRight, Package } from 'lucide-react';
import { cn } from '@/utils/cn';

interface OrderListProps {
  orders: Order[];
  isLoading: boolean;
  onOrderClick: (order: Order) => void;
  selectedOrderId?: string | null;
}

export default function OrderList({ orders, isLoading, onOrderClick, selectedOrderId }: OrderListProps) {
  if (isLoading) {
    return <SkeletonTable rows={6} />;
  }

  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-gray-500 dark:text-gray-400">
        <Package className="h-12 w-12 mb-4 opacity-50" />
        <p className="text-lg font-medium">No orders yet</p>
        <p className="text-sm">Place your first order to get started</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800">
      {/* Header */}
      <div className="grid grid-cols-12 gap-4 px-4 py-3 bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
        <div className="col-span-2">Order ID</div>
        <div className="col-span-3">Date</div>
        <div className="col-span-2 text-center">Items</div>
        <div className="col-span-2 text-right">Total</div>
        <div className="col-span-2 text-center">Status</div>
        <div className="col-span-1" />
      </div>

      {/* Rows */}
      <div className="divide-y divide-gray-100 dark:divide-gray-800">
        {orders.map((order, index) => (
          <motion.div
            key={order.id}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3, delay: index * 0.03 }}
            onClick={() => onOrderClick(order)}
            className={cn(
              'grid grid-cols-12 gap-4 px-4 py-4 items-center cursor-pointer transition-all duration-200 hover:bg-gray-50 dark:hover:bg-gray-800/50',
              selectedOrderId === order.id && 'bg-indigo-50 dark:bg-indigo-900/10 border-l-2 border-l-indigo-500',
            )}
          >
            <div className="col-span-2">
              <span className="text-sm font-mono font-medium text-gray-900 dark:text-white">
                {formatOrderId(order.id)}
              </span>
            </div>
            <div className="col-span-3">
              <span className="text-sm text-gray-600 dark:text-gray-400">{formatDate(order.createdAt)}</span>
            </div>
            <div className="col-span-2 text-center">
              <span className="text-sm text-gray-600 dark:text-gray-400">
                {order.items.reduce((sum, item) => sum + item.quantity, 0)} items
              </span>
            </div>
            <div className="col-span-2 text-right">
              <span className="text-sm font-semibold text-gray-900 dark:text-white">
                {formatCurrency(order.totalAmount)}
              </span>
            </div>
            <div className="col-span-2 text-center">
              <Badge variant={getStatusVariant(order.status)} dot>
                {order.status}
              </Badge>
            </div>
            <div className="col-span-1 flex justify-end">
              <ChevronRight className="h-4 w-4 text-gray-400" />
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
