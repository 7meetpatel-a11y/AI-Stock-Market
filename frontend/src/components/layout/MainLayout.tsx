'use client';

import { useState, ReactNode } from 'react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { cn } from '@/lib/utils';

interface MainLayoutProps {
  children: ReactNode;
  marketStatus?: {
    isOpen: boolean;
    session: string;
  };
}

export function MainLayout({ children, marketStatus }: MainLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <Header
        onMenuClick={() => setSidebarOpen(true)}
        marketStatus={marketStatus}
      />
      <main
        className={cn(
          'main-content transition-all duration-300',
          sidebarOpen ? '' : 'main-content-expanded'
        )}
      >
        <div className="p-4 sm:p-6 lg:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}

// Page wrapper with title and actions
interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  breadcrumbs?: Array<{ label: string; href?: string }>;
}

export function PageHeader({ title, description, actions, breadcrumbs }: PageHeaderProps) {
  return (
    <div className="mb-6 sm:mb-8">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav className="flex items-center gap-2 text-sm text-text-muted mb-4" aria-label="Breadcrumb">
          {breadcrumbs.map((crumb, index) => (
            <span key={index} className="flex items-center gap-2">
              {index > 0 && (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              )}
              {crumb.href ? (
                <a href={crumb.href} className="hover:text-text-primary transition-colors">
                  {crumb.label}
                </a>
              ) : (
                <span className="text-text-primary font-medium">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-text-primary">{title}</h1>
          {description && (
            <p className="mt-1 text-text-secondary">{description}</p>
          )}
        </div>
        {actions && (
          <div className="flex items-center gap-2">{actions}</div>
        )}
      </div>
    </div>
  );
}

// Section card for grouping content
interface SectionProps {
  title: string;
  description?: string;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function Section({ title, description, children, actions, className }: SectionProps) {
  return (
    <div className={cn('card', className)}>
      <div className="card-header flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-text-primary">{title}</h2>
          {description && <p className="text-sm text-text-muted mt-0.5">{description}</p>}
        </div>
        {actions && <div>{actions}</div>}
      </div>
      <div className="card-body">{children}</div>
    </div>
  );
}

// Grid layout for responsive cards
export function CardGrid({ children, className, columns = 1 }: { children: ReactNode; className?: string; columns?: 1 | 2 | 3 | 4 }) {
  const gridClasses = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
  };

  return (
    <div className={cn('grid gap-4 sm:gap-6', gridClasses[columns], className)}>
      {children}
    </div>
  );
}

// Stat card for dashboard metrics
interface StatCardProps {
  label: string;
  value: string | number;
  change?: number;
  changeLabel?: string;
  icon?: ReactNode;
  trend?: 'up' | 'down' | 'neutral';
  className?: string;
}

export function StatCard({ label, value, change, changeLabel, icon, trend = 'neutral', className }: StatCardProps) {
  return (
    <div className={cn('card p-4 sm:p-6', className)}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-text-muted">{label}</p>
          <p className="mt-1 text-2xl sm:text-3xl font-bold text-text-primary tabular-nums">{value}</p>
          {change !== undefined && (
            <div className="mt-2 flex items-center gap-2">
              <span className={cn(
                'text-sm font-medium',
                trend === 'up' ? 'price-up' : trend === 'down' ? 'price-down' : 'price-neutral'
              )}>
                {trend === 'up' ? '+' : ''}{change.toFixed(2)}%
              </span>
              {changeLabel && <span className="text-sm text-text-muted">{changeLabel}</span>}
            </div>
          )}
        </div>
        {icon && (
          <div className="w-12 h-12 rounded-lg bg-surface-secondary flex items-center justify-center text-text-muted">
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}

// Loading state for pages
export function PageSkeleton({ sections = 3 }: { sections?: number }) {
  return (
    <div className="space-y-6">
      <div className="h-8 w-1/3 bg-surface-tertiary rounded animate-pulse" />
      {Array.from({ length: sections }).map((_, i) => (
        <div key={i} className="card p-6 animate-pulse space-y-4">
          <div className="h-4 w-1/4 bg-surface-tertiary rounded" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, j) => (
              <div key={j} className="space-y-2">
                <div className="h-3 w-1/2 bg-surface-tertiary rounded" />
                <div className="h-8 w-3/4 bg-surface-tertiary rounded" />
                <div className="h-3 w-1/3 bg-surface-tertiary rounded" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// Empty state component
interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      {icon && (
        <div className="w-16 h-16 rounded-full bg-surface-secondary flex items-center justify-center text-text-muted mb-4">
          {icon}
        </div>
      )}
      <h3 className="text-lg font-medium text-text-primary">{title}</h3>
      {description && <p className="mt-2 text-text-muted">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

// Error state component
interface ErrorStateProps {
  title: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorState({ title, message, onRetry, retryLabel = 'Try Again' }: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="w-16 h-16 rounded-full bg-bearish-100 dark:bg-bearish-900/30 flex items-center justify-center text-bearish-500 dark:text-bearish-400 mb-4">
        <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
      </div>
      <h3 className="text-lg font-medium text-text-primary">{title}</h3>
      <p className="mt-2 text-text-muted max-w-md">{message}</p>
      {onRetry && (
        <Button variant="primary" onClick={onRetry} className="mt-4">
          {retryLabel}
        </Button>
      )}
    </div>
  );
}