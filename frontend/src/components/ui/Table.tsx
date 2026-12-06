'use client';

import { forwardRef, HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface Column<T> {
  key: string;
  header: string;
  render?: (row: T, index: number) => ReactNode;
  className?: string;
  headerClassName?: string;
  sortable?: boolean;
  width?: string;
}

interface TableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (row: T) => string;
  isLoading?: boolean;
  emptyMessage?: string;
  onRowClick?: (row: T) => void;
  className?: string;
  striped?: boolean;
  hoverable?: boolean;
  bordered?: boolean;
  stickyHeader?: boolean;
}

export function Table<T>({
  columns,
  data,
  keyExtractor,
  isLoading = false,
  emptyMessage = 'No data available',
  onRowClick,
  className,
  striped = true,
  hoverable = true,
  bordered = true,
  stickyHeader = true,
}: TableProps<T>) {
  if (isLoading) {
    return (
      <div className={cn('table-container', className)}>
        <table className="table w-full">
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={cn(
                    'px-4 py-3 text-left font-semibold text-text-secondary bg-surface-secondary border-b border-border-primary',
                    stickyHeader && 'sticky top-0 z-10',
                    column.headerClassName
                  )}
                  style={{ width: column.width }}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 5 }).map((_, i) => (
              <tr key={i} className={cn(striped && i % 2 === 1 && 'bg-surface-secondary/50')}>
                {columns.map((column) => (
                  <td key={column.key} className={cn('px-4 py-3 border-b border-border-secondary skeleton h-10 w-full', column.className)} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className={cn('table-container', className)}>
        <table className="table w-full">
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={cn(
                    'px-4 py-3 text-left font-semibold text-text-secondary bg-surface-secondary border-b border-border-primary',
                    stickyHeader && 'sticky top-0 z-10',
                    column.headerClassName
                  )}
                  style={{ width: column.width }}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={columns.length} className="px-4 py-12 text-center text-text-muted">
                {emptyMessage}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className={cn('table-container', className)}>
      <table className="table w-full">
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                className={cn(
                  'px-4 py-3 text-left font-semibold text-text-secondary bg-surface-secondary border-b border-border-primary',
                  stickyHeader && 'sticky top-0 z-10',
                  column.headerClassName
                )}
                style={{ width: column.width }}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, rowIndex) => (
            <tr
              key={keyExtractor(row)}
              className={cn(
                'transition-colors',
                striped && rowIndex % 2 === 1 && 'bg-surface-secondary/50',
                hoverable && 'hover:bg-surface-secondary/50',
                onRowClick && 'cursor-pointer'
              )}
              onClick={() => onRowClick?.(row)}
            >
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={cn('px-4 py-3 border-b border-border-secondary', column.className)}
                >
                  {column.render ? column.render(row, rowIndex) : String((row as Record<string, unknown>)[column.key] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Price column formatter
export function formatPriceColumn(price: number | undefined, change?: number, changePercent?: number) {
  if (price === undefined || price === null) return '-';

  return (
    <span className="font-mono tabular-nums">
      {price.toFixed(2)}
      {change !== undefined && changePercent !== undefined && (
        <span className={cn('ml-2 text-sm', change > 0 ? 'price-up' : change < 0 ? 'price-down' : 'price-neutral')}>
          {change > 0 ? '+' : ''}{change.toFixed(2)} ({changePercent > 0 ? '+' : ''}{changePercent.toFixed(2)}%)
        </span>
      )}
    </span>
  );
}

// Percentage column formatter
export function formatPercentageColumn(value: number | undefined, showSign = true) {
  if (value === undefined || value === null) return '-';

  return (
    <span className={cn('font-mono tabular-nums', value > 0 ? 'price-up' : value < 0 ? 'price-down' : 'price-neutral')}>
      {showSign && value > 0 ? '+' : ''}{value.toFixed(2)}%
    </span>
  );
}

// Volume column formatter
export function formatVolumeColumn(volume: number | undefined) {
  if (volume === undefined || volume === null) return '-';

  if (volume >= 1e9) return `${(volume / 1e9).toFixed(2)}B`;
  if (volume >= 1e6) return `${(volume / 1e6).toFixed(2)}M`;
  if (volume >= 1e3) return `${(volume / 1e3).toFixed(2)}K`;
  return volume.toLocaleString('en-IN');
}

// Action column helper
export function createActionColumn<T>(
  actions: Array<{
    label: string;
    onClick: (row: T) => void;
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
    icon?: ReactNode;
    disabled?: (row: T) => boolean;
    className?: string;
  }>
) {
  return {
    key: 'actions',
    header: 'Actions',
    render: (row: T) => (
      <div className="flex items-center gap-1">
        {actions.map((action, index) => (
          <button
            key={index}
            onClick={(e) => {
              e.stopPropagation();
              if (!action.disabled?.(row)) action.onClick(row);
            }}
            disabled={action.disabled?.(row)}
            className={cn(
              'p-1.5 rounded transition-colors',
              action.variant === 'primary' && 'text-blue-600 hover:bg-blue-100 dark:hover:bg-blue-900/30',
              action.variant === 'secondary' && 'text-text-secondary hover:bg-surface-tertiary',
              action.variant === 'ghost' && 'text-text-muted hover:bg-surface-tertiary',
              action.variant === 'danger' && 'text-bearish-600 hover:bg-bearish-100 dark:hover:bg-bearish-900/30',
              action.className
            )}
            title={action.label}
          >
            {action.icon || action.label}
          </button>
        ))}
      </div>
    ),
    className: 'whitespace-nowrap',
  } as Column<T>;
}