import React from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { cn } from '../../../utils/helpers/classnames';

export interface StatTrend {
  value: string | number;
  isPositive: boolean;
  label?: string;
}

export interface StatCardProps {
  title: string;
  value: string | number;
  icon?: React.ReactNode;
  trend?: StatTrend;
  description?: string;
  className?: string;
  loading?: boolean;
  compact?: boolean;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  icon,
  trend,
  description,
  className,
  loading = false,
  compact = false
}) => {
  if (compact) {
    return (
      <div className={cn('stat-card stat-card-compact', className)}>
        <div className="stat-card-body">
          <div className="stat-value">{loading ? '...' : value}</div>
          <span className="stat-title">{title}</span>
        </div>
        {icon && <div className="stat-icon-wrapper">{icon}</div>}
      </div>
    );
  }

  return (
    <div className={cn('stat-card', className)}>
      <div className="stat-card-header">
        <span className="stat-title">{title}</span>
        {icon && <div className="stat-icon-wrapper">{icon}</div>}
      </div>

      <div className="stat-card-body">
        <div className="stat-value">{loading ? '...' : value}</div>

        {(trend || description) && (
          <div className="stat-card-footer">
            {trend && (
              <span
                className={cn(
                  'stat-trend',
                  trend.isPositive ? 'stat-trend-positive' : 'stat-trend-negative'
                )}
              >
                {trend.isPositive ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
                <span>{trend.value}</span>
                {trend.label && <span className="stat-desc ml-0.5">{trend.label}</span>}
              </span>
            )}
            {description && !trend && <span className="stat-desc">{description}</span>}
          </div>
        )}
      </div>
    </div>
  );
};
