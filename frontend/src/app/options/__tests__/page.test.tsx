import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import OptionsPage from '../page';
import { useAuthStore } from '@/lib/auth';

// Mock the auth store
jest.mock('@/lib/auth', () => ({
  useAuthStore: jest.fn(),
}));

// Mock the API
jest.mock('@/lib/api', () => ({
  api: {
    options: {
      getOptionChain: jest.fn(),
      getGreeks: jest.fn(),
      getIVSurface: jest.fn(),
      getStrategies: jest.fn(),
    },
    market: {
      searchSymbols: jest.fn(),
      getQuote: jest.fn(),
    },
  },
}));

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/options',
  useSearchParams: () => ({ get: jest.fn() }),
}));

import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';

const mockOptionChain = [
  { strike: 2400, call_oi: 10000, call_volume: 5000, call_iv: 0.25, put_oi: 8000, put_volume: 3000, put_iv: 0.28 },
  { strike: 2450, call_oi: 15000, call_volume: 8000, call_iv: 0.23, put_oi: 12000, put_volume: 6000, put_iv: 0.26 },
  { strike: 2500, call_oi: 20000, call_volume: 10000, call_iv: 0.22, put_oi: 18000, put_volume: 9000, put_iv: 0.25 },
  { strike: 2550, call_oi: 18000, call_volume: 9000, call_iv: 0.24, put_oi: 15000, put_volume: 7000, put_iv: 0.27 },
  { strike: 2600, call_oi: 12000, call_volume: 6000, call_iv: 0.26, put_oi: 10000, put_volume: 5000, put_iv: 0.29 },
];

const mockGreeks = {
  delta: 0.55,
  gamma: 0.02,
  theta: -15.5,
  vega: 25.3,
  rho: 0.8,
};

const mockStrategies = [
  { name: 'Bull Call Spread', max_profit: 5000, max_loss: 2000, breakeven: 2520, probability: 0.65 },
  { name: 'Iron Condor', max_profit: 3000, max_loss: 5000, breakeven: [2450, 2550], probability: 0.70 },
];

describe('Options Page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useAuthStore as jest.Mock).mockReturnValue({
      isAuthenticated: true,
      user: { id: '1', name: 'Test User', email: 'test@example.com' },
    });
    (api.options.getOptionChain as jest.Mock).mockResolvedValue({ data: mockOptionChain });
    (api.options.getGreeks as jest.Mock).mockResolvedValue({ data: mockGreeks });
    (api.options.getStrategies as jest.Mock).mockResolvedValue({ data: mockStrategies });
    (api.market.getQuote as jest.Mock).mockResolvedValue({ data: { symbol: 'RELIANCE', price: 2500 } });
    (api.market.searchSymbols as jest.Mock).mockResolvedValue({ data: [{ symbol: 'RELIANCE', name: 'Reliance Industries' }] });
  });

  it('renders options title', async () => {
    render(<OptionsPage />);
    await waitFor(() => {
      expect(screen.getByText(/options analytics/i)).toBeInTheDocument();
    });
  });

  it('displays symbol selector', async () => {
    render(<OptionsPage />);
    await waitFor(() => {
      expect(screen.getByLabelText(/symbol/i)).toBeInTheDocument();
      expect(screen.getByText(/reliance/i)).toBeInTheDocument();
    });
  });

  it('displays option chain table', async () => {
    render(<OptionsPage />);
    await waitFor(() => {
      expect(screen.getByText(/option chain/i)).toBeInTheDocument();
      expect(screen.getByText(/2400/i)).toBeInTheDocument();
      expect(screen.getByText(/2500/i)).toBeInTheDocument();
      expect(screen.getByText(/2600/i)).toBeInTheDocument();
    });
  });

  it('shows call and put data', async () => {
    render(<OptionsPage />);
    await waitFor(() => {
      expect(screen.getByText(/call oi/i)).toBeInTheDocument();
      expect(screen.getByText(/put oi/i)).toBeInTheDocument();
      expect(screen.getByText(/call iv/i)).toBeInTheDocument();
      expect(screen.getByText(/put iv/i)).toBeInTheDocument();
    });
  });

  it('highlights ATM strike', async () => {
    render(<OptionsPage />);
    await waitFor(() => {
      const atmRow = screen.getByText(/2500/i).closest('tr');
      expect(atmRow).toHaveClass('bg-primary-50');
    });
  });

  it('displays Greeks', async () => {
    render(<OptionsPage />);
    await waitFor(() => {
      expect(screen.getByText(/greeks/i)).toBeInTheDocument();
      expect(screen.getByText(/delta/i)).toBeInTheDocument();
      expect(screen.getByText(/gamma/i)).toBeInTheDocument();
      expect(screen.getByText(/theta/i)).toBeInTheDocument();
      expect(screen.getByText(/vega/i)).toBeInTheDocument();
      expect(screen.getByText(/0.55/i)).toBeInTheDocument();
      expect(screen.getByText(/-15.5/i)).toBeInTheDocument();
    });
  });

  it('displays strategies', async () => {
    render(<OptionsPage />);
    await waitFor(() => {
      expect(screen.getByText(/strategies/i)).toBeInTheDocument();
      expect(screen.getByText(/bull call spread/i)).toBeInTheDocument();
      expect(screen.getByText(/iron condor/i)).toBeInTheDocument();
    });
  });

  it('shows strategy details', async () => {
    render(<OptionsPage />);
    await waitFor(() => {
      expect(screen.getByText(/max profit/i)).toBeInTheDocument();
      expect(screen.getByText(/max loss/i)).toBeInTheDocument();
      expect(screen.getByText(/breakeven/i)).toBeInTheDocument();
      expect(screen.getByText(/probability/i)).toBeInTheDocument();
    });
  });

  it('filters by expiry date', async () => {
    render(<OptionsPage />);
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /expiry/i }));
      expect(screen.getByRole('option', { name: /this week/i })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: /next week/i })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: /this month/i })).toBeInTheDocument();
    });
  });

  it('shows IV chart', async () => {
    render(<OptionsPage />);
    await waitFor(() => {
      expect(screen.getByText(/implied volatility/i)).toBeInTheDocument();
      // Chart would be rendered via Recharts/Lightweight Charts
    });
  });

  it('handles error state', async () => {
    (api.options.getOptionChain as jest.Mock).mockRejectedValue(new Error('Failed to fetch'));

    render(<OptionsPage />);
    await waitFor(() => {
      expect(screen.getByText(/failed to load option chain/i)).toBeInTheDocument();
    });
  });

  it('shows loading state', async () => {
    (api.options.getOptionChain as jest.Mock).mockImplementation(() => new Promise(resolve => setTimeout(() => resolve({ data: mockOptionChain }), 100)));

    render(<OptionsPage />);
    expect(screen.getByText(/loading/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
    });
  });
});