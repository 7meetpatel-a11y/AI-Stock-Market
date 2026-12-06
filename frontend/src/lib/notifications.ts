'use client';

import { create } from 'zustand';
import { NotificationResponse, NotificationListResponse } from '@/lib/api';

interface NotificationState {
  notifications: NotificationResponse[];
  unreadCount: number;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  isLoading: boolean;
  hasMore: boolean;
  fetchNotifications: (params?: { unread_only?: boolean; page?: number; page_size?: number }) => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: (ids?: string[]) => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  addNotification: (notification: NotificationResponse) => void;
  setUnreadCount: (count: number) => void;
  clearNotifications: () => void;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  notifications: [],
  unreadCount: 0,
  total: 0,
  page: 1,
  pageSize: 20,
  totalPages: 0,
  isLoading: false,
  hasMore: true,

  fetchNotifications: async (params = {}) => {
    set({ isLoading: true });
    try {
      const api = (await import('@/lib/api')).api;
      const response = await api.getNotifications({
        ...params,
        page: params.page || get().page,
        page_size: params.page_size || get().pageSize,
      });

      if (params.page === 1 || !params.page) {
        set({
          notifications: response.notifications,
          total: response.total,
          page: response.page,
          pageSize: response.page_size,
          totalPages: response.total_pages,
          unreadCount: response.unread_count,
          hasMore: response.has_next,
          isLoading: false,
        });
      } else {
        set((state) => ({
          notifications: [...state.notifications, ...response.notifications],
          page: response.page,
          total: response.total,
          totalPages: response.total_pages,
          hasMore: response.has_next,
          isLoading: false,
        }));
      }
    } catch (error) {
      set({ isLoading: false });
      console.error('Failed to fetch notifications:', error);
    }
  },

  markAsRead: async (id: string) => {
    try {
      const api = (await import('@/lib/api')).api;
      await api.markNotificationRead(id);
      set((state) => ({
        notifications: state.notifications.map((n) =>
          n.id === id ? { ...n, is_read: true, read_at: new Date().toISOString() } : n
        ),
        unreadCount: Math.max(0, state.unreadCount - 1),
      }));
    } catch (error) {
      console.error('Failed to mark notification as read:', error);
    }
  },

  markAllAsRead: async (ids?: string[]) => {
    try {
      const api = (await import('@/lib/api')).api;
      await api.markNotificationsRead(ids);
      set((state) => ({
        notifications: state.notifications.map((n) =>
          !ids || ids.includes(n.id) ? { ...n, is_read: true, read_at: new Date().toISOString() } : n
        ),
        unreadCount: 0,
      }));
    } catch (error) {
      console.error('Failed to mark all notifications as read:', error);
    }
  },

  deleteNotification: async (id: string) => {
    try {
      const api = (await import('@/lib/api')).api;
      await api.deleteNotification(id);
      set((state) => ({
        notifications: state.notifications.filter((n) => n.id !== id),
        total: state.total - 1,
      }));
    } catch (error) {
      console.error('Failed to delete notification:', error);
    }
  },

  addNotification: (notification: NotificationResponse) => {
    set((state) => ({
      notifications: [notification, ...state.notifications].slice(0, 100),
      total: state.total + 1,
      unreadCount: notification.is_read ? state.unreadCount : state.unreadCount + 1,
    }));
  },

  setUnreadCount: (count: number) => {
    set({ unreadCount: count });
  },

  clearNotifications: () => {
    set({
      notifications: [],
      unreadCount: 0,
      total: 0,
      page: 1,
      totalPages: 0,
      hasMore: true,
    });
  },
}));

export const useNotificationSound = () => {
  const playSound = (type: 'success' | 'error' | 'warning' | 'info' = 'info') => {
    if (typeof window === 'undefined') return;
    const audio = new Audio(`/sounds/notification-${type}.mp3`);
    audio.volume = 0.3;
    audio.play().catch(() => {});
  };
  return { playSound };
};