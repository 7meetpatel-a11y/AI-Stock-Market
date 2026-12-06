import { render, screen } from '@testing-library/react';
import { MainLayout, PageHeader, Section, CardGrid, StatCard } from '../MainLayout';

describe('MainLayout', () => {
  it('renders children', () => {
    render(
      <MainLayout>
        <div data-testid="content">Page Content</div>
      </MainLayout>
    );
    expect(screen.getByTestId('content')).toBeInTheDocument();
  });

  it('renders sidebar when not hidden', () => {
    render(
      <MainLayout>
        <div>Content</div>
      </MainLayout>
    );
    expect(screen.getByText(/stockai/i)).toBeInTheDocument();
  });

  it('hides sidebar when sidebarHidden is true', () => {
    render(
      <MainLayout sidebarHidden>
        <div>Content</div>
      </MainLayout>
    );
    expect(screen.queryByText(/stockai/i)).not.toBeInTheDocument();
  });

  it('applies correct padding', () => {
    const { container } = render(
      <MainLayout>
        <div>Content</div>
      </MainLayout>
    );
    const main = container.querySelector('main');
    expect(main).toHaveClass('p-6');
    expect(main).toHaveClass('lg:p-8');
  });
});

describe('PageHeader', () => {
  it('renders title and description', () => {
    render(<PageHeader title="Dashboard" description="Welcome to your dashboard" />);
    expect(screen.getByText(/dashboard/i)).toBeInTheDocument();
    expect(screen.getByText(/welcome to your dashboard/i)).toBeInTheDocument();
  });

  it('renders action when provided', () => {
    render(
      <PageHeader
        title="Dashboard"
        action={<button data-testid="action">Action</button>}
      />
    );
    expect(screen.getByTestId('action')).toBeInTheDocument();
  });

  it('renders breadcrumbs when provided', () => {
    render(
      <PageHeader
        title="Dashboard"
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Dashboard', href: '/dashboard' }]}
      />
    );
    expect(screen.getByText(/home/i)).toBeInTheDocument();
    expect(screen.getByText(/dashboard/i)).toBeInTheDocument();
  });
});

describe('Section', () => {
  it('renders section with title', () => {
    render(<Section title="My Section">Section content</Section>);
    expect(screen.getByText(/my section/i)).toBeInTheDocument();
    expect(screen.getByText(/section content/i)).toBeInTheDocument();
  });

  it('renders action when provided', () => {
    render(
      <Section title="Section" action={<button data-testid="action">View All</button>}>
        Content
      </Section>
    );
    expect(screen.getByTestId('action')).toBeInTheDocument();
  });
});

describe('CardGrid', () => {
  it('renders children in grid', () => {
    render(
      <CardGrid>
        <div data-testid="card-1">Card 1</div>
        <div data-testid="card-2">Card 2</div>
      </CardGrid>
    );
    expect(screen.getByTestId('card-1')).toBeInTheDocument();
    expect(screen.getByTestId('card-2')).toBeInTheDocument();
  });

  it('applies columns prop', () => {
    const { container } = render(
      <CardGrid columns={3}>
        <div>Card</div>
      </CardGrid>
    );
    const grid = container.querySelector('div');
    expect(grid).toHaveClass('grid-cols-3');
  });
});

describe('StatCard', () => {
  it('renders label, value and change', () => {
    render(
      <StatCard label="Total Value" value="₹1,00,000" change="+5.2%" changeType="positive" />
    );
    expect(screen.getByText(/total value/i)).toBeInTheDocument();
    expect(screen.getByText(/₹1,00,000/i)).toBeInTheDocument();
    expect(screen.getByText(/\+5.2%/i)).toBeInTheDocument();
  });

  it('applies positive change styling', () => {
    render(
      <StatCard label="Test" value="100" change="+5%" changeType="positive" />
    );
    const changeElement = screen.getByText(/\+5%/i);
    expect(changeElement).toHaveClass('text-green-600');
  });

  it('applies negative change styling', () => {
    render(
      <StatCard label="Test" value="100" change="-5%" changeType="negative" />
    );
    const changeElement = screen.getByText(/-5%/i);
    expect(changeElement).toHaveClass('text-red-600');
  });

  it('renders icon when provided', () => {
    render(
      <StatCard
        label="Test"
        value="100"
        icon={<span data-testid="icon">📈</span>}
      />
    );
    expect(screen.getByTestId('icon')).toBeInTheDocument();
  });
});