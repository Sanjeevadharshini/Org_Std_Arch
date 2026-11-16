import React from 'react';
import { cn } from '../../../utils/helpers/classnames';

export interface PageHeaderProps {
  title: string;
  description?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  badge,
  actions,
  className
}) => {
  return (
    <div className={cn('page-header', className)}>
      <div className="page-header-info">
        <div className="page-header-title-row">
          <h1 className="page-header-title">{title}</h1>
          {badge}
        </div>
        {description && <p className="page-header-desc">{description}</p>}
      </div>

      {actions && <div className="page-header-actions">{actions}</div>}
    </div>
  );
};
