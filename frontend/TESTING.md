# Frontend Testing Guide

## Overview

This document describes the testing strategy and setup for the StockAI frontend application.

## Test Types

### 1. Unit Tests (Jest + React Testing Library)

Located in `__tests__` directories alongside the source files.

- **Lib tests**: `src/lib/__tests__/` - Tests for utility functions, API client, Zustand stores
- **Component tests**: `src/components/**/__tests__/` - Tests for UI components
- **Page tests**: `src/app/**/__tests__/` - Tests for page components

### 2. End-to-End Tests (Playwright)

Located in `e2e/` directory at the root of the frontend project.

## Running Tests

### Unit Tests

```bash
# Run all unit tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage report
npm run test:coverage
```

### End-to-End Tests

```bash
# Install Playwright browsers (first time only)
npx playwright install

# Run all E2E tests
npm run test:e2e

# Run E2E tests with UI
npm run test:e2e:ui

# Run E2E tests in headed mode
npm run test:e2e:headed
```

## Test Structure

### Unit Test Example

```typescript
// src/lib/__tests__/utils.test.ts
import { formatPrice, formatPercentage } from '../utils';

describe('Utility Functions', () => {
  describe('formatPrice', () => {
    it('formats price with Indian Rupee symbol', () => {
      expect(formatPrice(100)).toBe('₹100.00');
      expect(formatPrice(1234.56)).toBe('₹1,234.56');
    });
  });
});
```

### Component Test Example

```typescript
// src/components/ui/__tests__/Button.test.tsx
import { render, screen, fireEvent } from '@testing-library/react';
import { Button } from '../Button';

describe('Button', () => {
  it('renders button with children', () => {
    render(<Button>Click me</Button>);
    expect(screen.getByRole('button', { name: /click me/i })).toBeInTheDocument();
  });

  it('calls onClick handler', () => {
    const handleClick = jest.fn();
    render(<Button onClick={handleClick}>Click me</Button>);
    fireEvent.click(screen.getByRole('button'));
    expect(handleClick).toHaveBeenCalledTimes(1);
  });
});
```

### Page Test Example

```typescript
// src/app/dashboard/__tests__/page.test.tsx
import { render, screen, waitFor } from '@testing-library/react';
import DashboardPage from '../page';

describe('Dashboard Page', () => {
  it('displays market indices', async () => {
    render(<DashboardPage />);
    await waitFor(() => {
      expect(screen.getByText(/nifty 50/i)).toBeInTheDocument();
    });
  });
});
```

### E2E Test Example

```typescript
// e2e/dashboard.spec.ts
import { test, expect } from '@playwright/test';

test.describe('Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/dashboard');
  });

  test('should display market indices', async ({ page }) => {
    await expect(page.locator('text=NIFTY 50')).toBeVisible();
  });
});
```

## Mocking Strategy

### API Mocking

API calls are mocked using `jest.mock` at the top of test files:

```typescript
jest.mock('@/lib/api', () => ({
  api: {
    market: {
      getIndices: jest.fn(),
      getQuotes: jest.fn(),
    },
  },
}));
```

### Store Mocking

Zustand stores are mocked to provide controlled state:

```typescript
jest.mock('@/lib/auth', () => ({
  useAuthStore: jest.fn(() => ({
    isAuthenticated: true,
    user: { id: '1', name: 'Test User' },
  })),
}));
```

### Next.js Navigation Mocking

```typescript
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => '/dashboard',
}));
```

## Coverage Requirements

- **Statements**: 80%
- **Branches**: 70%
- **Functions**: 80%
- **Lines**: 80%

Run `npm run test:coverage` to generate coverage reports.

## CI/CD Integration

Tests are run in GitHub Actions workflow:

1. **Unit tests** run on every push/PR
2. **E2E tests** run on PRs to main/develop
3. **Coverage reports** uploaded to Codecov

## Best Practices

1. **Test behavior, not implementation** - Focus on what the user sees and does
2. **Use descriptive test names** - `should display error when email is invalid`
3. **Keep tests independent** - Each test should run in isolation
4. **Use `waitFor` for async operations** - Handle loading states properly
5. **Mock at the module boundary** - Mock API calls, not internal functions
6. **Test error states** - Verify error handling works correctly
7. **Test accessibility** - Use `getByRole`, `getByLabelText` queries

## Debugging Tests

### Unit Tests

```bash
# Run specific test file
npm test -- src/lib/__tests__/utils.test.ts

# Run tests matching pattern
npm test -- --testNamePattern="formatPrice"

# Debug with VS Code
# Add "jest" debug configuration to launch.json
```

### E2E Tests

```bash
# Run specific test file
npx playwright test e2e/dashboard.spec.ts

# Run in headed mode to see browser
npx playwright test --headed

# Debug with Playwright UI
npx playwright test --ui

# Generate trace for failed tests
npx playwright test --trace on
```

## Test Data Management

### Fixtures

Create test fixtures in `__fixtures__` directories:

```
src/lib/__fixtures__/
  mockUser.ts
  mockPredictions.ts
  mockSignals.ts
```

### Factory Functions

Use factory functions for generating test data:

```typescript
// src/lib/__fixtures__/mockPredictions.ts
export const createMockPrediction = (overrides = {}) => ({
  id: '1',
  symbol: 'RELIANCE',
  horizon: '1D',
  predicted_price: 2550,
  current_price: 2500,
  confidence: 0.75,
  direction: 'UP',
  ...overrides,
});
```

## Continuous Improvement

1. **Add tests for new features** - Every new component/page should have tests
2. **Update tests when refactoring** - Keep tests in sync with code changes
3. **Monitor flaky tests** - Fix or remove unreliable tests
4. **Review coverage reports** - Identify untested critical paths
5. **Share testing patterns** - Document common testing patterns for the team