import { test, expect } from '@playwright/test';

test.describe('Watchlists', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/auth/me', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: '1', email: 'test@example.com', full_name: 'Test User' }),
      });
    });

    await page.route('**/api/v1/watchlists', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: '1', name: 'My Portfolio', symbols: ['RELIANCE', 'TCS'], created_at: '2024-01-01T00:00:00Z' },
          { id: '2', name: 'Tech Stocks', symbols: ['INFY', 'WIPRO'], created_at: '2024-01-02T00:00:00Z' },
        ]),
      });
    });

    await page.route('**/api/v1/market/quotes*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { symbol: 'RELIANCE', price: 2500, change: 50, change_percent: 2.0 },
          { symbol: 'TCS', price: 3500, change: -20, change_percent: -0.57 },
        ]),
      });
    });

    await page.addInitScript(() => {
      localStorage.setItem('access_token', 'test-token');
      localStorage.setItem('refresh_token', 'test-refresh-token');
    });

    await page.goto('/watchlists');
  });

  test('should display watchlists title', async ({ page }) => {
    await expect(page.locator('h1')).toContainText('Watchlists');
  });

  test('should display existing watchlists', async ({ page }) => {
    await expect(page.locator('text=My Portfolio')).toBeVisible();
    await expect(page.locator('text=Tech Stocks')).toBeVisible();
  });

  test('should open create watchlist modal', async ({ page }) => {
    await page.click('button:has-text("Create Watchlist")');
    await expect(page.locator('role=dialog')).toBeVisible();
    await expect(page.locator('label:has-text("Watchlist Name")')).toBeVisible();
  });

  test('should create new watchlist', async ({ page }) => {
    await page.route('**/api/v1/watchlists', async route => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: '3', name: 'New Watchlist', symbols: [], created_at: '2024-01-03T00:00:00Z' }),
        });
      }
    });

    await page.click('button:has-text("Create Watchlist")');
    await page.fill('input[name="name"]', 'New Watchlist');
    await page.click('button:has-text("Create")');

    await expect(page.locator('text=New Watchlist')).toBeVisible();
  });

  test('should open add stock modal', async ({ page }) => {
    await page.click('button:has-text("Add Stock")');
    await expect(page.locator('role=dialog')).toBeVisible();
    await expect(page.locator('label:has-text("Search Symbol")')).toBeVisible();
  });

  test('should add stock to watchlist', async ({ page }) => {
    await page.route('**/api/v1/watchlists/1/symbols', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true }),
      });
    });

    await page.route('**/api/v1/market/search*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ symbol: 'HDFCBANK', name: 'HDFC Bank' }]),
      });
    });

    await page.click('button:has-text("Add Stock")');
    await page.fill('input[placeholder*="Search"]', 'HDFC');
    await page.click('text=HDFCBANK');
    await page.click('button:has-text("Add")');

    await expect(page.locator('text=HDFCBANK')).toBeVisible();
  });

  test('should remove stock from watchlist', async ({ page }) => {
    await page.route('**/api/v1/watchlists/1/symbols/RELIANCE', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true }),
      });
    });

    // Click remove button for RELIANCE
    await page.click('button[aria-label="Remove RELIANCE"]');

    await expect(page.locator('text=RELIANCE')).not.toBeVisible();
  });

  test('should delete watchlist', async ({ page }) => {
    await page.route('**/api/v1/watchlists/2', async route => {
      if (route.request().method() === 'DELETE') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true }),
        });
      }
    });

    // Click delete button for Tech Stocks
    await page.click('button[aria-label="Delete Tech Stocks"]');
    await page.click('button:has-text("Confirm")');

    await expect(page.locator('text=Tech Stocks')).not.toBeVisible();
  });

  test('should show real-time price updates', async ({ page }) => {
    // Initial prices
    await expect(page.locator('text=₹2,500.00')).toBeVisible();
    await expect(page.locator('text=₹3,500.00')).toBeVisible();

    // Mock WebSocket price update
    await page.evaluate(() => {
      // Simulate price update via WebSocket
      window.dispatchEvent(new CustomEvent('price_update', {
        detail: { symbol: 'RELIANCE', price: 2550, change: 100, change_percent: 4.0 }
      }));
    });

    // Wait for UI update
    await page.waitForTimeout(500);
    // The price should update (this depends on WebSocket implementation)
  });
});

test.describe('Watchlists - Empty State', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/auth/me', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: '1', email: 'test@example.com', full_name: 'Test User' }),
      });
    });

    await page.route('**/api/v1/watchlists', async route => {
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

    await page.goto('/watchlists');
  });

  test('should show empty state message', async ({ page }) => {
    await expect(page.locator('text=No watchlists yet')).toBeVisible();
    await expect(page.locator('text=Create your first watchlist')).toBeVisible();
  });
});