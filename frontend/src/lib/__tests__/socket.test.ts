import { useSocketStore } from '../socket';
import { act } from '@testing-library/react';

// Mock Socket.io client
const mockSocket = {
  on: jest.fn(),
  off: jest.fn(),
  emit: jest.fn(),
  disconnect: jest.fn(),
  connect: jest.fn(),
  connected: false,
  id: 'socket-id',
};

jest.mock('socket.io-client', () => ({
  io: jest.fn(() => mockSocket),
}));

describe('Socket Store', () => {
  beforeEach(() => {
    useSocketStore.setState({
      socket: null,
      isConnected: false,
      subscriptions: {
        prices: [],
        signals: [],
        news: [],
        portfolio: [],
      },
      reconnectAttempts: 0,
      error: null,
    });
    jest.clearAllMocks();
    mockSocket.connected = false;
    mockSocket.on.mockImplementation((event, callback) => {
      if (event === 'connect') {
        mockSocket.connected = true;
        callback();
      }
    });
  });

  describe('Initial State', () => {
    it('has correct initial state', () => {
      const state = useSocketStore.getState();
      expect(state.socket).toBeNull();
      expect(state.isConnected).toBe(false);
      expect(state.subscriptions.prices).toEqual([]);
      expect(state.subscriptions.signals).toEqual([]);
      expect(state.subscriptions.news).toEqual([]);
      expect(state.subscriptions.portfolio).toEqual([]);
      expect(state.reconnectAttempts).toBe(0);
      expect(state.error).toBeNull();
    });
  });

  describe('connect', () => {
    it('creates socket connection', () => {
      act(() => {
        useSocketStore.getState().connect('https://api.example.com');
      });

      const state = useSocketStore.getState();
      expect(state.socket).toBeDefined();
      expect(state.isConnected).toBe(true);
    });

    it('sets up event listeners', () => {
      act(() => {
        useSocketStore.getState().connect('https://api.example.com');
      });

      expect(mockSocket.on).toHaveBeenCalledWith('connect', expect.any(Function));
      expect(mockSocket.on).toHaveBeenCalledWith('disconnect', expect.any(Function));
      expect(mockSocket.on).toHaveBeenCalledWith('connect_error', expect.any(Function));
      expect(mockSocket.on).toHaveBeenCalledWith('price_update', expect.any(Function));
      expect(mockSocket.on).toHaveBeenCalledWith('signal_update', expect.any(Function));
      expect(mockSocket.on).toHaveBeenCalledWith('news_update', expect.any(Function));
      expect(mockSocket.on).toHaveBeenCalledWith('portfolio_update', expect.any(Function));
    });
  });

  describe('disconnect', () => {
    it('disconnects socket', () => {
      act(() => {
        useSocketStore.getState().connect('https://api.example.com');
      });

      act(() => {
        useSocketStore.getState().disconnect();
      });

      expect(mockSocket.disconnect).toHaveBeenCalled();
      expect(useSocketStore.getState().socket).toBeNull();
      expect(useSocketStore.getState().isConnected).toBe(false);
    });
  });

  describe('subscribePrices', () => {
    it('subscribes to price updates', () => {
      act(() => {
        useSocketStore.getState().connect('https://api.example.com');
        useSocketStore.getState().subscribePrices(['RELIANCE', 'TCS']);
      });

      const state = useSocketStore.getState();
      expect(state.subscriptions.prices).toEqual(['RELIANCE', 'TCS']);
      expect(mockSocket.emit).toHaveBeenCalledWith('subscribe:prices', ['RELIANCE', 'TCS']);
    });

    it('does not duplicate subscriptions', () => {
      act(() => {
        useSocketStore.getState().connect('https://api.example.com');
        useSocketStore.getState().subscribePrices(['RELIANCE']);
        useSocketStore.getState().subscribePrices(['RELIANCE', 'TCS']);
      });

      const state = useSocketStore.getState();
      expect(state.subscriptions.prices).toEqual(['RELIANCE', 'TCS']);
    });
  });

  describe('unsubscribePrices', () => {
    it('unsubscribes from price updates', () => {
      act(() => {
        useSocketStore.getState().connect('https://api.example.com');
        useSocketStore.getState().subscribePrices(['RELIANCE', 'TCS']);
        useSocketStore.getState().unsubscribePrices(['RELIANCE']);
      });

      const state = useSocketStore.getState();
      expect(state.subscriptions.prices).toEqual(['TCS']);
      expect(mockSocket.emit).toHaveBeenCalledWith('unsubscribe:prices', ['RELIANCE']);
    });
  });

  describe('subscribeSignals', () => {
    it('subscribes to signal updates', () => {
      act(() => {
        useSocketStore.getState().connect('https://api.example.com');
        useSocketStore.getState().subscribeSignals();
      });

      const state = useSocketStore.getState();
      expect(state.subscriptions.signals).toBe(true);
      expect(mockSocket.emit).toHaveBeenCalledWith('subscribe:signals');
    });
  });

  describe('subscribeNews', () => {
    it('subscribes to news updates', () => {
      act(() => {
        useSocketStore.getState().connect('https://api.example.com');
        useSocketStore.getState().subscribeNews();
      });

      const state = useSocketStore.getState();
      expect(state.subscriptions.news).toBe(true);
      expect(mockSocket.emit).toHaveBeenCalledWith('subscribe:news');
    });
  });

  describe('subscribePortfolio', () => {
    it('subscribes to portfolio updates', () => {
      act(() => {
        useSocketStore.getState().connect('https://api.example.com');
        useSocketStore.getState().subscribePortfolio('portfolio-123');
      });

      const state = useSocketStore.getState();
      expect(state.subscriptions.portfolio).toContain('portfolio-123');
      expect(mockSocket.emit).toHaveBeenCalledWith('subscribe:portfolio', 'portfolio-123');
    });
  });

  describe('reconnection', () => {
    it('increments reconnect attempts on disconnect', () => {
      act(() => {
        useSocketStore.getState().connect('https://api.example.com');
      });

      // Simulate disconnect
      const disconnectHandler = mockSocket.on.mock.calls.find(call => call[0] === 'disconnect')?.[1];
      if (disconnectHandler) {
        act(() => {
          disconnectHandler('io server disconnect');
        });
      }

      expect(useSocketStore.getState().reconnectAttempts).toBe(1);
    });

    it('resets reconnect attempts on successful reconnect', () => {
      act(() => {
        useSocketStore.getState().connect('https://api.example.com');
      });

      // Simulate disconnect
      const disconnectHandler = mockSocket.on.mock.calls.find(call => call[0] === 'disconnect')?.[1];
      if (disconnectHandler) {
        act(() => {
          disconnectHandler('io server disconnect');
        });
      }

      // Simulate reconnect
      const connectHandler = mockSocket.on.mock.calls.find(call => call[0] === 'connect')?.[1];
      if (connectHandler) {
        act(() => {
          connectHandler();
        });
      }

      expect(useSocketStore.getState().reconnectAttempts).toBe(0);
    });
  });

  describe('error handling', () => {
    it('sets error on connection error', () => {
      act(() => {
        useSocketStore.getState().connect('https://api.example.com');
      });

      const errorHandler = mockSocket.on.mock.calls.find(call => call[0] === 'connect_error')?.[1];
      if (errorHandler) {
        act(() => {
          errorHandler(new Error('Connection failed'));
        });
      }

      expect(useSocketStore.getState().error).toBe('Connection failed');
    });
  });
});