import { motion } from 'framer-motion';
import type { OrderEvent } from '@/types';
import { formatDateTime } from '@/utils/format';
import { cn } from '@/utils/cn';
import {
  Clock,
  CheckCircle,
  Truck,
  Package,
  XCircle,
  Settings,
} from 'lucide-react';

interface OrderTimelineProps {
  events: OrderEvent[];
}

const statusConfig: Record<string, { icon: typeof Clock; color: string; bgColor: string }> = {
  PENDING: { icon: Clock, color: 'text-amber-500', bgColor: 'bg-amber-500' },
  CONFIRMED: { icon: CheckCircle, color: 'text-blue-500', bgColor: 'bg-blue-500' },
  PROCESSING: { icon: Settings, color: 'text-violet-500', bgColor: 'bg-violet-500' },
  SHIPPED: { icon: Truck, color: 'text-indigo-500', bgColor: 'bg-indigo-500' },
  DELIVERED: { icon: Package, color: 'text-emerald-500', bgColor: 'bg-emerald-500' },
  CANCELLED: { icon: XCircle, color: 'text-red-500', bgColor: 'bg-red-500' },
};

export default function OrderTimeline({ events }: OrderTimelineProps) {
  return (
    <div className="relative space-y-0">
      {events.map((event, index) => {
        const config = statusConfig[event.status] || statusConfig.PENDING;
        const Icon = config.icon;
        const isLast = index === events.length - 1;

        return (
          <motion.div
            key={index}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3, delay: index * 0.1 }}
            className="relative flex gap-4 pb-8 last:pb-0"
          >
            {/* Vertical line */}
            {!isLast && (
              <div className="absolute left-[15px] top-[32px] bottom-0 w-[2px] bg-gray-200 dark:bg-gray-800" />
            )}

            {/* Dot */}
            <div className="relative flex-shrink-0">
              <div className={cn(
                'h-8 w-8 rounded-full flex items-center justify-center ring-4 ring-white dark:ring-gray-900',
                isLast ? config.bgColor : 'bg-gray-100 dark:bg-gray-800',
              )}>
                <Icon className={cn('h-4 w-4', isLast ? 'text-white' : config.color)} />
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0 pt-0.5">
              <div className="flex items-center justify-between gap-2">
                <p className={cn(
                  'text-sm font-medium',
                  isLast ? 'text-gray-900 dark:text-white' : 'text-gray-600 dark:text-gray-400',
                )}>
                  {event.status}
                </p>
                <span className="text-xs text-gray-500 dark:text-gray-500 flex-shrink-0">
                  {formatDateTime(event.timestamp)}
                </span>
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{event.message}</p>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
