import { useThemeStore } from '../theme';
import { act } from '@testing-library/react';

// Mock matchMedia
const mockMatchMedia = jest.fn();
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: mockMatchMedia,
});

describe('Theme Store', () => {
  beforeEach(() => {
    useThemeStore.setState({
      theme: 'system',
      resolvedTheme: 'light',
      isInitialized: false,
    });
    localStorage.clear();
    jest.clearAllMocks();
    mockMatchMedia.mockReturnValue({ matches: false, addEventListener: jest.fn(), removeEventListener: jest.fn() });
  });

  describe('Initial State', () => {
    it('has correct initial state', () => {
      const state = useThemeStore.getState();
      expect(state.theme).toBe('system');
      expect(state.resolvedTheme).toBe('light');
      expect(state.isInitialized).toBe(false);
    });
  });

  describe('setTheme', () => {
    it('sets theme to light', () => {
      act(() => {
        useThemeStore.getState().setTheme('light');
      });

      const state = useThemeStore.getState();
      expect(state.theme).toBe('light');
      expect(state.resolvedTheme).toBe('light');
    });

    it('sets theme to dark', () => {
      act(() => {
        useThemeStore.getState().setTheme('dark');
      });

      const state = useThemeStore.getState();
      expect(state.theme).toBe('dark');
      expect(state.resolvedTheme).toBe('dark');
    });

    it('sets theme to system', () => {
      mockMatchMedia.mockReturnValue({ matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn() });

      act(() => {
        useThemeStore.getState().setTheme('system');
      });

      const state = useThemeStore.getState();
      expect(state.theme).toBe('system');
      expect(state.resolvedTheme).toBe('dark');
    });

    it('persists theme to localStorage', () => {
      act(() => {
        useThemeStore.getState().setTheme('dark');
      });

      expect(localStorage.setItem).toHaveBeenCalledWith('theme', 'dark');
    });

    it('applies theme to document', () => {
      act(() => {
        useThemeStore.getState().setTheme('dark');
      });

      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });
  });

  describe('toggleTheme', () => {
    it('toggles between light and dark', () => {
      act(() => {
        useThemeStore.getState().setTheme('light');
      });

      act(() => {
        useThemeStore.getState().toggleTheme();
      });

      expect(useThemeStore.getState().theme).toBe('dark');

      act(() => {
        useThemeStore.getState().toggleTheme();
      });

      expect(useThemeStore.getState().theme).toBe('light');
    });

    it('toggles from system to dark', () => {
      act(() => {
        useThemeStore.getState().setTheme('system');
      });

      act(() => {
        useThemeStore.getState().toggleTheme();
      });

      expect(useThemeStore.getState().theme).toBe('dark');
    });
  });

  describe('initialize', () => {
    it('loads theme from localStorage', () => {
      localStorage.getItem.mockReturnValue('dark');
      mockMatchMedia.mockReturnValue({ matches: false, addEventListener: jest.fn(), removeEventListener: jest.fn() });

      act(() => {
        useThemeStore.getState().initialize();
      });

      const state = useThemeStore.getState();
      expect(state.theme).toBe('dark');
      expect(state.resolvedTheme).toBe('dark');
      expect(state.isInitialized).toBe(true);
    });

    it('uses system preference when no stored theme', () => {
      localStorage.getItem.mockReturnValue(null);
      mockMatchMedia.mockReturnValue({ matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn() });

      act(() => {
        useThemeStore.getState().initialize();
      });

      const state = useThemeStore.getState();
      expect(state.theme).toBe('system');
      expect(state.resolvedTheme).toBe('dark');
      expect(state.isInitialized).toBe(true);
    });

    it('defaults to light when no stored theme and no system preference', () => {
      localStorage.getItem.mockReturnValue(null);
      mockMatchMedia.mockReturnValue({ matches: false, addEventListener: jest.fn(), removeEventListener: jest.fn() });

      act(() => {
        useThemeStore.getState().initialize();
      });

      const state = useThemeStore.getState();
      expect(state.theme).toBe('system');
      expect(state.resolvedTheme).toBe('light');
      expect(state.isInitialized).toBe(true);
    });
  });

  describe('resolveTheme', () => {
    it('returns light for light theme', () => {
      act(() => {
        useThemeStore.getState().setTheme('light');
      });

      expect(useThemeStore.getState().resolvedTheme).toBe('light');
    });

    it('returns dark for dark theme', () => {
      act(() => {
        useThemeStore.getState().setTheme('dark');
      });

      expect(useThemeStore.getState().resolvedTheme).toBe('dark');
    });

    it('returns system preference for system theme', () => {
      mockMatchMedia.mockReturnValue({ matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn() });

      act(() => {
        useThemeStore.getState().setTheme('system');
      });

      expect(useThemeStore.getState().resolvedTheme).toBe('dark');
    });
  });
});