import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import PaperTradingPage from '../page';
import { useAuthStore } from '@/lib/auth';

// Mock the auth store
jest.mock('@/lib/auth', () => ({
  useAuthStore: jest.fn(),
}));

// Mock the API
jest.mock('@/lib/api', () => ({
  api: {
    paperTrading: {
      getPortfolios: jest.fn(),
      createPortfolio: jest.fn(),
      getPortfolio: jest.fn(),
      placeOrder: jest.fn(),
      getOrders: jest.fn(),
      getPositions: jest.fn(),
    },
    market: {
      getQuote: jest.fn(),
      searchSymbols: jest.fn(),
    },
  },
}));

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/paper-trading',
  useSearchParams: () => ({ get: jest.fn() }),
}));

import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';

const mockPortfolios = [
  {
    id: '1',
    name: 'Main Portfolio',
    initial_capital: 1000000,
    current_value: 1050000,
    total_pnl: 50000,
    total_pnl_percent: 5.0,
    created_at: '2024-01-01T00:00:00Z',
  },
];

const mockPositions = [
  { symbol: 'RELIANCE', quantity: 100, avg_price: 2450, current_price: 2500, pnl: 5000, pnl_percent: 2.04 },
  { symbol: 'TCS', quantity: 50, avg_price: 3400, current_price: 3500, pnl: 5000, pnl_percent: 2.94 },
];

const mockOrders = [
  { id: '1', symbol: 'RELIANCE', side: 'BUY', quantity: 100, price: 2450, status: 'FILLED', created_at: '2024-01-10T10:00:00Z' },
  { id: '2', symbol: 'TCS', side: 'BUY', quantity: 50, price: 3400, status: 'FILLED', created_at: '2024-01-12T10:00:00Z' },
];

describe('Paper Trading Page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useAuthStore as jest.Mock).mockReturnValue({
      isAuthenticated: true,
      user: { id: '1', name: 'Test User', email: 'test@example.com' },
    });
    (api.paperTrading.getPortfolios as jest.Mock).mockResolvedValue({ data: mockPortfolios });
    (api.paperTrading.getPositions as jest.Mock).mockResolvedValue({ data: mockPositions });
    (api.paperTrading.getOrders as jest.Mock).mockResolvedValue({ data: mockOrders });
    (api.market.getQuote as jest.Mock).mockResolvedValue({ data: { symbol: 'RELIANCE', price: 2500 } });
    (api.market.searchSymbols as jest.Mock).mockResolvedValue({ data: [{ symbol: 'RELIANCE', name: 'Reliance Industries' }] });
  });

  it('renders paper trading title', async () => {
    render(<PaperTradingPage />);
    await waitFor(() => {
      expect(screen.getByText(/paper trading/i)).toBeInTheDocument();
    });
  });

  it('displays portfolio summary', async () => {
    render(<PaperTradingPage />);
    await waitFor(() => {
      expect(screen.getByText(/main portfolio/i)).toBeInTheDocument();
      expect(screen.getByText(/₹10,50,000.00/i)).toBeInTheDocument();
      expect(screen.getByText(/+5.00%/i)).toBeInTheDocument();
    });
  });

  it('shows create portfolio button', async () => {
    render(<PaperTradingPage />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /create portfolio/i })).toBeInTheDocument();
    });
  });

  it('opens create portfolio modal', async () => {
    render(<PaperTradingPage />);
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /create portfolio/i }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByLabelText(/portfolio name/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/initial capital/i)).toBeInTheDocument();
    });
  });

  it('creates portfolio on form submit', async () => {
    (api.paperTrading.createPortfolio as jest.Mock).mockResolvedValue({
      data: { id: '2', name: 'Test Portfolio', initial_capital: 500000, current_value: 500000 },
    });

    render(<PaperTradingPage />);
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /create portfolio/i }));
    });

    fireEvent.change(screen.getByLabelText(/portfolio name/i), { target: { value: 'Test Portfolio' } });
    fireEvent.change(screen.getByLabelText(/initial capital/i), { target: { value: '500000' } });
    fireEvent.click(screen.getByRole('button', { name: /create/i }));

    await waitFor(() => {
      expect(api.paperTrading.createPortfolio).toHaveBeenCalledWith({
        name: 'Test Portfolio',
        initial_capital: 500000,
      });
    });
  });

  it('displays positions', async () => {
    render(<PaperTradingPage />);
    await waitFor(() => {
      expect(screen.getByText(/positions/i)).toBeInTheDocument();
      expect(screen.getByText(/reliance/i)).toBeInTheDocument();
      expect(screen.getByText(/tcs/i)).toBeInTheDocument();
      expect(screen.getByText(/₹5,000.00/i)).toBeInTheDocument();
    });
  });

  it('displays orders history', async () => {
    render(<PaperTradingPage />);
    await waitFor(() => {
      expect(screen.getByText(/orders/i)).toBeInTheDocument();
      expect(screen.getByText(/buy/i)).toBeInTheDocument();
      expect(screen.getByText(/filled/i)).toBeInTheDocument();
    });
  });

  it('opens place order modal', async () => {
    render(<PaperTradingPage />);
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /place order/i }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByLabelText(/symbol/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/side/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/quantity/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/order type/i)).toBeInTheDocument();
    });
  });

  it('places buy order', async () => {
    (api.paperTrading.placeOrder as jest.Mock).mockResolvedValue({
      data: { id: '3', symbol: 'RELIANCE', side: 'BUY', quantity: 10, status: 'PENDING' },
    });

    render(<PaperTradingPage />);
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /place order/i }));
    });

    fireEvent.change(screen.getByLabelText(/symbol/i), { target: { value: 'RELIANCE' } });
    fireEvent.click(screen.getByRole('button', { name: /buy/i }));
    fireEvent.change(screen.getByLabelText(/quantity/i), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: /place order/i }));

    await waitFor(() => {
      expect(api.paperTrading.placeOrder).toHaveBeenCalledWith('1', {
        symbol: 'RELIANCE',
        side: 'BUY',
        quantity: 10,
        order_type: 'MARKET',
      });
    });
  });

  it('shows portfolio analytics', async () => {
    render(<PaperTradingPage />);
    await waitFor(() => {
      expect(screen.getByText(/analytics/i)).toBeInTheDocument();
      expect(screen.getByText(/total return/i)).toBeInTheDocument();
      expect(screen.getByText(/win rate/i)).toBeInTheDocument();
    });
  });

  it('handles error state', async () => {
    (api.paperTrading.getPortfolios as jest.Mock).mockRejectedValue(new Error('Failed to fetch'));

    render(<PaperTradingPage />);
    await waitFor(() => {
      expect(screen.getByText(/failed to load portfolio/i)).toBeInTheDocument();
    });
  });
});