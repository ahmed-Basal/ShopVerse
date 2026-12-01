import { test, expect, Page } from '@playwright/test';

interface ErrorMonitor {
  pageErrors: string[];
  serverErrors: { url: string; status: number }[];
  authErrors: { url: string; status: number }[];
  notFoundApiErrors: { url: string; status: number }[];
}

function attachMonitors(page: Page, allowAuthErrors = false): ErrorMonitor {
  const monitor: ErrorMonitor = {
    pageErrors: [],
    serverErrors: [],
    authErrors: [],
    notFoundApiErrors: [],
  };

  page.on('pageerror', (err) => {
    monitor.pageErrors.push(err.message);
  });

  page.on('response', (res) => {
    const status = res.status();
    const url = res.url();
    if (status >= 500) {
      monitor.serverErrors.push({ url, status });
    }
    if (!allowAuthErrors && (status === 401 || status === 403) && url.includes('localhost:8000')) {
      monitor.authErrors.push({ url, status });
    }
    if (status === 404 && url.includes('localhost:8000/api/')) {
      monitor.notFoundApiErrors.push({ url, status });
    }
  });

  return monitor;
}

function assertNoCriticalErrors(monitor: ErrorMonitor, contextLabel: string) {
  expect(monitor.pageErrors, `[${contextLabel}] Unhandled pageerror(s)`).toEqual([]);
  expect(monitor.serverErrors, `[${contextLabel}] 5xx server error(s)`).toEqual([]);
  expect(monitor.authErrors, `[${contextLabel}] Unexpected 401/403 API error(s)`).toEqual([]);
  expect(monitor.notFoundApiErrors, `[${contextLabel}] 404 API error(s)`).toEqual([]);
}

async function loginViaUI(page: Page, email: string, password: string) {
  await page.goto('/login');
  await expect(page.locator('#email')).toBeVisible();
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15_000 });
}

test.describe('1. Guest Public Pages & Route Guards', () => {
  test('Public storefront pages load without 5xx, 404 API errors, or page errors', async ({ page }) => {
    const monitor = attachMonitors(page);

    const publicRoutes = [
      '/home',
      '/products',
      '/categories',
      '/brands',
      '/login',
      '/register',
      '/forgot-password',
    ];

    for (const route of publicRoutes) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toBeVisible();
      await page.waitForTimeout(800);
      const bodyText = await page.locator('body').innerText();
      expect(bodyText.trim().length, `Route ${route} rendered empty body`).toBeGreaterThan(20);
    }

    assertNoCriticalErrors(monitor, 'Guest Public Routes');
  });

  test('Product details, category detail, and brand products pages load from listings', async ({ page }) => {
    const monitor = attachMonitors(page);

    // Navigate to products and open first product details
    await page.goto('/products', { waitUntil: 'load' });
    await page.waitForTimeout(1000);
    const firstProductHeading = page.locator('app-card h3').first();
    await expect(firstProductHeading).toBeVisible();
    await firstProductHeading.click();
    await expect(page).toHaveURL(/\/details\//, { timeout: 10_000 });
    await page.waitForTimeout(800);

    // Categories -> Category detail
    await page.goto('/categories', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);
    const firstCategoryLink = page.locator('a[href*="/categories/"]').first();
    if (await firstCategoryLink.count() > 0) {
      await firstCategoryLink.click();
      await expect(page).toHaveURL(/\/categories\/.+/, { timeout: 10_000 });
      await page.waitForTimeout(800);
    }

    // Brands -> Brand products
    await page.goto('/brands', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);
    const firstBrandLink = page.locator('a[href*="/brands/"]').first();
    if (await firstBrandLink.count() > 0) {
      await firstBrandLink.click();
      await expect(page).toHaveURL(/\/brands\/.+/, { timeout: 10_000 });
      await page.waitForTimeout(800);
    }

    assertNoCriticalErrors(monitor, 'Guest Detail Pages');
  });

  test('Protected routes redirect guest to /login', async ({ page }) => {
    const monitor = attachMonitors(page, true);

    const protectedRoutes = ['/cart', '/wishlist', '/profile', '/orders', '/dashboard/home'];
    for (const route of protectedRoutes) {
      await page.goto(route);
      await page.waitForURL(/\/login/, { timeout: 10_000 });
    }

    expect(monitor.pageErrors).toEqual([]);
    expect(monitor.serverErrors).toEqual([]);
  });
});

test.describe('2. Standard User E2E Flow', () => {
  test('User logs in, browses products, uses cart, wishlist, profile, orders, and is blocked from /dashboard', async ({ page }) => {
    const monitor = attachMonitors(page);

    await loginViaUI(page, 'ahmed@gmail.com', 'userpassword123');

    // Home & Products
    await page.goto('/home', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);
    await page.goto('/products', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);

    // Cart, Wishlist, Profile, Orders
    for (const route of ['/cart', '/wishlist', '/profile', '/orders']) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toBeVisible();
      await page.waitForTimeout(800);
    }

    // User must NOT access /dashboard
    await page.goto('/dashboard/home');
    await page.waitForURL((url) => !url.pathname.startsWith('/dashboard'), { timeout: 10_000 });

    assertNoCriticalErrors(monitor, 'Standard User Flow');
  });
});

test.describe('3. Admin Dashboard Full E2E Audit', () => {
  test('Admin logs in and visits every dashboard management page with zero errors', async ({ page }) => {
    const monitor = attachMonitors(page);

    await loginViaUI(page, 'admin@gmail.com', 'adminpassword123');

    const adminRoutes = [
      '/dashboard/home',
      '/dashboard/products',
      '/dashboard/categories',
      '/dashboard/subcategories',
      '/dashboard/brands',
      '/dashboard/orders',
      '/dashboard/users',
      '/dashboard/coupons',
    ];

    for (const route of adminRoutes) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toBeVisible();
      await page.waitForTimeout(800);
      const bodyText = await page.locator('body').innerText();
      expect(bodyText.trim().length, `Admin route ${route} rendered empty body`).toBeGreaterThan(20);
    }

    assertNoCriticalErrors(monitor, 'Admin Dashboard Routes');
  });
});

test.describe('4. Responsive Layout Checks', () => {
  const viewports = [
    { name: 'Desktop', width: 1280, height: 800 },
    { name: 'Mobile', width: 375, height: 812 },
  ];

  for (const vp of viewports) {
    test(`No horizontal overflow on ${vp.name} (${vp.width}x${vp.height})`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await loginViaUI(page, 'admin@gmail.com', 'adminpassword123');

      for (const route of ['/home', '/products', '/categories', '/brands', '/cart', '/dashboard/home']) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(800);
        const overflow = await page.evaluate(() => {
          return document.documentElement.scrollWidth > window.innerWidth;
        });
        expect(overflow, `Horizontal overflow detected on ${route} at ${vp.name}`).toBe(false);
      }
    });
  }
});
