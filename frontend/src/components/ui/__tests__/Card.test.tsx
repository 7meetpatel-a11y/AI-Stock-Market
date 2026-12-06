import { render, screen } from '@testing-library/react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '../Card';

describe('Card', () => {
  it('renders card with children', () => {
    render(<Card>Card content</Card>);
    expect(screen.getByText(/card content/i)).toBeInTheDocument();
  });

  it('applies variant classes', () => {
    render(<Card variant="outlined">Outlined</Card>);
    const card = screen.getByText(/outlined/i).closest('div');
    expect(card).toHaveClass('border');
  });

  it('applies elevated variant', () => {
    render(<Card variant="elevated">Elevated</Card>);
    const card = screen.getByText(/elevated/i).closest('div');
    expect(card).toHaveClass('shadow-lg');
  });

  it('applies interactive variant', () => {
    render(<Card variant="interactive" onClick={() => {}}>Interactive</Card>);
    const card = screen.getByText(/interactive/i).closest('div');
    expect(card).toHaveClass('cursor-pointer');
    expect(card).toHaveClass('hover:shadow-xl');
  });

  it('applies padding classes', () => {
    render(<Card padding="none">No padding</Card>);
    const card = screen.getByText(/no padding/i).closest('div');
    expect(card).toHaveClass('p-0');
  });

  it('renders CardHeader with title and description', () => {
    render(
      <Card>
        <CardHeader>
          <CardTitle>Title</CardTitle>
          <CardDescription>Description</CardDescription>
        </CardHeader>
      </Card>
    );
    expect(screen.getByText(/title/i)).toBeInTheDocument();
    expect(screen.getByText(/description/i)).toBeInTheDocument();
  });

  it('renders CardContent', () => {
    render(
      <Card>
        <CardContent>Content here</CardContent>
      </Card>
    );
    expect(screen.getByText(/content here/i)).toBeInTheDocument();
  });

  it('renders CardFooter', () => {
    render(
      <Card>
        <CardFooter>Footer content</CardFooter>
      </Card>
    );
    expect(screen.getByText(/footer content/i)).toBeInTheDocument();
  });

  it('forwards ref to root element', () => {
    const ref = jest.fn();
    render(<Card ref={ref}>Ref test</Card>);
    expect(ref).toHaveBeenCalled();
  });
});