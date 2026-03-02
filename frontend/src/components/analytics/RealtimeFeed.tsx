import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Radio, ShoppingCart, Package, Bell, CreditCard } from 'lucide-react';
import type { KafkaEvent } from '@/types';
import { formatRelativeTime } from '@/utils/format';
import Card from '@/components/common/Card';
import { cn } from '@/utils/cn';
import { mockKafkaEvents } from '@/data/mockData';

const typeConfig: Record<string, { icon: typeof Radio; color: string; bgColor: string }> = {
  ORDER: { icon: ShoppingCart, color: 'text-blue-500', bgColor: 'bg-blue-100 dark:bg-blue-900/30' },
  INVENTORY: { icon: Package, color: 'text-amber-500', bgColor: 'bg-amber-100 dark:bg-amber-900/30' },
  NOTIFICATION: { icon: Bell, color: 'text-violet-500', bgColor: 'bg-violet-100 dark:bg-violet-900/30' },
  PAYMENT: { icon: CreditCard, color: 'text-emerald-500', bgColor: 'bg-emerald-100 dark:bg-emerald-900/30' },
};

export default function RealtimeFeed() {
  const [events, setEvents] = useState<KafkaEvent[]>(mockKafkaEvents.slice(0, 6));
  const [isLive, setIsLive] = useState(true);

  // Simulate new events coming in
  useEffect(() => {
    if (!isLive) return;

    const messages = [
      'New order placed by user-3 - $127.50',
      'Payment processed for ord-new-001 - $89.99',
      'Stock updated: Yoga Mat Premium -> 148 units',
      'Email notification sent: Order shipped',
      'Order ord-xyz confirmed by system',
      'Inventory alert: Low stock on Bluetooth Speaker',
    ];

    const types: KafkaEvent['type'][] = ['ORDER', 'PAYMENT', 'INVENTORY', 'NOTIFICATION', 'ORDER', 'INVENTORY'];
    const topics = ['order-events', 'payment-events', 'inventory-events', 'notification-events'];

    let index = 0;
    const interval = setInterval(() => {
      const newEvent: KafkaEvent = {
        id: `evt-live-${Date.now()}`,
        topic: topics[index % topics.length],
        message: messages[index % messages.length],
        timestamp: new Date().toISOString(),
        type: types[index % types.length],
      };

      setEvents((prev) => [newEvent, ...prev.slice(0, 9)]);
      index++;
    }, 4000);

    return () => clearInterval(interval);
  }, [isLive]);

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="flex items-center justify-between p-6 pb-4">
        <div className="flex items-center gap-3">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Realtime Event Feed</h3>
          <div className="flex items-center gap-1.5">
            <span className={cn('h-2 w-2 rounded-full', isLive ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400')} />
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              {isLive ? 'LIVE' : 'PAUSED'}
            </span>
          </div>
        </div>
        <button
          onClick={() => setIsLive(!isLive)}
          className={cn(
            'px-3 py-1.5 rounded-lg text-xs font-medium transition-all',
            isLive
              ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400'
              : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400',
          )}
        >
          {isLive ? 'Pause' : 'Resume'}
        </button>
      </div>

      <div className="max-h-[400px] overflow-y-auto">
        <AnimatePresence initial={false}>
          {events.map((event) => {
            const config = typeConfig[event.type] || typeConfig.ORDER;
            const Icon = config.icon;

            return (
              <motion.div
                key={event.id}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.3 }}
                className="border-t border-gray-100 dark:border-gray-800"
              >
                <div className="flex items-center gap-3 px-6 py-3 hover:bg-gray-50 dark:hover:bg-gray-800/30 transition-colors">
                  <div className={cn('flex-shrink-0 p-1.5 rounded-lg', config.bgColor)}>
                    <Icon className={cn('h-4 w-4', config.color)} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-700 dark:text-gray-300 truncate">{event.message}</p>
                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{event.topic}</p>
                  </div>
                  <span className="flex-shrink-0 text-xs text-gray-400 dark:text-gray-500">
                    {formatRelativeTime(event.timestamp)}
                  </span>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </Card>
  );
}
