import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import WatchlistsPage from '../page';
import { useAuthStore } from '@/lib/auth';

// Mock the auth store
jest.mock('@/lib/auth', () => ({
  useAuthStore: jest.fn(),
}));

// Mock the API
jest.mock('@/lib/api', () => ({
  api: {
    watchlists: {
      getWatchlists: jest.fn(),
      createWatchlist: jest.fn(),
      addToWatchlist: jest.fn(),
      removeFromWatchlist: jest.fn(),
      deleteWatchlist: jest.fn(),
    },
    market: {
      getQuotes: jest.fn(),
    },
  },
}));

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/watchlists',
}));

import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';

const mockWatchlists = [
  { id: '1', name: 'My Portfolio', symbols: ['RELIANCE', 'TCS'], created_at: '2024-01-01T00:00:00Z' },
  { id: '2', name: 'Tech Stocks', symbols: ['INFY', 'WIPRO'], created_at: '2024-01-02T00:00:00Z' },
];

const mockQuotes = [
  { symbol: 'RELIANCE', price: 2500, change: 50, change_percent: 2.0 },
  { symbol: 'TCS', price: 3500, change: -20, change_percent: -0.57 },
];

describe('Watchlists Page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useAuthStore as jest.Mock).mockReturnValue({
      isAuthenticated: true,
      user: { id: '1', name: 'Test User', email: 'test@example.com' },
    });
    (api.watchlists.getWatchlists as jest.Mock).mockResolvedValue({ data: mockWatchlists });
    (api.market.getQuotes as jest.Mock).mockResolvedValue({ data: mockQuotes });
  });

  it('renders watchlists title', async () => {
    render(<WatchlistsPage />);
    await waitFor(() => {
      expect(screen.getByText(/watchlists/i)).toBeInTheDocument();
    });
  });

  it('displays watchlist cards', async () => {
    render(<WatchlistsPage />);
    await waitFor(() => {
      expect(screen.getByText(/my portfolio/i)).toBeInTheDocument();
      expect(screen.getByText(/tech stocks/i)).toBeInTheDocument();
    });
  });

  it('shows create watchlist button', async () => {
    render(<WatchlistsPage />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /create watchlist/i })).toBeInTheDocument();
    });
  });

  it('opens create watchlist modal on button click', async () => {
    render(<WatchlistsPage />);
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /create watchlist/i }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByLabelText(/watchlist name/i)).toBeInTheDocument();
    });
  });

  it('creates watchlist on form submit', async () => {
    (api.watchlists.createWatchlist as jest.Mock).mockResolvedValue({
      data: { id: '3', name: 'New Watchlist', symbols: [], created_at: '2024-01-03T00:00:00Z' },
    });

    render(<WatchlistsPage />);
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /create watchlist/i }));
    });

    fireEvent.change(screen.getByLabelText(/watchlist name/i), { target: { value: 'New Watchlist' } });
    fireEvent.click(screen.getByRole('button', { name: /create/i }));

    await waitFor(() => {
      expect(api.watchlists.createWatchlist).toHaveBeenCalledWith({ name: 'New Watchlist' });
    });
  });

  it('displays stocks in watchlist with real-time prices', async () => {
    render(<WatchlistsPage />);
    await waitFor(() => {
      expect(screen.getByText(/reliance/i)).toBeInTheDocument();
      expect(screen.getByText(/tcs/i)).toBeInTheDocument();
      expect(screen.getByText(/₹2,500.00/i)).toBeInTheDocument();
    });
  });

  it('opens add stock modal', async () => {
    render(<WatchlistsPage />);
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /add stock/i }).closest('button')!);
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByLabelText(/search symbol/i)).toBeInTheDocument();
    });
  });

  it('removes stock from watchlist', async () => {
    (api.watchlists.removeFromWatchlist as jest.Mock).mockResolvedValue({ data: { success: true } });

    render(<WatchlistsPage />);
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /remove/i }).closest('button')!);
    });

    await waitFor(() => {
      expect(api.watchlists.removeFromWatchlist).toHaveBeenCalledWith('1', 'RELIANCE');
    });
  });

  it('deletes watchlist', async () => {
    (api.watchlists.deleteWatchlist as jest.Mock).mockResolvedValue({ data: { success: true } });

    render(<WatchlistsPage />);
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /delete/i }).closest('button')!);
    });

    // Confirm deletion
    fireEvent.click(screen.getByRole('button', { name: /confirm/i }));

    await waitFor(() => {
      expect(api.watchlists.deleteWatchlist).toHaveBeenCalledWith('1');
    });
  });

  it('shows empty state when no watchlists', async () => {
    (api.watchlists.getWatchlists as jest.Mock).mockResolvedValue({ data: [] });

    render(<WatchlistsPage />);
    await waitFor(() => {
      expect(screen.getByText(/no watchlists yet/i)).toBeInTheDocument();
    });
  });
});