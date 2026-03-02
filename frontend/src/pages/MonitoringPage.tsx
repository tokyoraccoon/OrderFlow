import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  Server,
  Database,
  Radio,
  Wifi,
  HardDrive,
  RefreshCw,
  Clock,
} from 'lucide-react';
import Card from '@/components/common/Card';
import Badge, { getStatusVariant } from '@/components/common/Badge';
import Button from '@/components/common/Button';
import { cn } from '@/utils/cn';
import { formatRelativeTime } from '@/utils/format';
import { mockServiceHealth, mockKafkaEvents } from '@/data/mockData';
import type { ServiceHealth, KafkaEvent } from '@/types';

const serviceIcons: Record<string, typeof Server> = {
  'API Gateway': Server,
  'Order Service': Activity,
  'Product Service': HardDrive,
  'Cart Service': Database,
  'Kafka Cluster': Radio,
  'Redis Cache': Database,
  'PostgreSQL': Database,
  'Notification Service': Wifi,
};

function HealthCard({ service, index }: { service: ServiceHealth; index: number }) {
  const Icon = serviceIcons[service.name] || Server;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.05 }}
    >
      <Card hover className="relative overflow-hidden">
        {/* Status accent bar */}
        <div
          className={cn(
            'absolute top-0 left-0 right-0 h-1',
            service.status === 'UP' && 'bg-gradient-to-r from-emerald-500 to-emerald-400',
            service.status === 'DOWN' && 'bg-gradient-to-r from-red-500 to-red-400',
            service.status === 'DEGRADED' && 'bg-gradient-to-r from-amber-500 to-amber-400',
          )}
        />

        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className={cn(
              'p-2.5 rounded-lg',
              service.status === 'UP' && 'bg-emerald-100 dark:bg-emerald-900/30',
              service.status === 'DOWN' && 'bg-red-100 dark:bg-red-900/30',
              service.status === 'DEGRADED' && 'bg-amber-100 dark:bg-amber-900/30',
            )}>
              <Icon className={cn(
                'h-5 w-5',
                service.status === 'UP' && 'text-emerald-600 dark:text-emerald-400',
                service.status === 'DOWN' && 'text-red-600 dark:text-red-400',
                service.status === 'DEGRADED' && 'text-amber-600 dark:text-amber-400',
              )} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{service.name}</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{service.details}</p>
            </div>
          </div>
          <Badge variant={getStatusVariant(service.status)} dot>
            {service.status}
          </Badge>
        </div>

        <div className="flex items-center justify-between mt-4 pt-3 border-t border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
            <Activity className="h-3.5 w-3.5" />
            <span>Uptime: {service.uptime}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
            <Clock className="h-3.5 w-3.5" />
            <span>{formatRelativeTime(service.lastCheck)}</span>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

function KafkaEventsTable({ events }: { events: KafkaEvent[] }) {
  const typeColors: Record<string, string> = {
    ORDER: 'text-blue-500 bg-blue-100 dark:bg-blue-900/30',
    PAYMENT: 'text-emerald-500 bg-emerald-100 dark:bg-emerald-900/30',
    INVENTORY: 'text-amber-500 bg-amber-100 dark:bg-amber-900/30',
    NOTIFICATION: 'text-violet-500 bg-violet-100 dark:bg-violet-900/30',
  };

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="p-6 pb-4 flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Recent Kafka Events</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Latest events across all topics</p>
        </div>
        <div className="flex items-center gap-1.5">
          <Radio className="h-4 w-4 text-indigo-500" />
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
            {events.length} events
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-t border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/50">
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Type</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Topic</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Message</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {events.map((event, index) => (
              <motion.tr
                key={event.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3, delay: index * 0.03 }}
                className="hover:bg-gray-50 dark:hover:bg-gray-800/30 transition-colors"
              >
                <td className="px-6 py-3">
                  <span className={cn('inline-flex items-center px-2 py-1 rounded-md text-xs font-medium', typeColors[event.type] || '')}>
                    {event.type}
                  </span>
                </td>
                <td className="px-6 py-3">
                  <span className="text-sm font-mono text-gray-600 dark:text-gray-400">{event.topic}</span>
                </td>
                <td className="px-6 py-3">
                  <span className="text-sm text-gray-700 dark:text-gray-300 max-w-xs truncate block">{event.message}</span>
                </td>
                <td className="px-6 py-3">
                  <span className="text-xs text-gray-500 dark:text-gray-400">{formatRelativeTime(event.timestamp)}</span>
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export default function MonitoringPage() {
  const [services, setServices] = useState<ServiceHealth[]>(mockServiceHealth);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    setServices(mockServiceHealth.map((s) => ({
      ...s,
      lastCheck: new Date().toISOString(),
    })));
    setIsRefreshing(false);
  };

  // Overall health
  const upCount = services.filter((s) => s.status === 'UP').length;
  const totalCount = services.length;
  const overallHealth = upCount === totalCount ? 'Healthy' : upCount > totalCount / 2 ? 'Degraded' : 'Critical';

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
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">System Monitoring</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Real-time health status of all microservices and infrastructure
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className={cn(
            'px-3 py-1.5 rounded-lg text-sm font-medium',
            overallHealth === 'Healthy' && 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400',
            overallHealth === 'Degraded' && 'bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400',
            overallHealth === 'Critical' && 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400',
          )}>
            {upCount}/{totalCount} Services {overallHealth}
          </div>
          <Button
            onClick={handleRefresh}
            variant="secondary"
            size="sm"
            isLoading={isRefreshing}
            leftIcon={<RefreshCw className={cn('h-4 w-4', isRefreshing && 'animate-spin')} />}
          >
            Refresh
          </Button>
        </div>
      </motion.div>

      {/* Service Health Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {services.map((service, index) => (
          <HealthCard key={service.name} service={service} index={index} />
        ))}
      </div>

      {/* Kafka Events Table */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.3 }}
      >
        <KafkaEventsTable events={mockKafkaEvents} />
      </motion.div>

      {/* Infrastructure Metrics */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.4 }}
        className="grid grid-cols-1 md:grid-cols-3 gap-4"
      >
        {/* Kafka */}
        <Card>
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-indigo-100 dark:bg-indigo-900/30">
              <Radio className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 dark:text-white">Kafka</h3>
              <Badge variant="success" dot>Connected</Badge>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-500 dark:text-gray-400">Brokers</span>
              <span className="font-medium text-gray-900 dark:text-white">3</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500 dark:text-gray-400">Topics</span>
              <span className="font-medium text-gray-900 dark:text-white">12</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500 dark:text-gray-400">Partitions</span>
              <span className="font-medium text-gray-900 dark:text-white">36</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500 dark:text-gray-400">Messages/sec</span>
              <span className="font-medium text-gray-900 dark:text-white">~450</span>
            </div>
          </div>
        </Card>

        {/* Redis */}
        <Card>
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-red-100 dark:bg-red-900/30">
              <Database className="h-5 w-5 text-red-600 dark:text-red-400" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 dark:text-white">Redis</h3>
              <Badge variant="success" dot>Connected</Badge>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-500 dark:text-gray-400">Memory Used</span>
              <span className="font-medium text-gray-900 dark:text-white">256MB / 1GB</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500 dark:text-gray-400">Hit Rate</span>
              <span className="font-medium text-emerald-500">94.2%</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500 dark:text-gray-400">Connected Clients</span>
              <span className="font-medium text-gray-900 dark:text-white">8</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500 dark:text-gray-400">Evicted Keys</span>
              <span className="font-medium text-gray-900 dark:text-white">0</span>
            </div>
          </div>
        </Card>

        {/* PostgreSQL */}
        <Card>
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30">
              <Database className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 dark:text-white">PostgreSQL</h3>
              <Badge variant="success" dot>Connected</Badge>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-500 dark:text-gray-400">Active Connections</span>
              <span className="font-medium text-gray-900 dark:text-white">23 / 100</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500 dark:text-gray-400">DB Size</span>
              <span className="font-medium text-gray-900 dark:text-white">2.4 GB</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500 dark:text-gray-400">Replication</span>
              <span className="font-medium text-emerald-500">Synced</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500 dark:text-gray-400">Avg Query Time</span>
              <span className="font-medium text-gray-900 dark:text-white">3.2ms</span>
            </div>
          </div>
        </Card>
      </motion.div>
    </div>
  );
}
