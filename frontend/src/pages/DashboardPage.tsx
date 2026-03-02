import { motion } from 'framer-motion';
import MetricsCards from '@/components/analytics/MetricsCards';
import OrderChart from '@/components/analytics/OrderChart';
import RevenueChart from '@/components/analytics/RevenueChart';
import RealtimeFeed from '@/components/analytics/RealtimeFeed';
import { useDashboard, useOrderAnalytics, useCategoryRevenue } from '@/hooks/useDashboard';

export default function DashboardPage() {
  const { stats, isLoading: statsLoading } = useDashboard();
  const { analytics, isLoading: analyticsLoading } = useOrderAnalytics();
  const { revenue, isLoading: revenueLoading } = useCategoryRevenue();

  return (
    <div className="space-y-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Dashboard</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Overview of your OrderFlow system performance
        </p>
      </motion.div>

      {/* Metrics */}
      <MetricsCards stats={stats} isLoading={statsLoading} />

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2 }}
        >
          <OrderChart data={analytics} isLoading={analyticsLoading} />
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.3 }}
        >
          <RevenueChart data={revenue} isLoading={revenueLoading} />
        </motion.div>
      </div>

      {/* Realtime Feed */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.4 }}
      >
        <RealtimeFeed />
      </motion.div>
    </div>
  );
}
