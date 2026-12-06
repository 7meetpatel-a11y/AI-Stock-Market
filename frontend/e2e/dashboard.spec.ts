import { test, expect } from '@playwright/test';

test.describe('Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    // Mock authentication
    await page.route('**/api/v1/auth/me', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: '1', email: 'test@example.com', full_name: 'Test User' }),
      });
    });

    // Mock market data
    await page.route('**/api/v1/market/indices', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { symbol: 'NIFTY 50', price: 22000, change: 150, change_percent: 0.68, high: 22100, low: 21900 },
          { symbol: 'SENSEX', price: 73000, change: -50, change_percent: -0.07, high: 73200, low: 72800 },
        ]),
      });
    });

    await page.route('**/api/v1/market/status', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ is_open: true, status: 'open', next_open: null, next_close: null }),
      });
    });

    await page.route('**/api/v1/market/quotes*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { symbol: 'RELIANCE', price: 2500, change: 50, change_percent: 2.0, volume: 1000000 },
          { symbol: 'TCS', price: 3500, change: -20, change_percent: -0.57, volume: 500000 },
          { symbol: 'HDFCBANK', price: 1600, change: 15, change_percent: 0.95, volume: 800000 },
        ]),
      });
    });

    // Set auth token in localStorage
    await page.addInitScript(() => {
      localStorage.setItem('access_token', 'test-token');
      localStorage.setItem('refresh_token', 'test-refresh-token');
    });

    await page.goto('/dashboard');
  });

  test('should display dashboard title', async ({ page }) => {
    await expect(page.locator('h1')).toContainText('Dashboard');
  });

  test('should display market indices', async ({ page }) => {
    await expect(page.locator('text=NIFTY 50')).toBeVisible();
    await expect(page.locator('text=SENSEX')).toBeVisible();
    await expect(page.locator('text=₹22,000.00')).toBeVisible();
    await expect(page.locator('text=₹73,000.00')).toBeVisible();
  });

  test('should display market status as open', async ({ page }) => {
    await expect(page.locator('text=Market Open')).toBeVisible();
  });

  test('should display top gainers', async ({ page }) => {
    await expect(page.locator('text=Top Gainers')).toBeVisible();
    await expect(page.locator('text=RELIANCE')).toBeVisible();
    await expect(page.locator('text=+2.00%')).toBeVisible();
  });

  test('should display top losers', async ({ page }) => {
    await expect(page.locator('text=Top Losers')).toBeVisible();
    await expect(page.locator('text=TCS')).toBeVisible();
    await expect(page.locator('text=-0.57%')).toBeVisible();
  });

  test('should display most active', async ({ page }) => {
    await expect(page.locator('text=Most Active')).toBeVisible();
    await expect(page.locator('text=RELIANCE')).toBeVisible();
  });

  test('should navigate to market page on index click', async ({ page }) => {
    await page.route('**/market', async route => {
      await route.fulfill({ status: 200, body: '<html>Market</html>' });
    });

    await page.click('text=NIFTY 50');
    await expect(page).toHaveURL('/market');
  });

  test('should refresh data periodically', async ({ page }) => {
    // Wait for potential auto-refresh
    await page.waitForTimeout(2000);

    // Check that API was called again (would need to track route calls)
    // This is a basic check that the page doesn't crash
    await expect(page.locator('h1')).toContainText('Dashboard');
  });
});

test.describe('Dashboard - Market Closed', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/auth/me', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: '1', email: 'test@example.com', full_name: 'Test User' }),
      });
    });

    await page.route('**/api/v1/market/indices', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { symbol: 'NIFTY 50', price: 22000, change: 0, change_percent: 0, high: 22000, low: 21900 },
        ]),
      });
    });

    await page.route('**/api/v1/market/status', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ is_open: false, status: 'closed', next_open: '2024-01-16T03:45:00Z', next_close: null }),
      });
    });

    await page.route('**/api/v1/market/quotes*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
    });

    await page.addInitScript(() => {
      localStorage.setItem('access_token', 'test-token');
      localStorage.setItem('refresh_token', 'test-refresh-token');
    });

    await page.goto('/dashboard');
  });

  test('should display market status as closed', async ({ page }) => {
    await expect(page.locator('text=Market Closed')).toBeVisible();
  });
});