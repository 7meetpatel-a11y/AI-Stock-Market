'use client';

import { cn } from '@/lib/utils';

interface SkeletonProps {
  className?: string;
  variant?: 'text' | 'circular' | 'rectangular' | 'card';
  width?: string | number;
  height?: string | number;
  animation?: 'pulse' | 'wave' | 'none';
}

export function Skeleton({
  className,
  variant = 'text',
  width,
  height,
  animation = 'pulse',
}: SkeletonProps) {
  const baseStyles = {
    borderRadius: variant === 'circular' ? '50%' : variant === 'text' ? '0.25rem' : '0.5rem',
    width: typeof width === 'number' ? `${width}px` : width,
    height: typeof height === 'number' ? `${height}px` : height,
  };

  const animationClasses = {
    pulse: 'animate-pulse',
    wave: 'animate-[wave_1.5s_ease-in-out_infinite]',
    none: '',
  };

  return (
    <div
      className={cn('bg-surface-tertiary', animationClasses[animation], className)}
      style={baseStyles}
    />
  );
}

export function SkeletonText({ lines = 3, className, ...props }: { lines?: number; className?: string } & Omit<SkeletonProps, 'variant'>) {
  return (
    <div className={cn('space-y-2', className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} variant="text" width={i === lines - 1 ? '60%' : '100%' } {...props} />
      ))}
    </div>
  );
}

export function SkeletonCard({ className, ...props }: { className?: string } & Omit<SkeletonProps, 'variant'>) {
  return (
    <div className={cn('card p-4 space-y-4', className)}>
      <div className="flex items-center justify-between">
        <Skeleton variant="rectangular" width="40%" height="24px" {...props} />
        <Skeleton variant="circular" width="32px" height="32px" {...props} />
      </div>
      <Skeleton variant="rectangular" width="100%" height="16px" {...props} />
      <Skeleton variant="rectangular" width="60%" height="16px" {...props} />
      <div className="flex gap-4">
        <Skeleton variant="rectangular" width="32px" height="32px" {...props} />
        <Skeleton variant="rectangular" width="32px" height="32px" {...props} />
        <Skeleton variant="rectangular" width="32px" height="32px" {...props} />
      </div>
    </div>
  );
}

export function SkeletonTable({ rows = 5, columns = 4, className }: { rows?: number; columns?: number; className?: string }) {
  return (
    <div className={cn('table-container', className)}>
      <table className="table w-full">
        <thead>
          <tr>
            {Array.from({ length: columns }).map((_, i) => (
              <th key={i} className="px-4 py-3 text-left font-semibold text-text-secondary bg-surface-secondary border-b border-border-primary">
                <Skeleton variant="text" width="80%" height="16px" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, rowIndex) => (
            <tr key={rowIndex} className="transition-colors">
              {Array.from({ length: columns }).map((_, colIndex) => (
                <td key={colIndex} className="px-4 py-3 border-b border-border-secondary">
                  <Skeleton variant="text" width="90%" height="16px" />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SkeletonChart({ className, height = 300 }: { className?: string; height?: number }) {
  return (
    <div className={cn('tradingview-chart relative', className)} style={{ height: `${height}px` }}>
      <div className="absolute inset-0 bg-surface-secondary/50 rounded-lg animate-pulse" />
      <div className="absolute bottom-4 left-4 right-4 flex justify-between">
        <Skeleton variant="rectangular" width="80px" height="20px" />
        <Skeleton variant="rectangular" width="80px" height="20px" />
        <Skeleton variant="rectangular" width="80px" height="20px" />
      </div>
    </div>
  );
}

export function SkeletonPriceCard({ className }: { className?: string }) {
  return (
    <div className={cn('card p-4', className)}>
      <div className="flex items-start justify-between">
        <div>
          <Skeleton variant="text" width="80px" height="16px" />
          <Skeleton variant="text" width="120px" height="12px" className="mt-1" />
        </div>
        <Skeleton variant="circular" width="8px" height="8px" className="mt-1" />
      </div>
      <div className="mt-4 flex items-baseline gap-2">
        <Skeleton variant="text" width="100px" height="32px" className="font-mono" />
        <Skeleton variant="text" width="100px" height="20px" />
      </div>
      <div className="mt-2 flex gap-4 text-xs">
        <Skeleton variant="text" width="80px" height="12px" />
        <Skeleton variant="text" width="80px" height="12px" />
        <Skeleton variant="text" width="80px" height="12px" />
        <Skeleton variant="text" width="80px" height="12px" />
      </div>
    </div>
  );
}

export function SkeletonWatchlistItem({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center justify-between p-3 border-b border-border-secondary', className)}>
      <div className="flex items-center gap-3">
        <Skeleton variant="circular" width="40px" height="40px" />
        <div>
          <Skeleton variant="text" width="100px" height="16px" />
          <Skeleton variant="text" width="150px" height="12px" className="mt-1" />
        </div>
      </div>
      <div className="flex items-center gap-4 text-right">
        <Skeleton variant="text" width="80px" height="20px" className="font-mono" />
        <Skeleton variant="text" width="80px" height="16px" />
      </div>
    </div>
  );
}

export function SkeletonSignalCard({ className }: { className?: string }) {
  return (
    <div className={cn('card p-4', className)}>
      <div className="flex items-start justify-between mb-3">
        <div>
          <Skeleton variant="text" width="100px" height="16px" />
          <Skeleton variant="text" width="150px" height="12px" className="mt-1" />
        </div>
        <Skeleton variant="rectangular" width="80px" height="24px" />
      </div>
      <div className="grid grid-cols-3 gap-4 mb-3">
        <div>
          <Skeleton variant="text" width="40px" height="12px" />
          <Skeleton variant="text" width="60px" height="20px" className="mt-1 font-mono" />
        </div>
        <div>
          <Skeleton variant="text" width="40px" height="12px" />
          <Skeleton variant="text" width="60px" height="20px" className="mt-1 font-mono" />
        </div>
        <div>
          <Skeleton variant="text" width="40px" height="12px" />
          <Skeleton variant="text" width="60px" height="20px" className="mt-1 font-mono" />
        </div>
      </div>
      <div className="flex gap-2">
        <Skeleton variant="rectangular" width="80px" height="32px" />
        <Skeleton variant="rectangular" width="80px" height="32px" />
      </div>
    </div>
  );
}