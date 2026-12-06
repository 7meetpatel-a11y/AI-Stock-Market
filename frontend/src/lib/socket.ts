'use client';

import { create } from 'zustand';
import { io, Socket } from 'socket.io-client';

interface PriceUpdate {
  symbol: string;
  price: number;
  change: number;
  change_percent: number;
  volume: number;
  timestamp: string;
}

interface SignalUpdate {
  id: string;
  symbol: string;
  signal_type: string;
  status: string;
  current_price: number;
  entry_zone_low: number;
  entry_zone_high: number;
  stop_loss: number;
  target_zone_low?: number;
  target_zone_high?: number;
  generated_at: string;
  expires_at: string;
}

interface NewsUpdate {
  id: string;
  title: string;
  summary?: string;
  source_name: string;
  published_at: string;
  sentiment: string;
  impact: string;
  primary_symbol?: string;
  related_symbols?: string[];
}

interface PortfolioUpdate {
  portfolio_id: string;
  total_pnl: number;
  unrealized_pnl: number;
  realized_pnl: number;
  available_margin: number;
  used_margin: number;
  positions: Array<{
    instrument_id: string;
    quantity: number;
    avg_entry_price: number;
    current_price: number;
    unrealized_pnl: number;
    unrealized_pnl_pct: number;
  }>;
}

interface SocketState {
  socket: Socket | null;
  isConnected: boolean;
  reconnectAttempts: number;
  maxReconnectAttempts: number;
  subscribedSymbols: Set<string>;
  priceCallbacks: Map<string, (data: PriceUpdate) => void>;
  signalCallbacks: Map<string, (data: SignalUpdate) => void>;
  newsCallbacks: Map<string, (data: NewsUpdate) => void>;
  portfolioCallbacks: Map<string, (data: PortfolioUpdate) => void>;
  connect: () => void;
  disconnect: () => void;
  subscribePrices: (symbols: string[]) => void;
  unsubscribePrices: (symbols: string[]) => void;
  subscribeSignals: () => void;
  unsubscribeSignals: () => void;
  subscribeNews: (symbols?: string[]) => void;
  unsubscribeNews: (symbols?: string[]) => void;
  subscribePortfolio: (portfolioId: string) => void;
  unsubscribePortfolio: (portfolioId: string) => void;
  onPriceUpdate: (symbol: string, callback: (data: PriceUpdate) => void) => () => void;
  onSignalUpdate: (callback: (data: SignalUpdate) => void) => () => void;
  onNewsUpdate: (callback: (data: NewsUpdate) => void) => () => void;
  onPortfolioUpdate: (portfolioId: string, callback: (data: PortfolioUpdate) => void) => () => void;
}

const SOCKET_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:8000';

export const useSocketStore = create<SocketState>((set, get) => ({
  socket: null,
  isConnected: false,
  reconnectAttempts: 0,
  maxReconnectAttempts: 5,
  subscribedSymbols: new Set(),
  priceCallbacks: new Map(),
  signalCallbacks: new Map(),
  newsCallbacks: new Map(),
  portfolioCallbacks: new Map(),

  connect: () => {
    if (get().socket?.connected) return;

    const token = get().socket?.auth?.token || '';
    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: get().maxReconnectAttempts,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000,
    });

    socket.on('connect', () => {
      set({ isConnected: true, reconnectAttempts: 0, socket });
      console.log('WebSocket connected');

      // Resubscribe to previous subscriptions
      const { subscribedSymbols } = get();
      if (subscribedSymbols.size > 0) {
        socket.emit('subscribe:prices', Array.from(subscribedSymbols));
      }
    });

    socket.on('disconnect', (reason) => {
      set({ isConnected: false });
      console.log('WebSocket disconnected:', reason);
    });

    socket.on('connect_error', (error) => {
      set((state) => ({ reconnectAttempts: state.reconnectAttempts + 1 }));
      console.error('WebSocket connection error:', error);
    });

    socket.on('price:update', (data: PriceUpdate) => {
      const callback = get().priceCallbacks.get(data.symbol);
      if (callback) callback(data);
    });

    socket.on('signal:update', (data: SignalUpdate) => {
      get().signalCallbacks.forEach((callback) => callback(data));
    });

    socket.on('news:update', (data: NewsUpdate) => {
      get().newsCallbacks.forEach((callback) => callback(data));
    });

    socket.on('portfolio:update', (data: PortfolioUpdate) => {
      const callback = get().portfolioCallbacks.get(data.portfolio_id);
      if (callback) callback(data);
    });

    set({ socket });
  },

  disconnect: () => {
    const { socket } = get();
    if (socket) {
      socket.disconnect();
      set({ socket: null, isConnected: false, subscribedSymbols: new Set() });
    }
  },

  subscribePrices: (symbols: string[]) => {
    const { socket, subscribedSymbols } = get();
    if (!socket?.connected) return;

    const newSymbols = symbols.filter((s) => !subscribedSymbols.has(s));
    if (newSymbols.length === 0) return;

    socket.emit('subscribe:prices', newSymbols);
    set({ subscribedSymbols: new Set([...subscribedSymbols, ...newSymbols]) });
  },

  unsubscribePrices: (symbols: string[]) => {
    const { socket, subscribedSymbols } = get();
    if (!socket?.connected) return;

    socket.emit('unsubscribe:prices', symbols);
    const newSubscribed = new Set(subscribedSymbols);
    symbols.forEach((s) => newSubscribed.delete(s));
    set({ subscribedSymbols: newSubscribed });
  },

  subscribeSignals: () => {
    const { socket } = get();
    if (!socket?.connected) return;
    socket.emit('subscribe:signals');
  },

  unsubscribeSignals: () => {
    const { socket } = get();
    if (!socket?.connected) return;
    socket.emit('unsubscribe:signals');
  },

  subscribeNews: (symbols?: string[]) => {
    const { socket } = get();
    if (!socket?.connected) return;
    socket.emit('subscribe:news', symbols || []);
  },

  unsubscribeNews: (symbols?: string[]) => {
    const { socket } = get();
    if (!socket?.connected) return;
    socket.emit('unsubscribe:news', symbols || []);
  },

  subscribePortfolio: (portfolioId: string) => {
    const { socket } = get();
    if (!socket?.connected) return;
    socket.emit('subscribe:portfolio', portfolioId);
  },

  unsubscribePortfolio: (portfolioId: string) => {
    const { socket } = get();
    if (!socket?.connected) return;
    socket.emit('unsubscribe:portfolio', portfolioId);
  },

  onPriceUpdate: (symbol: string, callback: (data: PriceUpdate) => void) => {
    get().priceCallbacks.set(symbol, callback);
    return () => {
      get().priceCallbacks.delete(symbol);
    };
  },

  onSignalUpdate: (callback: (data: SignalUpdate) => void) => {
    const id = Math.random().toString(36).substring(7);
    get().signalCallbacks.set(id, callback);
    return () => {
      get().signalCallbacks.delete(id);
    };
  },

  onNewsUpdate: (callback: (data: NewsUpdate) => void) => {
    const id = Math.random().toString(36).substring(7);
    get().newsCallbacks.set(id, callback);
    return () => {
      get().newsCallbacks.delete(id);
    };
  },

  onPortfolioUpdate: (portfolioId: string, callback: (data: PortfolioUpdate) => void) => {
    get().portfolioCallbacks.set(portfolioId, callback);
    return () => {
      get().portfolioCallbacks.delete(portfolioId);
    };
  },
}));

// Initialize socket on client side
if (typeof window !== 'undefined') {
  // Delay connection to allow auth to initialize
  setTimeout(() => {
    useSocketStore.getState().connect();
  }, 1000);
}