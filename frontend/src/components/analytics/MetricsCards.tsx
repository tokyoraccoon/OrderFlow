import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ShoppingCart, DollarSign, Users, TrendingUp } from 'lucide-react';
import type { DashboardStats } from '@/types';
import { formatCurrency, formatNumber } from '@/utils/format';
import { SkeletonMetrics } from '@/components/common/Loader';
import { cn } from '@/utils/cn';

interface MetricsCardsProps {
  stats: DashboardStats;
  isLoading: boolean;
}

interface MetricCardData {
  label: string;
  value: string;
  change: string;
  changeType: 'positive' | 'negative';
  icon: typeof ShoppingCart;
  color: string;
  bgColor: string;
}

function AnimatedCounter({ value, prefix = '' }: { value: number; prefix?: string }) {
  const [displayed, setDisplayed] = useState(0);

  useEffect(() => {
    const duration = 1000;
    const steps = 30;
    const stepValue = value / steps;
    let current = 0;
    const interval = setInterval(() => {
      current += stepValue;
      if (current >= value) {
        setDisplayed(value);
        clearInterval(interval);
      } else {
        setDisplayed(Math.floor(current));
      }
    }, duration / steps);

    return () => clearInterval(interval);
  }, [value]);

  if (prefix === '$') {
    return <span>{formatCurrency(displayed)}</span>;
  }
  return <span>{prefix}{formatNumber(displayed)}</span>;
}

export default function MetricsCards({ stats, isLoading }: MetricsCardsProps) {
  if (isLoading) {
    return <SkeletonMetrics />;
  }

  const avgOrderValue = stats.totalOrders > 0 ? stats.totalRevenue / stats.totalOrders : 0;

  const metrics: MetricCardData[] = [
    {
      label: 'Total Orders',
      value: formatNumber(stats.totalOrders),
      change: '+12.5%',
      changeType: 'positive',
      icon: ShoppingCart,
      color: 'text-blue-600 dark:text-blue-400',
      bgColor: 'bg-blue-100 dark:bg-blue-900/30',
    },
    {
      label: 'Total Revenue',
      value: formatCurrency(stats.totalRevenue),
      change: '+8.2%',
      changeType: 'positive',
      icon: DollarSign,
      color: 'text-emerald-600 dark:text-emerald-400',
      bgColor: 'bg-emerald-100 dark:bg-emerald-900/30',
    },
    {
      label: 'Active Users',
      value: formatNumber(stats.activeUsers),
      change: '+5.1%',
      changeType: 'positive',
      icon: Users,
      color: 'text-violet-600 dark:text-violet-400',
      bgColor: 'bg-violet-100 dark:bg-violet-900/30',
    },
    {
      label: 'Avg Order Value',
      value: formatCurrency(avgOrderValue),
      change: '-2.3%',
      changeType: 'negative',
      icon: TrendingUp,
      color: 'text-amber-600 dark:text-amber-400',
      bgColor: 'bg-amber-100 dark:bg-amber-900/30',
    },
  ];

  const rawValues = [stats.totalOrders, stats.totalRevenue, stats.activeUsers, avgOrderValue];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {metrics.map((metric, index) => (
        <motion.div
          key={metric.label}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: index * 0.1 }}
          className="relative overflow-hidden rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 card-hover"
        >
          {/* Decorative gradient */}
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-bl from-indigo-500/5 to-transparent rounded-bl-full" />

          <div className="flex items-center justify-between relative z-10">
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{metric.label}</p>
            <div className={cn('p-2 rounded-lg', metric.bgColor)}>
              <metric.icon className={cn('h-5 w-5', metric.color)} />
            </div>
          </div>

          <div className="mt-3 relative z-10">
            <p className="text-2xl font-bold text-gray-900 dark:text-white">
              <AnimatedCounter
                value={rawValues[index]}
                prefix={index === 1 || index === 3 ? '$' : ''}
              />
            </p>
            <div className="flex items-center gap-1 mt-1">
              <span
                className={cn(
                  'text-xs font-medium',
                  metric.changeType === 'positive' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400',
                )}
              >
                {metric.change}
              </span>
              <span className="text-xs text-gray-500 dark:text-gray-400">vs last month</span>
            </div>
          </div>
        </motion.div>
      ))}
    </div>
  );
}
