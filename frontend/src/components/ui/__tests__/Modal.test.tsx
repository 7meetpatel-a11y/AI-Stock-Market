import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Modal } from '../Modal';

describe('Modal', () => {
  it('renders modal when open', () => {
    render(<Modal isOpen onClose={() => {}}>Modal content</Modal>);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/modal content/i)).toBeInTheDocument();
  });

  it('does not render modal when closed', () => {
    render(<Modal isOpen={false} onClose={() => {}}>Modal content</Modal>);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes on close button click', () => {
    const handleClose = jest.fn();
    render(<Modal isOpen onClose={handleClose}>Modal content</Modal>);
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('closes on overlay click', () => {
    const handleClose = jest.fn();
    render(<Modal isOpen onClose={handleClose}>Modal content</Modal>);
    fireEvent.click(screen.getByTestId('modal-overlay'));
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('does not close on content click', () => {
    const handleClose = jest.fn();
    render(
      <Modal isOpen onClose={handleClose}>
        <div data-testid="modal-content">Modal content</div>
      </Modal>
    );
    fireEvent.click(screen.getByTestId('modal-content'));
    expect(handleClose).not.toHaveBeenCalled();
  });

  it('closes on Escape key', () => {
    const handleClose = jest.fn();
    render(<Modal isOpen onClose={handleClose}>Modal content</Modal>);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('renders title and description', () => {
    render(
      <Modal isOpen onClose={() => {}} title="Modal Title" description="Modal description">
        Content
      </Modal>
    );
    expect(screen.getByText(/modal title/i)).toBeInTheDocument();
    expect(screen.getByText(/modal description/i)).toBeInTheDocument();
  });

  it('applies size classes', () => {
    render(<Modal isOpen onClose={() => {}} size="lg">Large Modal</Modal>);
    const modal = screen.getByRole('dialog');
    expect(modal).toHaveClass('max-w-lg');
  });

  it('shows close button when showCloseButton is true', () => {
    render(<Modal isOpen onClose={() => {}} showCloseButton>Content</Modal>);
    expect(screen.getByRole('button', { name: /close/i })).toBeInTheDocument();
  });

  it('hides close button when showCloseButton is false', () => {
    render(<Modal isOpen onClose={() => {}} showCloseButton={false}>Content</Modal>);
    expect(screen.queryByRole('button', { name: /close/i })).not.toBeInTheDocument();
  });

  it('prevents body scroll when open', () => {
    render(<Modal isOpen onClose={() => {}}>Content</Modal>);
    expect(document.body).toHaveStyle({ overflow: 'hidden' });
  });

  it('restores body scroll when closed', () => {
    const { unmount } = render(<Modal isOpen onClose={() => {}}>Content</Modal>);
    unmount();
    expect(document.body).not.toHaveStyle({ overflow: 'hidden' });
  });
});