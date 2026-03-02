import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, X } from 'lucide-react';
import OrderList from '@/components/orders/OrderList';
import OrderTimeline from '@/components/orders/OrderTimeline';
import OrderStatus from '@/components/orders/OrderStatus';
import Button from '@/components/common/Button';
import Badge, { getStatusVariant } from '@/components/common/Badge';
import Card from '@/components/common/Card';
import { useOrders } from '@/hooks/useOrders';
import { useToast } from '@/components/common/Toast';
import type { Order } from '@/types';
import { formatCurrency, formatOrderId, formatDate } from '@/utils/format';

export default function OrdersPage() {
  const { orders, isLoading } = useOrders();
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [isPlacing, setIsPlacing] = useState(false);
  const toast = useToast();

  const handlePlaceTestOrder = async () => {
    setIsPlacing(true);
    // Simulate order creation
    await new Promise((resolve) => setTimeout(resolve, 1500));
    toast.success('Order Placed', 'Test order has been created and is being processed via Kafka');
    setIsPlacing(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex items-center justify-between"
      >
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Orders</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Track and manage all orders in the system
          </p>
        </div>
        <Button
          onClick={handlePlaceTestOrder}
          isLoading={isPlacing}
          leftIcon={<Plus className="h-4 w-4" />}
        >
          Place Test Order
        </Button>
      </motion.div>

      {/* Content */}
      <div className="flex gap-6">
        {/* Order List */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="flex-1 min-w-0"
        >
          <OrderList
            orders={orders}
            isLoading={isLoading}
            onOrderClick={setSelectedOrder}
            selectedOrderId={selectedOrder?.id}
          />
        </motion.div>

        {/* Order Detail Panel */}
        <AnimatePresence>
          {selectedOrder && (
            <motion.div
              initial={{ opacity: 0, x: 20, width: 0 }}
              animate={{ opacity: 1, x: 0, width: 400 }}
              exit={{ opacity: 0, x: 20, width: 0 }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="flex-shrink-0"
            >
              <Card className="sticky top-24 overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                      Order {formatOrderId(selectedOrder.id)}
                    </h3>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      {formatDate(selectedOrder.createdAt)}
                    </p>
                  </div>
                  <button
                    onClick={() => setSelectedOrder(null)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Status */}
                <div className="mb-4">
                  <Badge variant={getStatusVariant(selectedOrder.status)} dot>
                    {selectedOrder.status}
                  </Badge>
                </div>

                {/* Status Stepper */}
                <div className="mb-6">
                  <OrderStatus currentStatus={selectedOrder.status} />
                </div>

                {/* Items */}
                <div className="mb-6">
                  <h4 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-3">Items</h4>
                  <div className="space-y-2">
                    {selectedOrder.items.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between py-2 px-3 rounded-lg bg-gray-50 dark:bg-gray-800/50">
                        <div>
                          <p className="text-sm font-medium text-gray-900 dark:text-white">{item.name}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">Qty: {item.quantity}</p>
                        </div>
                        <p className="text-sm font-medium text-gray-900 dark:text-white">
                          {formatCurrency(item.price * item.quantity)}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between mt-3 pt-3 border-t border-gray-200 dark:border-gray-800">
                    <span className="text-sm font-medium text-gray-500 dark:text-gray-400">Total</span>
                    <span className="text-lg font-bold text-gray-900 dark:text-white">
                      {formatCurrency(selectedOrder.totalAmount)}
                    </span>
                  </div>
                </div>

                {/* Timeline */}
                <div>
                  <h4 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-4">Timeline</h4>
                  <OrderTimeline events={selectedOrder.timeline} />
                </div>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
