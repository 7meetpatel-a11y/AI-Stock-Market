import { useNotificationStore } from '../notifications';
import { act } from '@testing-library/react';

describe('Notification Store', () => {
  beforeEach(() => {
    useNotificationStore.setState({
      notifications: [],
      unreadCount: 0,
      isConnected: false,
      isLoading: false,
      error: null,
    });
    jest.clearAllMocks();
  });

  describe('Initial State', () => {
    it('has correct initial state', () => {
      const state = useNotificationStore.getState();
      expect(state.notifications).toEqual([]);
      expect(state.unreadCount).toBe(0);
      expect(state.isConnected).toBe(false);
      expect(state.isLoading).toBe(false);
      expect(state.error).toBeNull();
    });
  });

  describe('addNotification', () => {
    it('adds notification to the list', () => {
      const notification = {
        id: '1',
        type: 'info',
        title: 'Test Notification',
        message: 'This is a test',
        timestamp: new Date().toISOString(),
        read: false,
      };

      act(() => {
        useNotificationStore.getState().addNotification(notification);
      });

      const state = useNotificationStore.getState();
      expect(state.notifications).toHaveLength(1);
      expect(state.notifications[0]).toEqual(notification);
      expect(state.unreadCount).toBe(1);
    });

    it('adds multiple notifications', () => {
      const notifications = [
        { id: '1', type: 'info', title: 'Test 1', message: 'Message 1', timestamp: new Date().toISOString(), read: false },
        { id: '2', type: 'warning', title: 'Test 2', message: 'Message 2', timestamp: new Date().toISOString(), read: false },
      ];

      act(() => {
        notifications.forEach(n => useNotificationStore.getState().addNotification(n));
      });

      const state = useNotificationStore.getState();
      expect(state.notifications).toHaveLength(2);
      expect(state.unreadCount).toBe(2);
    });

    it('limits notifications to max count', () => {
      // Add 101 notifications (max is 100)
      for (let i = 0; i < 101; i++) {
        act(() => {
          useNotificationStore.getState().addNotification({
            id: String(i),
            type: 'info',
            title: `Test ${i}`,
            message: `Message ${i}`,
            timestamp: new Date().toISOString(),
            read: false,
          });
        });
      }

      const state = useNotificationStore.getState();
      expect(state.notifications).toHaveLength(100);
      // Should keep the newest ones
      expect(state.notifications[0].id).toBe('1');
    });
  });

  describe('markAsRead', () => {
    it('marks notification as read', () => {
      act(() => {
        useNotificationStore.getState().addNotification({
          id: '1',
          type: 'info',
          title: 'Test',
          message: 'Message',
          timestamp: new Date().toISOString(),
          read: false,
        });
      });

      act(() => {
        useNotificationStore.getState().markAsRead('1');
      });

      const state = useNotificationStore.getState();
      expect(state.notifications[0].read).toBe(true);
      expect(state.unreadCount).toBe(0);
    });

    it('does not decrement count if already read', () => {
      act(() => {
        useNotificationStore.getState().addNotification({
          id: '1',
          type: 'info',
          title: 'Test',
          message: 'Message',
          timestamp: new Date().toISOString(),
          read: true,
        });
      });

      act(() => {
        useNotificationStore.getState().markAsRead('1');
      });

      const state = useNotificationStore.getState();
      expect(state.unreadCount).toBe(0);
    });
  });

  describe('markAllAsRead', () => {
    it('marks all notifications as read', () => {
      act(() => {
        useNotificationStore.getState().addNotification({
          id: '1',
          type: 'info',
          title: 'Test 1',
          message: 'Message 1',
          timestamp: new Date().toISOString(),
          read: false,
        });
        useNotificationStore.getState().addNotification({
          id: '2',
          type: 'info',
          title: 'Test 2',
          message: 'Message 2',
          timestamp: new Date().toISOString(),
          read: false,
        });
      });

      act(() => {
        useNotificationStore.getState().markAllAsRead();
      });

      const state = useNotificationStore.getState();
      expect(state.notifications.every(n => n.read)).toBe(true);
      expect(state.unreadCount).toBe(0);
    });
  });

  describe('removeNotification', () => {
    it('removes notification from list', () => {
      act(() => {
        useNotificationStore.getState().addNotification({
          id: '1',
          type: 'info',
          title: 'Test 1',
          message: 'Message 1',
          timestamp: new Date().toISOString(),
          read: false,
        });
        useNotificationStore.getState().addNotification({
          id: '2',
          type: 'info',
          title: 'Test 2',
          message: 'Message 2',
          timestamp: new Date().toISOString(),
          read: false,
        });
      });

      act(() => {
        useNotificationStore.getState().removeNotification('1');
      });

      const state = useNotificationStore.getState();
      expect(state.notifications).toHaveLength(1);
      expect(state.notifications[0].id).toBe('2');
      expect(state.unreadCount).toBe(1);
    });
  });

  describe('clearAll', () => {
    it('clears all notifications', () => {
      act(() => {
        useNotificationStore.getState().addNotification({
          id: '1',
          type: 'info',
          title: 'Test 1',
          message: 'Message 1',
          timestamp: new Date().toISOString(),
          read: false,
        });
      });

      act(() => {
        useNotificationStore.getState().clearAll();
      });

      const state = useNotificationStore.getState();
      expect(state.notifications).toHaveLength(0);
      expect(state.unreadCount).toBe(0);
    });
  });

  describe('setConnected', () => {
    it('sets connection status', () => {
      act(() => {
        useNotificationStore.getState().setConnected(true);
      });

      expect(useNotificationStore.getState().isConnected).toBe(true);

      act(() => {
        useNotificationStore.getState().setConnected(false);
      });

      expect(useNotificationStore.getState().isConnected).toBe(false);
    });
  });

  describe('setLoading', () => {
    it('sets loading state', () => {
      act(() => {
        useNotificationStore.getState().setLoading(true);
      });

      expect(useNotificationStore.getState().isLoading).toBe(true);

      act(() => {
        useNotificationStore.getState().setLoading(false);
      });

      expect(useNotificationStore.getState().isLoading).toBe(false);
    });
  });

  describe('setError', () => {
    it('sets error message', () => {
      act(() => {
        useNotificationStore.getState().setError('Connection failed');
      });

      expect(useNotificationStore.getState().error).toBe('Connection failed');
    });
  });

  describe('getUnreadNotifications', () => {
    it('returns only unread notifications', () => {
      act(() => {
        useNotificationStore.getState().addNotification({
          id: '1',
          type: 'info',
          title: 'Read',
          message: 'Message',
          timestamp: new Date().toISOString(),
          read: true,
        });
        useNotificationStore.getState().addNotification({
          id: '2',
          type: 'info',
          title: 'Unread',
          message: 'Message',
          timestamp: new Date().toISOString(),
          read: false,
        });
      });

      const unread = useNotificationStore.getState().getUnreadNotifications();
      expect(unread).toHaveLength(1);
      expect(unread[0].id).toBe('2');
    });
  });
});