import { render, screen, fireEvent } from '@testing-library/react';
import { Header } from '../Header';
import { useAuthStore } from '@/lib/auth';

// Mock the auth store
jest.mock('@/lib/auth', () => ({
  useAuthStore: jest.fn(),
}));

describe('Header', () => {
  const mockUser = { id: '1', name: 'John Doe', email: 'john@example.com', avatar: null };
  const mockAuthStore = {
    user: mockUser,
    isAuthenticated: true,
    logout: jest.fn(),
  };

  beforeEach(() => {
    (useAuthStore as jest.Mock).mockReturnValue(mockAuthStore);
    jest.clearAllMocks();
  });

  it('renders logo', () => {
    render(<Header />);
    expect(screen.getByText(/stockai/i)).toBeInTheDocument();
  });

  it('renders user menu when authenticated', () => {
    render(<Header />);
    expect(screen.getByText(/john doe/i)).toBeInTheDocument();
  });

  it('shows login button when not authenticated', () => {
    (useAuthStore as jest.Mock).mockReturnValue({
      user: null,
      isAuthenticated: false,
      logout: jest.fn(),
    });
    render(<Header />);
    expect(screen.getByRole('button', { name: /login/i })).toBeInTheDocument();
  });

  it('toggles user menu on avatar click', () => {
    render(<Header />);
    fireEvent.click(screen.getByRole('button', { name: /user menu/i }));
    expect(screen.getByText(/profile/i)).toBeInTheDocument();
    expect(screen.getByText(/settings/i)).toBeInTheDocument();
    expect(screen.getByText(/logout/i)).toBeInTheDocument();
  });

  it('calls logout on logout click', () => {
    render(<Header />);
    fireEvent.click(screen.getByRole('button', { name: /user menu/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /logout/i }));
    expect(mockAuthStore.logout).toHaveBeenCalledTimes(1);
  });

  it('toggles theme on theme button click', () => {
    render(<Header />);
    const themeButton = screen.getByRole('button', { name: /toggle theme/i });
    fireEvent.click(themeButton);
    // Theme toggle should be called
  });

  it('shows notification badge when unread count > 0', () => {
    render(<Header unreadNotifications={3} />);
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('hides notification badge when unread count is 0', () => {
    render(<Header unreadNotifications={0} />);
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('opens notification panel on bell click', () => {
    render(<Header unreadNotifications={1} />);
    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));
    expect(screen.getByText(/notifications/i)).toBeInTheDocument();
  });
});