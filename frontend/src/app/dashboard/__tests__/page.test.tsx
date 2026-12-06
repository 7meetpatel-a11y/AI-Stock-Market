import { render, screen, waitFor } from '@testing-library/react';
import DashboardPage from '../page';

// Mock the API
jest.mock('@/lib/api', () => ({
  api: {
    market: {
      getIndices: jest.fn(),
      getMarketStatus: jest.fn(),
      getQuotes: jest.fn(),
    },
  },
}));

// Mock the socket store
jest.mock('@/lib/socket', () => ({
  useSocketStore: jest.fn(() => ({
    isConnected: true,
    subscribePrices: jest.fn(),
    unsubscribePrices: jest.fn(),
  })),
}));

// Mock the auth store
jest.mock('@/lib/auth', () => ({
  useAuthStore: jest.fn(() => ({
    isAuthenticated: true,
    user: { id: '1', name: 'Test User', email: 'test@example.com' },
  })),
}));

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/dashboard',
}));

import { api } from '@/lib/api';

const mockIndices = [
  { symbol: 'NIFTY 50', price: 22000, change: 150, change_percent: 0.68, high: 22100, low: 21900 },
  { symbol: 'SENSEX', price: 73000, change: -50, change_percent: -0.07, high: 73200, low: 72800 },
];

const mockMarketStatus = { is_open: true, status: 'open', next_open: null, next_close: null };

const mockQuotes = [
  { symbol: 'RELIANCE', price: 2500, change: 50, change_percent: 2.0 },
  { symbol: 'TCS', price: 3500, change: -20, change_percent: -0.57 },
  { symbol: 'HDFCBANK', price: 1600, change: 15, change_percent: 0.95 },
];

describe('Dashboard Page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (api.market.getIndices as jest.Mock).mockResolvedValue({ data: mockIndices });
    (api.market.getMarketStatus as jest.Mock).mockResolvedValue({ data: mockMarketStatus });
    (api.market.getQuotes as jest.Mock).mockResolvedValue({ data: mockQuotes });
  });

  it('renders dashboard title', async () => {
    render(<DashboardPage />);
    await waitFor(() => {
      expect(screen.getByText(/dashboard/i)).toBeInTheDocument();
    });
  });

  it('displays market indices', async () => {
    render(<DashboardPage />);
    await waitFor(() => {
      expect(screen.getByText(/nifty 50/i)).toBeInTheDocument();
      expect(screen.getByText(/sensex/i)).toBeInTheDocument();
    });
  });

  it('displays market status', async () => {
    render(<DashboardPage />);
    await waitFor(() => {
      expect(screen.getByText(/market open/i)).toBeInTheDocument();
    });
  });

  it('displays top gainers', async () => {
    render(<DashboardPage />);
    await waitFor(() => {
      expect(screen.getByText(/top gainers/i)).toBeInTheDocument();
      expect(screen.getByText(/reliance/i)).toBeInTheDocument();
    });
  });

  it('displays top losers', async () => {
    render(<DashboardPage />);
    await waitFor(() => {
      expect(screen.getByText(/top losers/i)).toBeInTheDocument();
      expect(screen.getByText(/tcs/i)).toBeInTheDocument();
    });
  });

  it('shows loading skeletons while fetching', async () => {
    (api.market.getIndices as jest.Mock).mockImplementation(() => new Promise(resolve => setTimeout(() => resolve({ data: mockIndices }), 100)));

    render(<DashboardPage />);

    // Should show skeletons initially
    expect(screen.getByTestId('index-skeleton')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.queryByTestId('index-skeleton')).not.toBeInTheDocument();
    });
  });

  it('handles error state', async () => {
    (api.market.getIndices as jest.Mock).mockRejectedValue(new Error('Failed to fetch'));

    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText(/failed to load/i)).toBeInTheDocument();
    });
  });
});