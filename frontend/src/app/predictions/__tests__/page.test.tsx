import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import PredictionsPage from '../page';
import { useAuthStore } from '@/lib/auth';

// Mock the auth store
jest.mock('@/lib/auth', () => ({
  useAuthStore: jest.fn(),
}));

// Mock the API
jest.mock('@/lib/api', () => ({
  api: {
    predictions: {
      getPredictions: jest.fn(),
      getPredictionDetail: jest.fn(),
      getModelPerformance: jest.fn(),
    },
    market: {
      searchSymbols: jest.fn(),
    },
  },
}));

// Mock next/navigation
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/predictions',
  useSearchParams: () => ({ get: jest.fn() }),
}));

import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';

const mockPredictions = [
  {
    id: '1',
    symbol: 'RELIANCE',
    horizon: '1D',
    predicted_price: 2550,
    current_price: 2500,
    confidence: 0.75,
    direction: 'UP',
    predicted_change: 2.0,
    created_at: '2024-01-15T10:00:00Z',
    model_versions: { xgboost: '1.0', lightgbm: '1.0' },
  },
  {
    id: '2',
    symbol: 'TCS',
    horizon: '1W',
    predicted_price: 3450,
    current_price: 3500,
    confidence: 0.65,
    direction: 'DOWN',
    predicted_change: -1.43,
    created_at: '2024-01-15T10:00:00Z',
    model_versions: { xgboost: '1.0', lightgbm: '1.0' },
  },
];

const mockModelPerformance = [
  { model: 'XGBoost', accuracy: 0.72, precision: 0.70, recall: 0.74, f1: 0.72, brier_score: 0.18 },
  { model: 'LightGBM', accuracy: 0.69, precision: 0.68, recall: 0.71, f1: 0.69, brier_score: 0.20 },
];

describe('Predictions Page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useAuthStore as jest.Mock).mockReturnValue({
      isAuthenticated: true,
      user: { id: '1', name: 'Test User', email: 'test@example.com' },
    });
    (api.predictions.getPredictions as jest.Mock).mockResolvedValue({ data: mockPredictions });
    (api.predictions.getModelPerformance as jest.Mock).mockResolvedValue({ data: mockModelPerformance });
    (api.market.searchSymbols as jest.Mock).mockResolvedValue({ data: [{ symbol: 'RELIANCE', name: 'Reliance Industries' }] });
  });

  it('renders predictions title', async () => {
    render(<PredictionsPage />);
    await waitFor(() => {
      expect(screen.getByText(/ai predictions/i)).toBeInTheDocument();
    });
  });

  it('displays predictions by horizon tabs', async () => {
    render(<PredictionsPage />);
    await waitFor(() => {
      expect(screen.getByText(/1 day/i)).toBeInTheDocument();
      expect(screen.getByText(/1 week/i)).toBeInTheDocument();
      expect(screen.getByText(/1 month/i)).toBeInTheDocument();
    });
  });

  it('displays predictions in table', async () => {
    render(<PredictionsPage />);
    await waitFor(() => {
      expect(screen.getByText(/reliance/i)).toBeInTheDocument();
      expect(screen.getByText(/tcs/i)).toBeInTheDocument();
      expect(screen.getByText(/₹2,550.00/i)).toBeInTheDocument();
    });
  });

  it('shows confidence badges', async () => {
    render(<PredictionsPage />);
    await waitFor(() => {
      expect(screen.getByText(/75%/i)).toBeInTheDocument();
      expect(screen.getByText(/65%/i)).toBeInTheDocument();
    });
  });

  it('shows direction indicators', async () => {
    render(<PredictionsPage />);
    await waitFor(() => {
      expect(screen.getByText(/up/i)).toBeInTheDocument();
      expect(screen.getByText(/down/i)).toBeInTheDocument();
    });
  });

  it('opens prediction detail modal', async () => {
    (api.predictions.getPredictionDetail as jest.Mock).mockResolvedValue({
      data: {
        ...mockPredictions[0],
        features: { rsi: 65, macd: 0.5, bb_position: 0.7 },
        shap_values: { rsi: 0.1, macd: 0.05, bb_position: -0.02 },
      },
    });

    render(<PredictionsPage />);
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /view details/i }).closest('button')!);
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText(/prediction details/i)).toBeInTheDocument();
    });
  });

  it('displays model performance', async () => {
    render(<PredictionsPage />);
    await waitFor(() => {
      expect(screen.getByText(/model performance/i)).toBeInTheDocument();
      expect(screen.getByText(/xgboost/i)).toBeInTheDocument();
      expect(screen.getByText(/lightgbm/i)).toBeInTheDocument();
    });
  });

  it('filters predictions by symbol search', async () => {
    render(<PredictionsPage />);
    await waitFor(() => {
      fireEvent.change(screen.getByPlaceholderText(/search symbol/i), { target: { value: 'REL' } });
    });

    // Should filter to only RELIANCE
    await waitFor(() => {
      expect(screen.getByText(/reliance/i)).toBeInTheDocument();
      expect(screen.queryByText(/tcs/i)).not.toBeInTheDocument();
    });
  });

  it('shows empty state when no predictions', async () => {
    (api.predictions.getPredictions as jest.Mock).mockResolvedValue({ data: [] });

    render(<PredictionsPage />);
    await waitFor(() => {
      expect(screen.getByText(/no predictions available/i)).toBeInTheDocument();
    });
  });

  it('handles error state', async () => {
    (api.predictions.getPredictions as jest.Mock).mockRejectedValue(new Error('Failed to fetch'));

    render(<PredictionsPage />);
    await waitFor(() => {
      expect(screen.getByText(/failed to load predictions/i)).toBeInTheDocument();
    });
  });
});