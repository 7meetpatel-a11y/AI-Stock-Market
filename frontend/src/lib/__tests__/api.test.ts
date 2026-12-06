import { api } from '../api';

// Mock axios
jest.mock('axios', () => ({
  create: jest.fn(() => ({
    interceptors: {
      request: { use: jest.fn() },
      response: { use: jest.fn() },
    },
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
    defaults: { headers: { common: {} } },
  })),
}));

import axios from 'axios';

const mockedAxios = axios.create as jest.Mock;
let mockInstance: any;

beforeEach(() => {
  mockInstance = {
    interceptors: {
      request: { use: jest.fn() },
      response: { use: jest.fn() },
    },
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
    defaults: { headers: { common: {} } },
  };
  mockedAxios.mockReturnValue(mockInstance);

  // Clear localStorage
  localStorage.clear();
  jest.clearAllMocks();
});

describe('API Client', () => {
  describe('Authentication', () => {
    it('login sends correct request', async () => {
      const mockResponse = {
        data: {
          access_token: 'access-token',
          refresh_token: 'refresh-token',
          token_type: 'bearer',
          user: { id: '1', email: 'test@example.com', full_name: 'Test User' },
        },
      };
      mockInstance.post.mockResolvedValue(mockResponse);

      const result = await api.auth.login('test@example.com', 'password123');

      expect(mockInstance.post).toHaveBeenCalledWith('/auth/login', {
        email: 'test@example.com',
        password: 'password123',
      });
      expect(result).toEqual(mockResponse.data);
    });

    it('register sends correct request', async () => {
      const mockResponse = {
        data: {
          id: '1',
          email: 'test@example.com',
          full_name: 'Test User',
          is_verified: false,
        },
      };
      mockInstance.post.mockResolvedValue(mockResponse);

      const result = await api.auth.register({
        email: 'test@example.com',
        password: 'password123',
        full_name: 'Test User',
      });

      expect(mockInstance.post).toHaveBeenCalledWith('/auth/register', {
        email: 'test@example.com',
        password: 'password123',
        full_name: 'Test User',
      });
      expect(result).toEqual(mockResponse.data);
    });

    it('refreshToken sends correct request', async () => {
      const mockResponse = {
        data: {
          access_token: 'new-access-token',
          refresh_token: 'new-refresh-token',
          token_type: 'bearer',
        },
      };
      mockInstance.post.mockResolvedValue(mockResponse);

      const result = await api.auth.refreshToken('refresh-token');

      expect(mockInstance.post).toHaveBeenCalledWith('/auth/refresh', {
        refresh_token: 'refresh-token',
      });
      expect(result).toEqual(mockResponse.data);
    });

    it('logout sends correct request', async () => {
      mockInstance.post.mockResolvedValue({ data: { message: 'Logged out' } });

      await api.auth.logout();

      expect(mockInstance.post).toHaveBeenCalledWith('/auth/logout');
    });

    it('getCurrentUser sends correct request', async () => {
      const mockResponse = {
        data: { id: '1', email: 'test@example.com', full_name: 'Test User' },
      };
      mockInstance.get.mockResolvedValue(mockResponse);

      const result = await api.auth.getCurrentUser();

      expect(mockInstance.get).toHaveBeenCalledWith('/auth/me');
      expect(result).toEqual(mockResponse.data);
    });
  });

  describe('Market Data', () => {
    it('getQuote sends correct request', async () => {
      const mockResponse = {
        data: { symbol: 'RELIANCE', price: 2500, change: 50 },
      };
      mockInstance.get.mockResolvedValue(mockResponse);

      const result = await api.market.getQuote('RELIANCE');

      expect(mockInstance.get).toHaveBeenCalledWith('/market/quote/RELIANCE');
      expect(result).toEqual(mockResponse.data);
    });

    it('getQuotes sends correct request', async () => {
      const mockResponse = {
        data: [{ symbol: 'RELIANCE', price: 2500 }, { symbol: 'TCS', price: 3500 }],
      };
      mockInstance.get.mockResolvedValue(mockResponse);

      const result = await api.market.getQuotes(['RELIANCE', 'TCS']);

      expect(mockInstance.get).toHaveBeenCalledWith('/market/quotes', {
        params: { symbols: 'RELIANCE,TCS' },
      });
      expect(result).toEqual(mockResponse.data);
    });

    it('getIndices sends correct request', async () => {
      const mockResponse = {
        data: [{ symbol: 'NIFTY 50', price: 22000 }],
      };
      mockInstance.get.mockResolvedValue(mockResponse);

      const result = await api.market.getIndices();

      expect(mockInstance.get).toHaveBeenCalledWith('/market/indices');
      expect(result).toEqual(mockResponse.data);
    });

    it('getHistoricalData sends correct request', async () => {
      const mockResponse = { data: [] };
      mockInstance.get.mockResolvedValue(mockResponse);

      const result = await api.market.getHistoricalData('RELIANCE', '1D', '1d');

      expect(mockInstance.get).toHaveBeenCalledWith('/market/historical/RELIANCE', {
        params: { interval: '1D', period: '1d' },
      });
      expect(result).toEqual(mockResponse.data);
    });

    it('getMarketStatus sends correct request', async () => {
      const mockResponse = { data: { is_open: true, status: 'open' } };
      mockInstance.get.mockResolvedValue(mockResponse);

      const result = await api.market.getMarketStatus();

      expect(mockInstance.get).toHaveBeenCalledWith('/market/status');
      expect(result).toEqual(mockResponse.data);
    });

    it('searchSymbols sends correct request', async () => {
      const mockResponse = { data: [{ symbol: 'RELIANCE', name: 'Reliance Industries' }] };
      mockInstance.get.mockResolvedValue(mockResponse);

      const result = await api.market.searchSymbols('REL');

      expect(mockInstance.get).toHaveBeenCalledWith('/market/search', {
        params: { q: 'REL' },
      });
      expect(result).toEqual(mockResponse.data);
    });
  });

  describe('Predictions', () => {
    it('getPredictions sends correct request', async () => {
      const mockResponse = { data: [] };
      mockInstance.get.mockResolvedValue(mockResponse);

      const result = await api.predictions.getPredictions('RELIANCE');

      expect(mockInstance.get).toHaveBeenCalledWith('/predictions/RELIANCE');
      expect(result).toEqual(mockResponse.data);
    });

    it('getPredictionDetail sends correct request', async () => {
      const mockResponse = { data: { id: '1', symbol: 'RELIANCE' } };
      mockInstance.get.mockResolvedValue(mockResponse);

      const result = await api.predictions.getPredictionDetail('pred-123');

      expect(mockInstance.get).toHaveBeenCalledWith('/predictions/pred-123');
      expect(result).toEqual(mockResponse.data);
    });

    it('getModelPerformance sends correct request', async () => {
      const mockResponse = { data: [] };
      mockInstance.get.mockResolvedValue(mockResponse);

      const result = await api.predictions.getModelPerformance('RELIANCE');

      expect(mockInstance.get).toHaveBeenCalledWith('/predictions/RELIANCE/performance');
      expect(result).toEqual(mockResponse.data);
    });
  });

  describe('Signals', () => {
    it('getSignals sends correct request with filters', async () => {
      const mockResponse = { data: [] };
      mockInstance.get.mockResolvedValue(mockResponse);

      const result = await api.signals.getSignals({
        symbol: 'RELIANCE',
        signal_type: 'BUY',
        min_confidence: 0.7,
        limit: 50,
      });

      expect(mockInstance.get).toHaveBeenCalledWith('/signals', {
        params: { symbol: 'RELIANCE', signal_type: 'BUY', min_confidence: 0.7, limit: 50 },
      });
      expect(result).toEqual(mockResponse.data);
    });

    it('getActiveSignals sends correct request', async () => {
      const mockResponse = { data: [] };
      mockInstance.get.mockResolvedValue(mockResponse);

      const result = await api.signals.getActiveSignals();

      expect(mockInstance.get).toHaveBeenCalledWith('/signals/active');
      expect(result).toEqual(mockResponse.data);
    });
  });

  describe('News', () => {
    it('getNews sends correct request', async () => {
      const mockResponse = { data: [] };
      mockInstance.get.mockResolvedValue(mockResponse);

      const result = await api.news.getNews({ limit: 20, sentiment: 'positive' });

      expect(mockInstance.get).toHaveBeenCalledWith('/news', {
        params: { limit: 20, sentiment: 'positive' },
      });
      expect(result).toEqual(mockResponse.data);
    });

    it('getNewsDetail sends correct request', async () => {
      const mockResponse = { data: { id: '1', title: 'Test News' } };
      mockInstance.get.mockResolvedValue(mockResponse);

      const result = await api.news.getNewsDetail('news-123');

      expect(mockInstance.get).toHaveBeenCalledWith('/news/news-123');
      expect(result).toEqual(mockResponse.data);
    });
  });

  describe('Watchlists', () => {
    it('getWatchlists sends correct request', async () => {
      const mockResponse = { data: [] };
      mockInstance.get.mockResolvedValue(mockResponse);

      const result = await api.watchlists.getWatchlists();

      expect(mockInstance.get).toHaveBeenCalledWith('/watchlists');
      expect(result).toEqual(mockResponse.data);
    });

    it('createWatchlist sends correct request', async () => {
      const mockResponse = { data: { id: '1', name: 'My Watchlist' } };
      mockInstance.post.mockResolvedValue(mockResponse);

      const result = await api.watchlists.createWatchlist({ name: 'My Watchlist' });

      expect(mockInstance.post).toHaveBeenCalledWith('/watchlists', { name: 'My Watchlist' });
      expect(result).toEqual(mockResponse.data);
    });

    it('addToWatchlist sends correct request', async () => {
      mockInstance.post.mockResolvedValue({ data: { success: true } });

      await api.watchlists.addToWatchlist('watchlist-1', 'RELIANCE');

      expect(mockInstance.post).toHaveBeenCalledWith('/watchlists/watchlist-1/symbols', {
        symbol: 'RELIANCE',
      });
    });

    it('removeFromWatchlist sends correct request', async () => {
      mockInstance.delete.mockResolvedValue({ data: { success: true } });

      await api.watchlists.removeFromWatchlist('watchlist-1', 'RELIANCE');

      expect(mockInstance.delete).toHaveBeenCalledWith('/watchlists/watchlist-1/symbols/RELIANCE');
    });
  });

  describe('Paper Trading', () => {
    it('getPortfolios sends correct request', async () => {
      const mockResponse = { data: [] };
      mockInstance.get.mockResolvedValue(mockResponse);

      const result = await api.paperTrading.getPortfolios();

      expect(mockInstance.get).toHaveBeenCalledWith('/paper-trading/portfolios');
      expect(result).toEqual(mockResponse.data);
    });

    it('createPortfolio sends correct request', async () => {
      const mockResponse = { data: { id: '1', name: 'Test Portfolio' } };
      mockInstance.post.mockResolvedValue(mockResponse);

      const result = await api.paperTrading.createPortfolio({ name: 'Test Portfolio', initial_capital: 100000 });

      expect(mockInstance.post).toHaveBeenCalledWith('/paper-trading/portfolios', {
        name: 'Test Portfolio',
        initial_capital: 100000,
      });
      expect(result).toEqual(mockResponse.data);
    });

    it('placeOrder sends correct request', async () => {
      const mockResponse = { data: { id: '1', symbol: 'RELIANCE', quantity: 10 } };
      mockInstance.post.mockResolvedValue(mockResponse);

      const result = await api.paperTrading.placeOrder('portfolio-1', {
        symbol: 'RELIANCE',
        side: 'BUY',
        quantity: 10,
        order_type: 'MARKET',
      });

      expect(mockInstance.post).toHaveBeenCalledWith('/paper-trading/portfolios/portfolio-1/orders', {
        symbol: 'RELIANCE',
        side: 'BUY',
        quantity: 10,
        order_type: 'MARKET',
      });
      expect(result).toEqual(mockResponse.data);
    });
  });

  describe('Token Management', () => {
    it('sets authorization header when token exists', async () => {
      localStorage.setItem('access_token', 'test-token');

      // Re-import to trigger interceptor setup
      jest.resetModules();
      const { api: apiWithToken } = await import('../api');

      await apiWithToken.auth.getCurrentUser();

      expect(mockInstance.defaults.headers.common.Authorization).toBe('Bearer test-token');
    });

    it('removes authorization header when token is cleared', async () => {
      localStorage.setItem('access_token', 'test-token');
      localStorage.removeItem('access_token');

      jest.resetModules();
      const { api: apiWithoutToken } = await import('../api');

      await apiWithoutToken.auth.getCurrentUser();

      expect(mockInstance.defaults.headers.common.Authorization).toBeUndefined();
    });
  });
});