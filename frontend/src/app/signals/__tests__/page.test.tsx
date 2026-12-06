import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SignalsPage from '../page';
import { useAuthStore } from '@/lib/auth';

// Mock the auth store
jest.mock('@/lib/auth', () => ({
  useAuthStore: jest.fn(),
}));

// Mock the API
jest.mock('@/lib/api', () => ({
  api: {
    signals: {
      getSignals: jest.fn(),
      getActiveSignals: jest.fn(),
    },
    market: {
      searchSymbols: jest.fn(),
    },
  },
}));

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/signals',
  useSearchParams: () => ({ get: jest.fn() }),
}));

import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';

const mockSignals = [
  {
    id: '1',
    symbol: 'RELIANCE',
    signal_type: 'BUY',
    entry_price: 2500,
    stop_loss: 2400,
    take_profit: [2600, 2700, 2800],
    confidence: 0.8,
    horizon: 'SWING',
    status: 'ACTIVE',
    created_at: '2024-01-15T10:00:00Z',
    indicators: { rsi: 45, macd: 'bullish', supertrend: 'buy' },
  },
  {
    id: '2',
    symbol: 'TCS',
    signal_type: 'SELL',
    entry_price: 3500,
    stop_loss: 3650,
    take_profit: [3350, 3200],
    confidence: 0.7,
    horizon: 'INTRADAY',
    status: 'ACTIVE',
    created_at: '2024-01-15T10:00:00Z',
    indicators: { rsi: 75, macd: 'bearish', supertrend: 'sell' },
  },
];

const mockActiveSignals = [
  { symbol: 'RELIANCE', signal_type: 'BUY', confidence: 0.8 },
  { symbol: 'TCS', signal_type: 'SELL', confidence: 0.7 },
];

describe('Signals Page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useAuthStore as jest.Mock).mockReturnValue({
      isAuthenticated: true,
      user: { id: '1', name: 'Test User', email: 'test@example.com' },
    });
    (api.signals.getSignals as jest.Mock).mockResolvedValue({ data: mockSignals });
    (api.signals.getActiveSignals as jest.Mock).mockResolvedValue({ data: mockActiveSignals });
    (api.market.searchSymbols as jest.Mock).mockResolvedValue({ data: [{ symbol: 'RELIANCE', name: 'Reliance Industries' }] });
  });

  it('renders signals title', async () => {
    render(<SignalsPage />);
    await waitFor(() => {
      expect(screen.getByText(/trading signals/i)).toBeInTheDocument();
    });
  });

  it('displays active signals summary', async () => {
    render(<SignalsPage />);
    await waitFor(() => {
      expect(screen.getByText(/active signals/i)).toBeInTheDocument();
      expect(screen.getByText(/2/i)).toBeInTheDocument(); // count
    });
  });

  it('displays signals in table', async () => {
    render(<SignalsPage />);
    await waitFor(() => {
      expect(screen.getByText(/reliance/i)).toBeInTheDocument();
      expect(screen.getByText(/tcs/i)).toBeInTheDocument();
      expect(screen.getByText(/buy/i)).toBeInTheDocument();
      expect(screen.getByText(/sell/i)).toBeInTheDocument();
    });
  });

  it('shows signal type badges with correct colors', async () => {
    render(<SignalsPage />);
    await waitFor(() => {
      const buyBadge = screen.getByText(/buy/i);
      const sellBadge = screen.getByText(/sell/i);
      expect(buyBadge).toHaveClass('bg-green-100');
      expect(sellBadge).toHaveClass('bg-red-100');
    });
  });

  it('shows confidence scores', async () => {
    render(<SignalsPage />);
    await waitFor(() => {
      expect(screen.getByText(/80%/i)).toBeInTheDocument();
      expect(screen.getByText(/70%/i)).toBeInTheDocument();
    });
  });

  it('opens signal detail modal', async () => {
    render(<SignalsPage />);
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /view details/i }).closest('button')!);
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText(/signal details/i)).toBeInTheDocument();
      expect(screen.getByText(/entry price/i)).toBeInTheDocument();
      expect(screen.getByText(/stop loss/i)).toBeInTheDocument();
      expect(screen.getByText(/take profit/i)).toBeInTheDocument();
    });
  });

  it('filters signals by type', async () => {
    render(<SignalsPage />);
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /buy/i }).closest('button')!);
    });

    // Should filter to only BUY signals
    await waitFor(() => {
      expect(screen.getByText(/buy/i)).toBeInTheDocument();
      expect(screen.queryByText(/sell/i)).not.toBeInTheDocument();
    });
  });

  it('filters signals by symbol', async () => {
    render(<SignalsPage />);
    await waitFor(() => {
      fireEvent.change(screen.getByPlaceholderText(/search symbol/i), { target: { value: 'REL' } });
    });

    await waitFor(() => {
      expect(screen.getByText(/reliance/i)).toBeInTheDocument();
      expect(screen.queryByText(/tcs/i)).not.toBeInTheDocument();
    });
  });

  it('filters signals by confidence', async () => {
    render(<SignalsPage />);
    await waitFor(() => {
      fireEvent.change(screen.getByLabelText(/min confidence/i), { target: { value: '75' } });
    });

    await waitFor(() => {
      expect(screen.getByText(/reliance/i)).toBeInTheDocument();
      expect(screen.queryByText(/tcs/i)).not.toBeInTheDocument();
    });
  });

  it('shows empty state when no signals', async () => {
    (api.signals.getSignals as jest.Mock).mockResolvedValue({ data: [] });

    render(<SignalsPage />);
    await waitFor(() => {
      expect(screen.getByText(/no signals available/i)).toBeInTheDocument();
    });
  });

  it('handles error state', async () => {
    (api.signals.getSignals as jest.Mock).mockRejectedValue(new Error('Failed to fetch'));

    render(<SignalsPage />);
    await waitFor(() => {
      expect(screen.getByText(/failed to load signals/i)).toBeInTheDocument();
    });
  });
});