import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import type { CategoryRevenue } from '@/types';
import Card from '@/components/common/Card';
import { Skeleton } from '@/components/common/Loader';
import { formatCurrency } from '@/utils/format';

interface RevenueChartProps {
  data: CategoryRevenue[];
  isLoading: boolean;
}

const barColors = ['#6366f1', '#8b5cf6', '#a78bfa', '#c4b5fd', '#818cf8'];

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number }>; label?: string }) {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg shadow-xl p-3">
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">{label}</p>
        <p className="text-sm font-semibold text-gray-900 dark:text-white">
          {formatCurrency(payload[0].value)}
        </p>
      </div>
    );
  }
  return null;
}

export default function RevenueChart({ data, isLoading }: RevenueChartProps) {
  return (
    <Card className="overflow-hidden">
      <div className="p-6 pb-0">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Revenue by Category</h3>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Distribution across product categories</p>
      </div>

      {isLoading ? (
        <div className="p-6">
          <Skeleton className="h-[300px] w-full rounded-lg" />
        </div>
      ) : (
        <div className="p-6 pt-4">
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-gray-200 dark:text-gray-800" />
              <XAxis
                dataKey="category"
                stroke="currentColor"
                className="text-gray-400"
                tick={{ fontSize: 12 }}
              />
              <YAxis
                stroke="currentColor"
                className="text-gray-400"
                tick={{ fontSize: 12 }}
                tickFormatter={(value) => `$${(value / 1000).toFixed(0)}K`}
              />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="revenue" radius={[6, 6, 0, 0]} maxBarSize={60}>
                {data.map((_entry, index) => (
                  <Cell key={`cell-${index}`} fill={barColors[index % barColors.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
