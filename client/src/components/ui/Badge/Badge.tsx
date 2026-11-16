import React from 'react';
import { cn } from '../../../utils/helpers/classnames';

export type BadgeVariant = 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';
export type BadgeSize = 'sm' | 'md';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  dot?: boolean;
  children: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({
  variant = 'neutral',
  size = 'md',
  dot = false,
  className,
  children,
  ...props
}) => {
  const variantClass: Record<BadgeVariant, string> = {
    primary: 'badge-primary',
    success: 'badge-success',
    warning: 'badge-warning',
    danger: 'badge-danger',
    info: 'badge-info',
    neutral: 'badge-neutral'
  };

  const sizeClass: Record<BadgeSize, string> = {
    sm: 'badge-sm',
    md: ''
  };

  return (
    <span
      className={cn(
        'badge',
        variantClass[variant],
        sizeClass[size],
        className
      )}
      {...props}
    >
      {dot && <span className="badge-dot" aria-hidden="true" />}
      {children}
    </span>
  );
};
