import React from 'react';
import { FolderSearch } from 'lucide-react';
import { Button } from '../ui/Button/Button';
import { cn } from '../../utils/helpers/classnames';

export interface EmptyStateProps {
  title?: string;
  description?: string;
  actionText?: string;
  onAction?: () => void;
  actionVariant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  icon?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title = 'No records found',
  description = 'There are no items to display matching your criteria.',
  actionText,
  onAction,
  actionVariant = 'primary',
  icon,
  className
}) => {
  return (
    <div className={cn('empty-state', className)}>
      <div className="empty-state-icon-wrapper">
        {icon ?? <FolderSearch size={30} />}
      </div>
      <h3 className="empty-state-title">
        {title}
      </h3>
      <p className="empty-state-desc">
        {description}
      </p>
      {actionText && onAction && (
        <div className="empty-state-action">
          <Button variant={actionVariant} onClick={onAction}>
            {actionText}
          </Button>
        </div>
      )}
    </div>
  );
};
