import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../../utils/helpers/classnames';

export interface TabItem<T extends string = string> {
  key: T;
  label: string;
  icon?: LucideIcon;
  badgeCount?: number;
  disabled?: boolean;
}

export interface TabsProps<T extends string = string> {
  items: TabItem<T>[];
  activeKey: T;
  onChange: (key: T) => void;
  className?: string;
  hideIfSingle?: boolean;
}

export function Tabs<T extends string = string>({
  items,
  activeKey,
  onChange,
  className,
  hideIfSingle = false
}: TabsProps<T>): React.ReactElement | null {
  if (items.length === 0) return null;
  if (hideIfSingle && items.length <= 1) return null;

  return (
    <div className={cn('ui-tabs-container', className)} role="tablist">
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = item.key === activeKey;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            disabled={item.disabled}
            onClick={() => onChange(item.key)}
            className={cn('ui-tab-btn', isActive && 'active')}
          >
            {Icon && <Icon size={15} />}
            <span>{item.label}</span>
            {typeof item.badgeCount === 'number' && (
              <span className="ui-tab-count">{item.badgeCount}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
