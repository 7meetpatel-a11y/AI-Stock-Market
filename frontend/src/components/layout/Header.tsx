'use client';

import { useState, useRef, useEffect, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Dropdown, UserMenu } from '@/components/ui/Dropdown';
import { useThemeStore } from '@/lib/theme';
import { useNotificationStore } from '@/lib/notifications';
import { useAuthStore } from '@/lib/auth';
import { Badge } from '@/components/ui/Badge';

interface HeaderProps {
  onMenuClick: () => void;
  marketStatus?: {
    isOpen: boolean;
    session: string;
  };
  children?: ReactNode;
}

export function Header({ onMenuClick, marketStatus, children }: HeaderProps) {
  const { theme, resolvedTheme, setTheme } = useThemeStore();
  const { unreadCount, fetchNotifications } = useNotificationStore();
  const { user, isAuthenticated } = useAuthStore();
  const [showNotifications, setShowNotifications] = useState(false);
  const notificationsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (notificationsRef.current && !notificationsRef.current.contains(event.target as Node)) {
        setShowNotifications(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      fetchNotifications({ unread_only: true, page_size: 5 });
    }
  }, [isAuthenticated, fetchNotifications]);

  return (
    <header className={cn('header', children && 'justify-start')}>
      <div className="flex items-center gap-4">
        {/* Mobile menu button */}
        <Button
          variant="ghost"
          size="sm"
          onClick={onMenuClick}
          className="lg:hidden"
          aria-label="Toggle menu"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </Button>

        {/* Logo - hidden on mobile */}
        <Link href="/dashboard" className="hidden sm:flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center">
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <span className="font-bold text-xl text-text-primary">StockAI</span>
        </Link>

        {/* Custom children (e.g., page title) */}
        {children && <div className="flex-1">{children}</div>}
      </div>

      <div className="flex items-center gap-2">
        {/* Market Status */}
        {marketStatus && (
          <MarketStatusBadge status={marketStatus} />
        )}

        {/* Theme Toggle */}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            const themes: Array<'light' | 'dark' | 'system'> = ['light', 'dark', 'system'];
            const currentIndex = themes.indexOf(theme);
            setTheme(themes[(currentIndex + 1) % themes.length]);
          }}
          aria-label={`Current theme: ${resolvedTheme}. Click to change.`}
          title={`Theme: ${resolvedTheme}`}
        >
          {resolvedTheme === 'dark' ? (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          ) : (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
            </svg>
          )}
        </Button>

        {/* Notifications */}
        {isAuthenticated && (
          <div className="relative" ref={notificationsRef}>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowNotifications(!showNotifications)}
              aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-bearish-500 text-white text-xs flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Button>

            {showNotifications && (
              <NotificationDropdown
                unreadCount={unreadCount}
                onClose={() => setShowNotifications(false)}
              />
            )}
          </div>
        )}

        {/* User Menu */}
        {isAuthenticated && user && (
          <UserMenu
            user={{
              name: user.full_name,
              email: user.email,
              avatar: user.avatar_url,
            }}
            onProfileClick={() => {}}
            onSettingsClick={() => {}}
            onLogoutClick={() => useAuthStore.getState().clearAuth()}
          />
        )}

        {!isAuthenticated && (
          <div className="hidden sm:flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => window.location.href = '/login'}>
              Login
            </Button>
            <Button variant="primary" size="sm" onClick={() => window.location.href = '/register'}>
              Sign Up
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}

function MarketStatusBadge({ status }: { status: { isOpen: boolean; session: string } }) {
  const { isOpen, session } = status;

  const sessionLabels: Record<string, string> = {
    'pre-market': 'Pre-Market',
    market: 'Market Open',
    'post-market': 'Post-Market',
    closed: 'Market Closed',
  };

  return (
    <span className={cn(
      'market-status',
      isOpen ? 'open' : session === 'closed' ? 'closed' : 'pre-market'
    )}>
      <span className={cn(
        'w-1.5 h-1.5 rounded-full',
        isOpen ? 'bg-bullish-500' : 'bg-neutral-400'
      )} />
      {sessionLabels[session] || session}
    </span>
  );
}

function NotificationDropdown({ unreadCount, onClose }: { unreadCount: number; onClose: () => void }) {
  // In a real implementation, this would fetch from the notification store
  const notifications = [
    {
      id: '1',
      type: 'signal',
      title: 'New BUY Signal',
      message: 'Strong BUY signal generated for RELIANCE',
      timestamp: new Date().toISOString(),
      is_read: false,
    },
    {
      id: '2',
      type: 'news',
      title: 'Breaking News',
      message: 'RBI announces new monetary policy',
      timestamp: new Date(Date.now() - 3600000).toISOString(),
      is_read: false,
    },
    {
      id: '3',
      type: 'price_alert',
      title: 'Price Alert',
      message: 'TCS crossed ₹3,500 resistance',
      timestamp: new Date(Date.now() - 7200000).toISOString(),
      is_read: true,
    },
  ];

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const mins = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return date.toLocaleDateString();
  };

  return (
    <div className="absolute right-0 mt-2 w-80 bg-surface-primary border border-border-primary rounded-lg shadow-lg py-1 z-50 animate-fade-in">
      <div className="px-4 py-3 border-b border-border-primary flex items-center justify-between">
        <h3 className="font-semibold text-text-primary">Notifications</h3>
        {unreadCount > 0 && (
          <Button variant="ghost" size="sm" onClick={onClose}>
            Mark all read
          </Button>
        )}
      </div>
      <div className="max-h-96 overflow-y-auto">
        {notifications.map((notification) => (
          <button
            key={notification.id}
            onClick={onClose}
            className={cn(
              'w-full px-4 py-3 text-left hover:bg-surface-secondary transition-colors',
              !notification.is_read && 'bg-blue-50/50 dark:bg-blue-900/10'
            )}
          >
            <div className="flex items-start gap-3">
              <div className={cn(
                'w-2 h-2 mt-2 rounded-full flex-shrink-0',
                notification.type === 'signal' && 'bg-blue-500',
                notification.type === 'news' && 'bg-purple-500',
                notification.type === 'price_alert' && 'bg-bullish-500'
              )} />
              <div className="flex-1 min-w-0">
                <p className={cn('text-sm font-medium', !notification.is_read && 'font-semibold')}>
                  {notification.title}
                </p>
                <p className="text-xs text-text-muted mt-0.5 truncate">{notification.message}</p>
                <p className="text-xs text-text-muted mt-1">{formatTime(notification.timestamp)}</p>
              </div>
              {!notification.is_read && (
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 flex-shrink-0 mt-1.5" />
              )}
            </div>
          </button>
        ))}
      </div>
      <div className="px-4 py-3 border-t border-border-primary">
        <Button variant="outline" className="w-full" onClick={onClose}>
          View All Notifications
        </Button>
      </div>
    </div>
  );
}

// Import Link
import Link from 'next/link';