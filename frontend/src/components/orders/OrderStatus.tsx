import { cn } from '@/utils/cn';
import { Check } from 'lucide-react';

interface OrderStatusProps {
  currentStatus: string;
}

const steps = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED'];

export default function OrderStatus({ currentStatus }: OrderStatusProps) {
  const currentIndex = steps.indexOf(currentStatus);
  const isCancelled = currentStatus === 'CANCELLED';

  if (isCancelled) {
    return (
      <div className="flex items-center justify-center py-4">
        <div className="px-4 py-2 rounded-lg bg-red-100 dark:bg-red-900/20 text-red-600 dark:text-red-400 text-sm font-medium">
          Order Cancelled
        </div>
      </div>
    );
  }

  return (
    <div className="w-full py-4">
      <div className="flex items-center justify-between">
        {steps.map((step, index) => {
          const isCompleted = index <= currentIndex;
          const isCurrent = index === currentIndex;

          return (
            <div key={step} className="flex items-center flex-1 last:flex-none">
              {/* Step circle */}
              <div className="flex flex-col items-center">
                <div
                  className={cn(
                    'h-8 w-8 rounded-full flex items-center justify-center text-sm font-medium transition-all duration-300',
                    isCompleted
                      ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow-lg shadow-indigo-500/25'
                      : 'bg-gray-200 dark:bg-gray-800 text-gray-500 dark:text-gray-400',
                    isCurrent && 'ring-4 ring-indigo-500/20',
                  )}
                >
                  {isCompleted && index < currentIndex ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <span className="text-xs">{index + 1}</span>
                  )}
                </div>
                <span
                  className={cn(
                    'mt-2 text-xs font-medium',
                    isCompleted ? 'text-indigo-600 dark:text-indigo-400' : 'text-gray-400 dark:text-gray-500',
                  )}
                >
                  {step.charAt(0) + step.slice(1).toLowerCase()}
                </span>
              </div>

              {/* Connector line */}
              {index < steps.length - 1 && (
                <div className="flex-1 mx-2 mt-[-20px]">
                  <div
                    className={cn(
                      'h-0.5 rounded-full transition-all duration-500',
                      index < currentIndex
                        ? 'bg-gradient-to-r from-indigo-500 to-violet-500'
                        : 'bg-gray-200 dark:bg-gray-800',
                    )}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
