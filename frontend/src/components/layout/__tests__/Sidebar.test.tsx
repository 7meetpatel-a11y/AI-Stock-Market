import { render, screen, fireEvent } from '@testing-library/react';
import { Sidebar } from '../Sidebar';
import { usePathname } from 'next/navigation';

// Mock next/navigation
jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
  useRouter: () => ({ push: jest.fn() }),
}));

const mockUsePathname = usePathname as jest.Mock;

describe('Sidebar', () => {
  const mockNavigation = [
    { name: 'Dashboard', href: '/dashboard', icon: 'Home' },
    { name: 'Market', href: '/market', icon: 'TrendingUp' },
    { name: 'Watchlists', href: '/watchlists', icon: 'Star' },
  ];

  beforeEach(() => {
    mockUsePathname.mockReturnValue('/dashboard');
    jest.clearAllMocks();
  });

  it('renders navigation items', () => {
    render(<Sidebar navigation={mockNavigation} />);
    expect(screen.getByText(/dashboard/i)).toBeInTheDocument();
    expect(screen.getByText(/market/i)).toBeInTheDocument();
    expect(screen.getByText(/watchlists/i)).toBeInTheDocument();
  });

  it('highlights active item', () => {
    render(<Sidebar navigation={mockNavigation} />);
    const dashboardLink = screen.getByText(/dashboard/i).closest('a');
    expect(dashboardLink).toHaveClass('bg-primary-50');
    expect(dashboardLink).toHaveClass('text-primary-700');
  });

  it('calls onNavigate when item clicked', () => {
    const onNavigate = jest.fn();
    render(<Sidebar navigation={mockNavigation} onNavigate={onNavigate} />);
    fireEvent.click(screen.getByText(/market/i));
    expect(onNavigate).toHaveBeenCalledWith('/market');
  });

  it('shows collapsed state', () => {
    render(<Sidebar navigation={mockNavigation} collapsed />);
    expect(screen.queryByText(/dashboard/i)).not.toBeInTheDocument();
    // Icons should still be visible
  });

  it('renders user section when user provided', () => {
    render(
      <Sidebar
        navigation={mockNavigation}
        user={{ name: 'John Doe', email: 'john@example.com', avatar: null }}
      />
    );
    expect(screen.getByText(/john doe/i)).toBeInTheDocument();
    expect(screen.getByText(/john@example.com/i)).toBeInTheDocument();
  });

  it('renders logo', () => {
    render(<Sidebar navigation={mockNavigation} />);
    expect(screen.getByText(/stockai/i)).toBeInTheDocument();
  });

  it('toggles collapse on button click', () => {
    render(<Sidebar navigation={mockNavigation} />);
    const toggleButton = screen.getByRole('button', { name: /toggle sidebar/i });
    fireEvent.click(toggleButton);
    // Should toggle collapsed state
  });
});