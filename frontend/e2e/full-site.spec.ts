import { test, expect, Page } from '@playwright/test';
import * as path from 'path';

import * as fs from 'fs';

const SCRATCH_DIR = path.resolve(__dirname, '..', 'test-results', 'screenshots');
fs.mkdirSync(SCRATCH_DIR, { recursive: true });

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

async function assertAllImagesLoaded(page: Page, label: string) {
  const broken = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('img'));
    return imgs
      .filter((img) => {
        const rect = img.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && (!img.complete || img.naturalWidth === 0);
      })
      .map((img) => img.getAttribute('src') || img.alt);
  });
  expect(broken, `[${label}] Broken image(s) detected`).toEqual([]);
}

async function loginViaUI(page: Page, email: string, password: string) {
  await page.goto('/login');
  await expect(page.locator('#email')).toBeVisible();
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15_000 });
}

test.describe.serial('ShopVerse Full-Stack E2E Suite', () => {
  const e2eStamp = Date.now().toString().slice(-6);
  const e2eEmail = `e2e_${e2eStamp}@test.com`;
  const e2eName = `E2EUser${e2eStamp}`;
  const e2ePass = 'TestPass123!';

  test('1. Guest Public Storefront, Light Editorial Theme, Broken Images & Route Guards', async ({ page }) => {
    const monitor = attachMonitors(page);

    // Root `/` redirects to `/home`
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/home/, { timeout: 10_000 });

    // Light Editorial canvas background rgb(246, 245, 241)
    const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bodyBg).toBe('rgb(246, 245, 241)');

    await expect(page.locator('h1')).toContainText('Curated Hardware');
    await assertAllImagesLoaded(page, 'Home');

    // Search on Home
    const homeSearch = page.getByPlaceholder('Search catalog...');
    await homeSearch.fill('MacBook');
    await page.waitForTimeout(600);
    await expect(page.locator('h3', { hasText: 'MacBook' }).first()).toBeVisible();
    await homeSearch.fill('');
    await page.waitForTimeout(500);

    // Products page: Sort & Broken Images
    await page.goto('/products', { waitUntil: 'networkidle' });
    await expect(page.locator('app-card h3').first()).toBeVisible();
    await assertAllImagesLoaded(page, 'Products');

    const sortBtn = page.locator('app-sort-dropdown select, app-sort-dropdown button').first();
    if (await sortBtn.count() > 0) {
      const tag = await sortBtn.evaluate((el) => el.tagName.toLowerCase());
      if (tag === 'select') {
        await sortBtn.selectOption('price');
        await page.waitForTimeout(500);
      }
    }

    // Open Product Details
    await page.locator('app-card h3').first().click();
    await expect(page).toHaveURL(/\/details\//, { timeout: 10_000 });
    await page.waitForTimeout(600);
    await assertAllImagesLoaded(page, 'Product Details');

    // Categories -> Category detail -> Subcategory filter chip
    await page.goto('/categories', { waitUntil: 'networkidle' });
    await assertAllImagesLoaded(page, 'Categories');
    await page.locator('a[href*="/categories/"]').first().click();
    await expect(page).toHaveURL(/\/categories\/.+/, { timeout: 10_000 });
    await page.waitForTimeout(600);
    const subChip = page.locator('button:has-text("All Sub-categories") + button').first();
    if (await subChip.count() > 0) {
      await subChip.click();
      await page.waitForTimeout(500);
    }

    // Brands -> Brand products
    await page.goto('/brands', { waitUntil: 'networkidle' });
    await assertAllImagesLoaded(page, 'Brands');
    await page.locator('a[href*="/brands/"]').first().click();
    await expect(page).toHaveURL(/\/brands\/.+/, { timeout: 10_000 });
    await page.waitForTimeout(600);

    // Protected routes redirect guest to /login
    const guestMonitor = attachMonitors(page, true);
    for (const route of ['/cart', '/wishlist', '/profile', '/orders', '/dashboard/home']) {
      await page.goto(route);
      await page.waitForURL(/\/login/, { timeout: 10_000 });
    }
    expect(guestMonitor.pageErrors).toEqual([]);
    expect(guestMonitor.serverErrors).toEqual([]);

    assertNoCriticalErrors(monitor, 'Guest Public Storefront');
  });

  test('2. Auth Flows: Register -> Immediate Navbar Session -> Logout -> Login -> Forgot Password', async ({ page }) => {
    const monitor = attachMonitors(page);

    // Register
    await page.goto('/register');
    await page.locator('#name').fill(e2eName);
    await page.locator('#email').fill(e2eEmail);
    await page.locator('#password').fill(e2ePass);
    await page.locator('#rePassword').fill(e2ePass);
    await page.getByRole('button', { name: /sign up/i }).click();
    await page.waitForURL(/\/home/, { timeout: 15_000 });

    // Navbar immediately shows username without reload
    await expect(page.locator('nav')).toContainText(e2eName);

    // Logout via user dropdown
    await page.locator('nav button', { hasText: e2eName }).click();
    await page.getByRole('button', { name: /sign out/i }).click();
    await page.waitForURL(/\/login/, { timeout: 10_000 });

    // Login back
    await loginViaUI(page, e2eEmail, e2ePass);
    await expect(page).toHaveURL(/\/home/);

    // Forgot Password dev fallback
    await page.goto('/forgot-password');
    await page.locator('#email').fill(e2eEmail);
    await page.getByRole('button', { name: /send reset link/i }).click();
    await expect(page.getByText(/check your email/i)).toBeVisible({ timeout: 10_000 });

    assertNoCriticalErrors(monitor, 'Auth Flows');
  });

  test('3. Customer Full Journey: Wishlist, Review, Cart, Coupon, Cash Checkout, Orders & Profile', async ({ page }) => {
    const monitor = attachMonitors(page);

    await loginViaUI(page, 'ahmed@gmail.com', 'userpassword123');
    await page.goto('/home', { waitUntil: 'networkidle' });

    // Toggle wishlist on first product
    const firstHeart = page.locator('button[title="Toggle Wishlist"]').first();
    await firstHeart.click();
    await page.waitForTimeout(500);
    await page.goto('/wishlist', { waitUntil: 'networkidle' });
    await expect(page.locator('h3').first()).toBeVisible();
    // Clean up wishlist item
    await page.locator('button[title="Remove from Wishlist"]').first().click();
    await page.waitForTimeout(400);

    // Product details -> submit review on an in-stock product (avoid seeded review conflict)
    await page.goto('/products', { waitUntil: 'networkidle' });
    await page.locator('app-card:has(button:has-text("Add to Cart"):not([disabled])) h3').first().click();
    await expect(page).toHaveURL(/\/details\//, { timeout: 10_000 });
    await page.waitForTimeout(500);

    const reviewInput = page.locator('textarea[formControlName="title"]');
    if (await reviewInput.count() > 0) {
      await reviewInput.fill(`E2E verified review ${e2eStamp}`);
      await page.getByRole('button', { name: /submit review|post review/i }).click();
      await page.waitForTimeout(600);
    }

    // Add to Cart
    await page.getByRole('button', { name: /add to cart/i }).first().click();
    await page.waitForTimeout(600);

    // Go to Cart -> increment qty -> apply DISCOUNT10 -> Cash Checkout
    await page.goto('/cart', { waitUntil: 'networkidle' });
    await expect(page.locator('h1', { hasText: /cart/i })).toBeVisible();
    const plusBtn = page.locator('button:has(i.pi-plus)').first();
    if (await plusBtn.count() > 0) {
      await plusBtn.click();
      await page.waitForTimeout(500);
    }

    const couponInput = page.getByPlaceholder(/coupon|promo/i).first();
    if (await couponInput.count() > 0) {
      await couponInput.fill('DISCOUNT10');
      await page.getByRole('button', { name: /apply/i }).first().click();
      await page.waitForTimeout(600);
    }

    await page.getByRole('button', { name: /checkout/i }).click();
    await page.locator('#city').fill('Cairo');
    await page.locator('#details').fill('12 Tahrir Square, Apt 4');
    await page.locator('#phone').fill('01012345678');
    await page.locator('label.payment-method-card', { hasText: 'Cash on Delivery' }).click();
    await page.locator('app-checkout-form button[type="submit"]').click();

    // Redirects to /orders and displays the new order immediately
    await page.waitForURL(/\/orders/, { timeout: 15_000 });
    await expect(page.getByText(/Order #|SV-\d{4}-/i).first()).toBeVisible({ timeout: 10_000 });

    // Profile: Orders tab & Address Add/Edit/Delete
    await page.goto('/profile', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /order history/i }).click();
    await expect(page.getByText(/Order ID|SV-\d{4}-/i).first()).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: /addresses/i }).click();
    await page.getByRole('button', { name: /add new address/i }).click();
    await page.locator('input[formControlName="alias"]').fill('E2E Office');
    await page.locator('input[formControlName="city"]').fill('Giza');
    await page.locator('textarea[formControlName="details"]').fill('55 Nile St');
    await page.locator('input[formControlName="phone"]').fill('01112345678');
    await page.getByRole('button', { name: /save address/i }).click();
    await expect(page.getByText('E2E Office')).toBeVisible({ timeout: 10_000 });

    page.once('dialog', (dialog) => dialog.accept());
    await page.locator('button[title="Delete"]').first().click();
    await page.waitForTimeout(500);

    // Standard user blocked from /dashboard
    await page.goto('/dashboard/home');
    await page.waitForURL((url) => !url.pathname.startsWith('/dashboard'), { timeout: 10_000 });

    assertNoCriticalErrors(monitor, 'Customer Full Journey');
  });

  test('4. Manager Role RBAC: Allowed Dashboard Modules & Blocked from /dashboard/users', async ({ page }) => {
    const monitor = attachMonitors(page);

    await loginViaUI(page, 'manager@gmail.com', 'managerpassword123');
    await expect(page).toHaveURL(/\/dashboard/);

    // Users link must NOT be visible in sidebar for manager
    await expect(page.locator('aside a[routerLink="/dashboard/users"]')).toHaveCount(0);

    // Allowed routes work cleanly
    for (const route of [
      '/dashboard/home',
      '/dashboard/products',
      '/dashboard/categories',
      '/dashboard/subcategories',
      '/dashboard/brands',
      '/dashboard/orders',
      '/dashboard/coupons',
    ]) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('main')).toBeVisible();
      await page.waitForTimeout(400);
    }

    // Direct navigation to /dashboard/users redirects back to /dashboard/home
    await page.goto('/dashboard/users');
    await page.waitForURL(/\/dashboard\/home/, { timeout: 10_000 });

    assertNoCriticalErrors(monitor, 'Manager RBAC');
  });

  test('5. Admin Dashboard Full CRUD & Cleanup', async ({ page }) => {
    const monitor = attachMonitors(page);

    await loginViaUI(page, 'admin@gmail.com', 'adminpassword123');
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText('Dashboard Overview')).toBeVisible();

    // Categories CRUD + Cleanup
    await page.goto('/dashboard/categories', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /add category/i }).click();
    await page.locator('input[formControlName="name"]').fill(`E2E Cat ${e2eStamp}`);
    await page.getByRole('button', { name: /create|save/i }).click();
    await expect(page.getByText(`E2E Cat ${e2eStamp}`)).toBeVisible({ timeout: 10_000 });
    const catDeleteBtn = page.locator('div', { hasText: `E2E Cat ${e2eStamp}` }).locator('button[title*="Delete"]').first();
    if (await catDeleteBtn.count() > 0) {
      await catDeleteBtn.click();
      const confirmDel = page.getByRole('button', { name: /^delete$/i });
      if (await confirmDel.count() > 0) await confirmDel.click();
      await page.waitForTimeout(400);
    }

    // Brands CRUD
    await page.goto('/dashboard/brands', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /add brand/i }).click();
    await page.locator('input[formControlName="name"]').fill(`E2E Brand ${e2eStamp}`);
    await page.getByRole('button', { name: /create|save/i }).click();
    await expect(page.getByText(`E2E Brand ${e2eStamp}`)).toBeVisible({ timeout: 10_000 });
    page.once('dialog', (d) => d.accept());
    await page.locator('tr', { hasText: `E2E Brand ${e2eStamp}` }).locator('button[title*="Delete"], button:has(i.pi-trash)').click();
    await page.waitForTimeout(400);

    // Coupons CRUD
    await page.goto('/dashboard/coupons', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /add coupon|create coupon/i }).click();
    await page.locator('input[formControlName="name"]').fill(`E2ECPN${e2eStamp}`);
    await page.locator('input[formControlName="expire"]').fill('2028-12-31');
    await page.locator('input[formControlName="discount"]').fill('15');
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByText(`E2ECPN${e2eStamp}`)).toBeVisible({ timeout: 10_000 });
    page.once('dialog', (d) => d.accept());
    await page.locator('tr', { hasText: `E2ECPN${e2eStamp}` }).locator('button:has(i.pi-trash)').click();
    await page.waitForTimeout(400);

    // Orders: Mark latest order as Paid & Delivered
    await page.goto('/dashboard/orders', { waitUntil: 'networkidle' });
    const payBtn = page.getByRole('button', { name: /mark paid/i }).first();
    if (await payBtn.count() > 0) {
      await payBtn.click();
      await page.waitForTimeout(500);
    }
    const deliverBtn = page.getByRole('button', { name: /^deliver$/i }).first();
    if (await deliverBtn.count() > 0) {
      await deliverBtn.click();
      await page.waitForTimeout(500);
    }

    // Users: Delete the E2E registered user from Suite 2
    await page.goto('/dashboard/users', { waitUntil: 'networkidle' });
    const e2eUserRow = page.locator('tr', { hasText: e2eEmail });
    if (await e2eUserRow.count() > 0) {
      page.once('dialog', (d) => d.accept());
      await e2eUserRow.locator('button[title="Delete User"], button.delete-btn').click();
      await page.waitForTimeout(500);
    }

    // Admin Reviews Moderation & Audit Logs
    await page.goto('/dashboard/reviews', { waitUntil: 'networkidle' });
    await expect(page.getByText('Reviews Moderation')).toBeVisible();
    await page.goto('/dashboard/audit-logs', { waitUntil: 'networkidle' });
    await expect(page.getByText('Admin Audit Logs')).toBeVisible();

    assertNoCriticalErrors(monitor, 'Admin Full CRUD');
  });

  test('6. Responsive Layout & Light Editorial Screenshots', async ({ page }) => {
    await loginViaUI(page, 'admin@gmail.com', 'adminpassword123');

    const viewports = [
      { name: 'Desktop', width: 1280, height: 800 },
      { name: 'Mobile', width: 375, height: 812 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of ['/home', '/products', '/categories', '/brands', '/cart', '/dashboard/home']) {
        await page.goto(route, { waitUntil: 'networkidle' });
        await page.waitForTimeout(500);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(overflow, `Horizontal overflow on ${route} at ${vp.name}`).toBe(false);

        if (vp.name === 'Desktop' && (route === '/home' || route === '/products' || route === '/dashboard/home')) {
          const fname = route.replace(/\//g, '_').replace(/^_/, '') + '.png';
          await page.screenshot({ path: path.join(SCRATCH_DIR, fname), fullPage: false });
        }
      }
    }
  });

  test('7. Mobile & Tablet Responsive Flows: Forgot Password, Cart + Checkout Modal, Orders & Profile Tabs', async ({ page }) => {
    const monitor = attachMonitors(page);

    const assertNoOverflow = async (label: string) => {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `Horizontal overflow at ${label}`).toBe(false);
    };

    const assertInViewport = async (locator: ReturnType<typeof page.locator>, label: string, vpW: number, vpH: number, scrollFirst = true) => {
      if (scrollFirst) {
        await locator.scrollIntoViewIfNeeded();
      }
      const box = await locator.boundingBox();
      expect(box, `${label} boundingBox should exist`).toBeTruthy();
      expect(box!.x, `${label} left >= 0`).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, `${label} right <= ${vpW}`).toBeLessThanOrEqual(vpW + 1);
      if (!scrollFirst) {
        expect(box!.y, `${label} top >= 0`).toBeGreaterThanOrEqual(0);
        expect(box!.y + box!.height, `${label} bottom <= ${vpH}`).toBeLessThanOrEqual(vpH + 1);
      }
    };

    // 1. Mobile (375x812): Forgot Password -> Verify Code
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/forgot-password', { waitUntil: 'networkidle' });
    await assertNoOverflow('/forgot-password mobile');
    await page.locator('#email').fill('ahmed@gmail.com');
    await page.getByRole('button', { name: /send reset link/i }).click();
    await expect(page.getByText('Check Your Email')).toBeVisible({ timeout: 10_000 });
    await assertNoOverflow('/forgot-password success mobile');
    const devCodeBox = page.getByText(/Development Reset Code:/i);
    await expect(devCodeBox).toBeVisible();
    await assertInViewport(devCodeBox, 'devResetCode', 375, 812);

    await page.getByRole('button', { name: /enter verification code/i }).click();
    await page.waitForURL(/\/verify-code/, { timeout: 10_000 });
    await assertNoOverflow('/verify-code mobile');

    // Tablet (768x1024) check on Forgot Password
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/forgot-password', { waitUntil: 'networkidle' });
    await assertNoOverflow('/forgot-password tablet');

    // 2. Customer login & add product to cart
    await page.setViewportSize({ width: 375, height: 812 });
    await loginViaUI(page, 'ahmed@gmail.com', 'userpassword123');
    await page.goto('/products', { waitUntil: 'networkidle' });
    await page.locator('app-card').getByRole('button', { name: /add to cart/i }).first().click();
    await page.waitForTimeout(800);

    // 3. Mobile Cart & Checkout Modal
    await page.goto('/cart', { waitUntil: 'networkidle' });
    await expect(page.getByText('Order Summary')).toBeVisible({ timeout: 10_000 });
    await assertNoOverflow('/cart mobile');
    await assertInViewport(page.locator('input[placeholder="Enter code"]'), 'coupon input', 375, 812);
    await assertInViewport(page.getByRole('button', { name: /^apply$/i }), 'apply coupon btn', 375, 812);
    await assertInViewport(page.getByRole('button', { name: /proceed to checkout/i }), 'checkout btn', 375, 812);

    await page.getByRole('button', { name: /proceed to checkout/i }).click();
    const modalCard = page.locator('app-checkout-form .modal-card');
    await expect(modalCard).toBeVisible({ timeout: 5_000 });
    await assertInViewport(modalCard, 'checkout modal card', 375, 812, false);
    await assertNoOverflow('/cart checkout modal mobile');

    await page.locator('app-checkout-form input[formControlName="city"]').fill('Alexandria');
    await page.locator('app-checkout-form textarea[formControlName="details"]').fill('10 Corniche Rd, Apt 5');
    await page.locator('app-checkout-form input[formControlName="phone"]').fill('01012345678');
    await page.locator('app-checkout-form label.payment-method-card', { hasText: /cash on delivery/i }).click();
    await page.locator('app-checkout-form button[type="submit"]').click();

    await page.waitForURL(/\/orders/, { timeout: 15_000 });
    await page.waitForLoadState('networkidle');
    await assertNoOverflow('/orders mobile');

    // 4. Mobile Profile: Favorites, Addresses (add address), Order History
    await page.goto('/profile', { waitUntil: 'networkidle' });
    await assertNoOverflow('/profile favorites mobile');

    await page.getByRole('button', { name: /addresses/i }).click();
    await assertNoOverflow('/profile addresses mobile');
    await page.getByRole('button', { name: /add new address/i }).click();
    await assertNoOverflow('/profile address form mobile');
    await page.locator('input[formControlName="alias"]').fill(`MobileHome${e2eStamp}`);
    await page.locator('input[formControlName="city"]').fill('Cairo');
    await page.locator('textarea[formControlName="details"]').fill('22 Zamalek St');
    await page.locator('input[formControlName="phone"]').fill('01098765432');
    await page.getByRole('button', { name: /save address/i }).click();
    await expect(page.getByText(`MobileHome${e2eStamp}`)).toBeVisible({ timeout: 10_000 });
    await assertNoOverflow('/profile address list mobile');

    await page.getByRole('button', { name: /order history/i }).click();
    await expect(page.getByText('Purchased Orders History')).toBeVisible({ timeout: 10_000 });
    await assertNoOverflow('/profile order history mobile');

    // Tablet (768x1024) check on Cart & Profile
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/profile', { waitUntil: 'networkidle' });
    await assertNoOverflow('/profile tablet');
    await page.goto('/cart', { waitUntil: 'networkidle' });
    await assertNoOverflow('/cart tablet');

    assertNoCriticalErrors(monitor, 'Mobile & Tablet Responsive Flows');
  });

  // =========================================================================
  // 8. NEW FEATURES: DARK MODE, ARABIC RTL, FACETED FILTERS, 404, STATIC PAGES,
  //    ACCOUNT SETTINGS, API KEYS & ORDER DETAIL RECEIPT
  // =========================================================================
  test('8. Storefront UX, Dark Mode, Arabic RTL, Account Settings, API Keys & Order Detail', async ({ page }) => {
    const monitor = attachMonitors(page);

    // 1. Dark Mode & Arabic RTL toggles
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/home', { waitUntil: 'networkidle' });

    const darkToggle = page.locator('button[title*="Dark Mode"], button[title*="Light Mode"]').first();
    await expect(darkToggle).toBeVisible();
    await darkToggle.click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    const langToggle = page.locator('button[title*="Switch Language"]').first();
    await expect(langToggle).toBeVisible();
    await langToggle.click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const rtlOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(rtlOverflow, 'No horizontal overflow in Arabic RTL mode').toBeLessThanOrEqual(2);

    // Toggle back to LTR + Light Mode so downstream assertions stay clean
    await langToggle.click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await darkToggle.click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);

    // 2. Faceted filters on /products with URL query sync
    await page.goto('/products', { waitUntil: 'networkidle' });
    await expect(page.locator('app-card').first()).toBeVisible({ timeout: 10_000 });
    await page.locator('input[placeholder="Max"]').fill('500');
    await page.getByRole('button', { name: /apply price/i }).click();
    await page.waitForURL(/maxPrice=500/, { timeout: 10_000 });
    await page.waitForLoadState('networkidle');

    // 3. 404 Not Found & Static Support Pages
    await page.goto('/this-page-does-not-exist-404', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /page not found/i })).toBeVisible({ timeout: 10_000 });

    for (const supportPath of ['/faq', '/shipping', '/returns', '/privacy']) {
      await page.goto(supportPath, { waitUntil: 'networkidle' });
      await expect(page.locator('h1').first()).toBeVisible({ timeout: 10_000 });
    }

    // 4. Logged-in Profile: Account Settings & API Keys tabs + Order Detail page
    await loginViaUI(page, 'ahmed@gmail.com', 'userpassword123');
    await page.goto('/profile', { waitUntil: 'networkidle' });

    await page.getByRole('button', { name: /account settings/i }).click();
    await expect(page.getByText(/profile information|change password/i).first()).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: /api keys/i }).click();
    await expect(page.getByText(/developer api keys/i).first()).toBeVisible({ timeout: 10_000 });
    await page.locator('input[placeholder="e.g. Mobile App Sync"]').fill(`E2E Key ${e2eStamp}`);
    await page.getByRole('button', { name: /generate key/i }).click();
    await expect(page.getByText(/copy your new api key now/i)).toBeVisible({ timeout: 10_000 });
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: /^revoke$/i }).first().click();
    await page.waitForTimeout(500);

    // Order Detail / Receipt view
    await page.goto('/orders', { waitUntil: 'networkidle' });
    const viewDetailsLink = page.getByRole('link', { name: /view details/i }).first();
    await expect(viewDetailsLink).toBeVisible({ timeout: 10_000 });
    await viewDetailsLink.click();
    await page.waitForURL(/\/orders\/[a-zA-Z0-9]+/, { timeout: 10_000 });
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('button', { name: /print/i })).toBeVisible({ timeout: 10_000 });

    assertNoCriticalErrors(monitor, 'New Features & Storefront UX');
  });
});
