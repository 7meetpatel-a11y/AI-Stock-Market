import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import NewsPage from '../page';
import { useAuthStore } from '@/lib/auth';

// Mock the auth store
jest.mock('@/lib/auth', () => ({
  useAuthStore: jest.fn(),
}));

// Mock the API
jest.mock('@/lib/api', () => ({
  api: {
    news: {
      getNews: jest.fn(),
      getNewsDetail: jest.fn(),
    },
  },
}));

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/news',
  useSearchParams: () => ({ get: jest.fn() }),
}));

import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';

const mockNews = [
  {
    id: '1',
    title: 'Reliance Industries Q3 Results Beat Estimates',
    summary: 'Revenue up 15% YoY, net profit at ₹18,500 crore',
    source: 'Economic Times',
    url: 'https://example.com/news/1',
    image_url: 'https://example.com/image1.jpg',
    sentiment: 'positive',
    sentiment_score: 0.8,
    published_at: '2024-01-15T10:00:00Z',
    symbols: ['RELIANCE'],
    categories: ['earnings', 'energy'],
  },
  {
    id: '2',
    title: 'TCS Announces Share Buyback Program',
    summary: 'Company to buyback shares worth ₹17,000 crore',
    source: 'Business Standard',
    url: 'https://example.com/news/2',
    image_url: null,
    sentiment: 'neutral',
    sentiment_score: 0.1,
    published_at: '2024-01-15T09:30:00Z',
    symbols: ['TCS'],
    categories: ['corporate_action'],
  },
];

describe('News Page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useAuthStore as jest.Mock).mockReturnValue({
      isAuthenticated: true,
      user: { id: '1', name: 'Test User', email: 'test@example.com' },
    });
    (api.news.getNews as jest.Mock).mockResolvedValue({ data: mockNews });
    (api.news.getNewsDetail as jest.Mock).mockResolvedValue({
      data: {
        ...mockNews[0],
        content: 'Full article content here...',
      },
    });
  });

  it('renders news title', async () => {
    render(<NewsPage />);
    await waitFor(() => {
      expect(screen.getByText(/market news/i)).toBeInTheDocument();
    });
  });

  it('displays breaking news section', async () => {
    render(<NewsPage />);
    await waitFor(() => {
      expect(screen.getByText(/breaking news/i)).toBeInTheDocument();
    });
  });

  it('displays news articles', async () => {
    render(<NewsPage />);
    await waitFor(() => {
      expect(screen.getByText(/reliance industries q3 results/i)).toBeInTheDocument();
      expect(screen.getByText(/tcs announces share buyback/i)).toBeInTheDocument();
    });
  });

  it('shows sentiment badges', async () => {
    render(<NewsPage />);
    await waitFor(() => {
      expect(screen.getByText(/positive/i)).toBeInTheDocument();
      expect(screen.getByText(/neutral/i)).toBeInTheDocument();
    });
  });

  it('shows sentiment with correct colors', async () => {
    render(<NewsPage />);
    await waitFor(() => {
      const positiveBadge = screen.getByText(/positive/i);
      const neutralBadge = screen.getByText(/neutral/i);
      expect(positiveBadge).toHaveClass('bg-green-100');
      expect(neutralBadge).toHaveClass('bg-gray-100');
    });
  });

  it('opens article detail modal', async () => {
    render(<NewsPage />);
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /read more/i }).closest('button')!);
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText(/reliance industries q3 results/i)).toBeInTheDocument();
      expect(screen.getByText(/full article content here/i)).toBeInTheDocument();
    });
  });

  it('filters news by sentiment', async () => {
    render(<NewsPage />);
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /positive/i }).closest('button')!);
    });

    await waitFor(() => {
      expect(screen.getByText(/reliance industries q3 results/i)).toBeInTheDocument();
      expect(screen.queryByText(/tcs announces share buyback/i)).not.toBeInTheDocument();
    });
  });

  it('filters news by symbol', async () => {
    render(<NewsPage />);
    await waitFor(() => {
      fireEvent.change(screen.getByPlaceholderText(/filter by symbol/i), { target: { value: 'REL' } });
    });

    await waitFor(() => {
      expect(screen.getByText(/reliance industries q3 results/i)).toBeInTheDocument();
      expect(screen.queryByText(/tcs announces share buyback/i)).not.toBeInTheDocument();
    });
  });

  it('shows source and publish time', async () => {
    render(<NewsPage />);
    await waitFor(() => {
      expect(screen.getByText(/economic times/i)).toBeInTheDocument();
      expect(screen.getByText(/business standard/i)).toBeInTheDocument();
    });
  });

  it('shows empty state when no news', async () => {
    (api.news.getNews as jest.Mock).mockResolvedValue({ data: [] });

    render(<NewsPage />);
    await waitFor(() => {
      expect(screen.getByText(/no news available/i)).toBeInTheDocument();
    });
  });

  it('handles error state', async () => {
    (api.news.getNews as jest.Mock).mockRejectedValue(new Error('Failed to fetch'));

    render(<NewsPage />);
    await waitFor(() => {
      expect(screen.getByText(/failed to load news/i)).toBeInTheDocument();
    });
  });
});