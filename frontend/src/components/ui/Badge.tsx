'use client';

import { forwardRef, HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'bullish' | 'bearish' | 'neutral' | 'warning' | 'info' | 'success' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  dot?: boolean;
}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant = 'default', size = 'md', dot = false, children, ...props }, ref) => {
    const variantClasses = {
      default: 'bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-300',
      bullish: 'bg-bullish-100 text-bullish-800 dark:bg-bullish-900/30 dark:text-bullish-400',
      bearish: 'bg-bearish-100 text-bearish-800 dark:bg-bearish-900/30 dark:text-bearish-400',
      neutral: 'bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-300',
      warning: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400',
      info: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
      success: 'bg-bullish-100 text-bullish-800 dark:bg-bullish-900/30 dark:text-bullish-400',
      danger: 'bg-bearish-100 text-bearish-800 dark:bg-bearish-900/30 dark:text-bearish-400',
    };

    const sizeClasses = {
      sm: 'px-1.5 py-0.5 text-xs',
      md: 'px-2 py-0.5 text-xs',
      lg: 'px-2.5 py-1 text-sm',
    };

    return (
      <span
        ref={ref}
        className={cn(
          'inline-flex items-center gap-1 rounded-full font-medium',
          variantClasses[variant],
          sizeClasses[size],
          className
        )}
        {...props}
      >
        {dot && (
          <span
            className={cn(
              'rounded-full',
              variant === 'bullish' && 'bg-bullish-500',
              variant === 'bearish' && 'bg-bearish-500',
              variant === 'warning' && 'bg-yellow-500',
              variant === 'info' && 'bg-blue-500',
              variant === 'neutral' && 'bg-neutral-500',
              size === 'sm' && 'w-1.5 h-1.5',
              size === 'md' && 'w-2 h-2',
              size === 'lg' && 'w-2.5 h-2.5'
            )}
          />
        )}
        {children}
      </span>
    );
  }
);

Badge.displayName = 'Badge';

// Convenience components for common badge types
export const StatusBadge = ({ status }: { status: string }) => {
  const variants: Record<string, BadgeProps['variant']> = {
    active: 'bullish',
    inactive: 'neutral',
    pending: 'warning',
    completed: 'success',
    cancelled: 'danger',
    failed: 'danger',
    open: 'bullish',
    closed: 'neutral',
    partial: 'warning',
    filled: 'success',
    rejected: 'danger',
    expired: 'neutral',
    triggered: 'info',
  };

  return <Badge variant={variants[status?.toLowerCase()] || 'default'}>{status}</Badge>;
};

export const SignalTypeBadge = ({ type }: { type: string }) => {
  const variants: Record<string, BadgeProps['variant']> = {
    BUY: 'bullish',
    SELL: 'bearish',
    STRONG_BUY: 'success',
    STRONG_SELL: 'danger',
    HOLD: 'neutral',
    ACCUMULATE: 'info',
    DISTRIBUTE: 'warning',
  };

  return <Badge variant={variants[type] || 'default'}>{type}</Badge>;
};

export const SentimentBadge = ({ sentiment }: { sentiment: string }) => {
  const variants: Record<string, BadgeProps['variant']> = {
    positive: 'bullish',
    negative: 'bearish',
    neutral: 'neutral',
    very_positive: 'success',
    very_negative: 'danger',
  };

  return <Badge variant={variants[sentiment?.toLowerCase()] || 'default'}>{sentiment}</Badge>;
};

export const ImpactBadge = ({ impact }: { impact: string }) => {
  const variants: Record<string, BadgeProps['variant']> = {
    high: 'danger',
    medium: 'warning',
    low: 'info',
    critical: 'danger',
  };

  return <Badge variant={variants[impact?.toLowerCase()] || 'default'}>{impact}</Badge>;
};