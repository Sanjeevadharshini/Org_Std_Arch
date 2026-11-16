import React from 'react';
import { cn } from '../../../utils/helpers/classnames';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  width?: string | number;
  height?: string | number;
  rounded?: 'sm' | 'md' | 'lg' | 'full';
  count?: number;
}

export const Skeleton: React.FC<SkeletonProps> & {
  Table: React.FC<{ rows?: number; columns?: number }>;
  Card: React.FC;
} = ({ width, height, rounded = 'md', count = 1, className, style, ...props }) => {
  const roundedClass = {
    sm: 'skeleton-rounded-sm',
    md: 'skeleton-rounded-md',
    lg: 'skeleton-rounded-lg',
    full: 'skeleton-rounded-full'
  }[rounded];

  const inlineStyle: React.CSSProperties = {
    width: width ?? '100%',
    height: height ?? '16px',
    ...style
  };

  if (count > 1) {
    return (
      <div className="flex flex-col gap-2.5 w-full">
        {Array.from({ length: count }).map((_, index) => (
          <div
            key={index}
            className={cn('skeleton', roundedClass, className)}
            style={{
              ...inlineStyle,
              width: index === count - 1 && !width ? '75%' : inlineStyle.width
            }}
            {...props}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      className={cn('skeleton', roundedClass, className)}
      style={inlineStyle}
      {...props}
    />
  );
};

// Structured Table Loading Skeleton
Skeleton.Table = ({ rows = 4, columns = 5 }) => (
  <div className="skeleton-table-wrapper">
    {/* Table Header Row */}
    <div className="skeleton-table-header">
      {Array.from({ length: columns }).map((_, i) => (
        <div key={i} className="skeleton-table-col">
          <Skeleton height={14} width={i === 0 ? '70%' : i === columns - 1 ? '45%' : '55%'} rounded="sm" />
        </div>
      ))}
    </div>
    {/* Table Data Rows */}
    {Array.from({ length: rows }).map((_, r) => (
      <div key={r} className="skeleton-table-row">
        {Array.from({ length: columns }).map((_, c) => (
          <div key={c} className="skeleton-table-col">
            <Skeleton
              height={14}
              width={c === 0 ? '75%' : c === 1 ? '85%' : c === columns - 1 ? '40%' : '60%'}
              rounded="sm"
            />
          </div>
        ))}
      </div>
    ))}
  </div>
);

// Structured Card Loading Skeleton
Skeleton.Card = () => (
  <div className="skeleton-card-wrapper">
    <div className="skeleton-card-header">
      <Skeleton height={16} width="45%" rounded="sm" />
      <Skeleton height={38} width={38} rounded="md" />
    </div>
    <Skeleton height={32} width="60%" rounded="sm" style={{ margin: '4px 0' }} />
    <div className="skeleton-card-footer">
      <Skeleton height={14} width={50} rounded="sm" />
      <Skeleton height={14} width="45%" rounded="sm" />
    </div>
  </div>
);
