import { useAuthStore } from '../auth';
import { act } from '@testing-library/react';

describe('Auth Store', () => {
  beforeEach(() => {
    // Reset store state
    useAuthStore.setState({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
    });
    localStorage.clear();
    jest.clearAllMocks();
  });

  describe('Initial State', () => {
    it('has correct initial state', () => {
      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.accessToken).toBeNull();
      expect(state.refreshToken).toBeNull();
      expect(state.isAuthenticated).toBe(false);
      expect(state.isLoading).toBe(false);
      expect(state.error).toBeNull();
    });
  });

  describe('setTokens', () => {
    it('sets tokens and updates authentication state', () => {
      act(() => {
        useAuthStore.getState().setTokens('access-token', 'refresh-token');
      });

      const state = useAuthStore.getState();
      expect(state.accessToken).toBe('access-token');
      expect(state.refreshToken).toBe('refresh-token');
      expect(state.isAuthenticated).toBe(true);
    });

    it('persists tokens to localStorage', () => {
      act(() => {
        useAuthStore.getState().setTokens('access-token', 'refresh-token');
      });

      expect(localStorage.setItem).toHaveBeenCalledWith('access_token', 'access-token');
      expect(localStorage.setItem).toHaveBeenCalledWith('refresh_token', 'refresh-token');
    });
  });

  describe('setUser', () => {
    it('sets user data', () => {
      const user = { id: '1', email: 'test@example.com', full_name: 'Test User' };

      act(() => {
        useAuthStore.getState().setUser(user);
      });

      const state = useAuthStore.getState();
      expect(state.user).toEqual(user);
    });
  });

  describe('logout', () => {
    it('clears all auth state', () => {
      // Set initial authenticated state
      act(() => {
        useAuthStore.getState().setTokens('access-token', 'refresh-token');
        useAuthStore.getState().setUser({ id: '1', email: 'test@example.com', full_name: 'Test User' });
      });

      act(() => {
        useAuthStore.getState().logout();
      });

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.accessToken).toBeNull();
      expect(state.refreshToken).toBeNull();
      expect(state.isAuthenticated).toBe(false);
    });

    it('clears localStorage', () => {
      act(() => {
        useAuthStore.getState().setTokens('access-token', 'refresh-token');
      });

      act(() => {
        useAuthStore.getState().logout();
      });

      expect(localStorage.removeItem).toHaveBeenCalledWith('access_token');
      expect(localStorage.removeItem).toHaveBeenCalledWith('refresh_token');
    });
  });

  describe('setLoading', () => {
    it('sets loading state', () => {
      act(() => {
        useAuthStore.getState().setLoading(true);
      });

      expect(useAuthStore.getState().isLoading).toBe(true);

      act(() => {
        useAuthStore.getState().setLoading(false);
      });

      expect(useAuthStore.getState().isLoading).toBe(false);
    });
  });

  describe('setError', () => {
    it('sets error message', () => {
      act(() => {
        useAuthStore.getState().setError('Invalid credentials');
      });

      expect(useAuthStore.getState().error).toBe('Invalid credentials');
    });

    it('clears error when set to null', () => {
      act(() => {
        useAuthStore.getState().setError('Some error');
        useAuthStore.getState().setError(null);
      });

      expect(useAuthStore.getState().error).toBeNull();
    });
  });

  describe('hydrate', () => {
    it('restores state from localStorage', () => {
      localStorage.getItem.mockImplementation((key) => {
        if (key === 'access_token') return 'stored-access-token';
        if (key === 'refresh_token') return 'stored-refresh-token';
        return null;
      });

      act(() => {
        useAuthStore.getState().hydrate();
      });

      const state = useAuthStore.getState();
      expect(state.accessToken).toBe('stored-access-token');
      expect(state.refreshToken).toBe('stored-refresh-token');
      expect(state.isAuthenticated).toBe(true);
    });

    it('handles missing tokens gracefully', () => {
      localStorage.getItem.mockReturnValue(null);

      act(() => {
        useAuthStore.getState().hydrate();
      });

      const state = useAuthStore.getState();
      expect(state.accessToken).toBeNull();
      expect(state.refreshToken).toBeNull();
      expect(state.isAuthenticated).toBe(false);
    });
  });

  describe('updateUser', () => {
    it('updates user data partially', () => {
      act(() => {
        useAuthStore.getState().setUser({ id: '1', email: 'test@example.com', full_name: 'Test User' });
      });

      act(() => {
        useAuthStore.getState().updateUser({ full_name: 'Updated Name' });
      });

      const state = useAuthStore.getState();
      expect(state.user?.full_name).toBe('Updated Name');
      expect(state.user?.email).toBe('test@example.com');
    });
  });
});