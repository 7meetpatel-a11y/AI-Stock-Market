import { render, screen, fireEvent } from '@testing-library/react';
import { Input } from '../Input';

describe('Input', () => {
  it('renders input with label', () => {
    render(<Input label="Email" placeholder="Enter email" />);
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/enter email/i)).toBeInTheDocument();
  });

  it('shows error message', () => {
    render(<Input label="Email" error="Invalid email" />);
    expect(screen.getByText(/invalid email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows helper text', () => {
    render(<Input label="Password" helperText="Must be 8+ characters" />);
    expect(screen.getByText(/must be 8\+ characters/i)).toBeInTheDocument();
  });

  it('handles value changes', () => {
    const handleChange = jest.fn();
    render(<Input label="Name" onChange={handleChange} />);
    fireEvent.change(screen.getByLabelText(/name/i), { target: { value: 'John' } });
    expect(handleChange).toHaveBeenCalled();
  });

  it('handles blur event', () => {
    const handleBlur = jest.fn();
    render(<Input label="Name" onBlur={handleBlur} />);
    fireEvent.blur(screen.getByLabelText(/name/i));
    expect(handleBlur).toHaveBeenCalled();
  });

  it('disables input when disabled prop is set', () => {
    render(<Input label="Name" disabled />);
    expect(screen.getByLabelText(/name/i)).toBeDisabled();
  });

  it('shows required indicator', () => {
    render(<Input label="Email" required />);
    expect(screen.getByText(/\*/)).toBeInTheDocument();
  });

  it('renders left and right elements', () => {
    render(
      <Input
        label="Amount"
        leftElement={<span data-testid="left">$</span>}
        rightElement={<span data-testid="right">USD</span>}
      />
    );
    expect(screen.getByTestId('left')).toBeInTheDocument();
    expect(screen.getByTestId('right')).toBeInTheDocument();
  });

  it('applies error styling when error prop is set', () => {
    render(<Input label="Email" error="Invalid" />);
    const input = screen.getByLabelText(/email/i);
    expect(input).toHaveClass('border-red-500');
  });
});