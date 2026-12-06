'use client';

import { useState, ReactNode, forwardRef, HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface TabItem {
  id: string;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  badge?: string | number;
}

interface TabsProps {
  tabs: TabItem[];
  activeTab: string;
  onChange: (tabId: string) => void;
  className?: string;
  variant?: 'default' | 'pills' | 'underline';
  fullWidth?: boolean;
}

export function Tabs({ tabs, activeTab, onChange, className, variant = 'default', fullWidth = false }: TabsProps) {
  const variantClasses = {
    default: 'border-b border-border-primary',
    pills: '',
    underline: 'border-b border-border-primary',
  };

  const tabClasses = {
    default: 'border-b-2 border-transparent hover:text-text-primary hover:border-neutral-300 dark:hover:border-neutral-600',
    pills: 'rounded-lg hover:bg-surface-secondary',
    underline: 'border-b-2 border-transparent hover:text-text-primary',
  };

  const activeClasses = {
    default: 'text-blue-600 dark:text-blue-400 border-blue-600 dark:border-blue-400',
    pills: 'bg-blue-600 text-white',
    underline: 'text-blue-600 dark:text-blue-400 border-blue-600 dark:border-blue-400',
  };

  return (
    <div className={cn(variantClasses[variant], className)} role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={activeTab === tab.id}
          aria-controls={`${tab.id}-panel`}
          id={`${tab.id}-trigger`}
          onClick={() => !tab.disabled && onChange(tab.id)}
          disabled={tab.disabled}
          className={cn(
            'tab px-4 py-3 text-sm font-medium transition-all',
            tabClasses[variant],
            activeTab === tab.id ? activeClasses[variant] : 'text-text-muted',
            tab.disabled && 'opacity-50 cursor-not-allowed',
            fullWidth && 'flex-1'
          )}
        >
          {tab.icon && <span className="flex items-center gap-2">{tab.icon}</span>}
          {tab.label}
          {tab.badge !== undefined && (
            <span className="ml-2 px-1.5 py-0.5 text-xs rounded-full bg-surface-tertiary text-text-muted">
              {tab.badge}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

interface TabPanelsProps {
  children: ReactNode;
}

export const TabPanels = forwardRef<HTMLDivElement, TabPanelsProps>(
  ({ children, ...props }, ref) => (
    <div ref={ref} {...props}>{children}</div>
  )
);

TabPanels.displayName = 'TabPanels';

interface TabPanelProps extends HTMLAttributes<HTMLDivElement> {
  id: string;
  active: boolean;
}

export const TabPanel = forwardRef<HTMLDivElement, TabPanelProps>(
  ({ id, active, children, className, ...props }, ref) => (
    <div
      ref={ref}
      id={`${id}-panel`}
      role="tabpanel"
      aria-labelledby={`${id}-trigger`}
      hidden={!active}
      className={cn('animate-fade-in', className)}
      {...props}
    >
      {active && children}
    </div>
  )
);

TabPanel.displayName = 'TabPanel';

// Convenience component for simple tabs
interface SimpleTabsProps {
  tabs: Array<{ id: string; label: string; content: ReactNode; icon?: ReactNode }>;
  defaultTab?: string;
  className?: string;
  variant?: 'default' | 'pills' | 'underline';
}

export function SimpleTabs({ tabs, defaultTab, className, variant = 'default' }: SimpleTabsProps) {
  const [activeTab, setActiveTab] = useState(defaultTab || tabs[0]?.id || '');

  return (
    <div className={className}>
      <Tabs
        tabs={tabs.map(({ id, label, icon }) => ({ id, label, icon }))}
        activeTab={activeTab}
        onChange={setActiveTab}
        variant={variant}
      />
      <TabPanels className="mt-4">
        {tabs.map((tab) => (
          <TabPanel key={tab.id} id={tab.id} active={activeTab === tab.id}>
            {tab.content}
          </TabPanel>
        ))}
      </TabPanels>
    </div>
  );
}