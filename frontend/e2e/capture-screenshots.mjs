import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';

const OUT_DIR = path.resolve('..', 'docs', 'screenshots');
fs.mkdirSync(OUT_DIR, { recursive: true });

const BASE_URL = 'http://localhost:4200';

async function snap(page, filename, route, waitMs = 1000) {
  await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(waitMs);
  await page.screenshot({ path: path.join(OUT_DIR, filename), fullPage: false });
  console.log(`Captured ${filename} (${route})`);
}

async function login(page, email, password) {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'load' });
  await page.waitForTimeout(500);
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15000 });
  await page.waitForTimeout(1000);
}

(async () => {
  const browser = await chromium.launch();

  // 1. Guest Storefront
  const guestCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const guestPage = await guestCtx.newPage();

  await snap(guestPage, '01-home.png', '/home', 1500);
  await snap(guestPage, '02-products.png', '/products', 1200);

  // Open first product details
  await guestPage.locator('app-card h3').first().click();
  await guestPage.waitForURL(/\/details\//, { timeout: 10000 });
  await guestPage.waitForTimeout(1200);
  await guestPage.screenshot({ path: path.join(OUT_DIR, '03-product-details.png') });
  console.log('Captured 03-product-details.png');

  await snap(guestPage, '04-categories.png', '/categories', 1200);
  const firstCat = guestPage.locator('a[href*="/categories/"]').first();
  if (await firstCat.count() > 0) {
    await firstCat.click();
    await guestPage.waitForURL(/\/categories\/.+/, { timeout: 10000 });
    await guestPage.waitForTimeout(1200);
    await guestPage.screenshot({ path: path.join(OUT_DIR, '05-category-detail.png') });
    console.log('Captured 05-category-detail.png');
  }

  await snap(guestPage, '06-brands.png', '/brands', 1200);
  const firstBrand = guestPage.locator('a[href*="/brands/"]').first();
  if (await firstBrand.count() > 0) {
    await firstBrand.click();
    await guestPage.waitForURL(/\/brands\/.+/, { timeout: 10000 });
    await guestPage.waitForTimeout(1200);
    await guestPage.screenshot({ path: path.join(OUT_DIR, '07-brand-products.png') });
    console.log('Captured 07-brand-products.png');
  }

  await snap(guestPage, '08-login.png', '/login', 800);
  await snap(guestPage, '09-register.png', '/register', 800);
  await snap(guestPage, '10-forgot-password.png', '/forgot-password', 800);
  await guestCtx.close();

  // 2. Standard User
  const userCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const userPage = await userCtx.newPage();
  await login(userPage, 'ahmed@gmail.com', 'userpassword123');

  // Ensure Cart has at least one item for a rich screenshot
  await userPage.goto(`${BASE_URL}/cart`, { waitUntil: 'networkidle' });
  await userPage.waitForTimeout(800);
  if (await userPage.getByText(/cart is empty/i).count() > 0) {
    await userPage.goto(`${BASE_URL}/products`, { waitUntil: 'networkidle' });
    await userPage.locator('app-card').getByRole('button', { name: /add to cart/i }).first().click();
    await userPage.waitForTimeout(800);
  }
  await snap(userPage, '11-cart.png', '/cart', 1000);

  // Ensure Wishlist has at least one item for a rich screenshot
  await userPage.goto(`${BASE_URL}/wishlist`, { waitUntil: 'networkidle' });
  await userPage.waitForTimeout(800);
  if (await userPage.getByText(/wishlist is empty/i).count() > 0) {
    await userPage.goto(`${BASE_URL}/home`, { waitUntil: 'networkidle' });
    await userPage.locator('button[title="Toggle Wishlist"]').first().click();
    await userPage.waitForTimeout(800);
  }
  await snap(userPage, '12-wishlist.png', '/wishlist', 1000);
  await snap(userPage, '13-profile.png', '/profile', 1000);
  await snap(userPage, '14-orders.png', '/orders', 1000);
  await userCtx.close();

  // 3. Admin Dashboard
  const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const adminPage = await adminCtx.newPage();
  await login(adminPage, 'admin@gmail.com', 'adminpassword123');
  await snap(adminPage, '15-admin-overview.png', '/dashboard/home', 1200);
  await snap(adminPage, '16-admin-products.png', '/dashboard/products', 1200);
  await snap(adminPage, '17-admin-categories.png', '/dashboard/categories', 1200);
  await snap(adminPage, '18-admin-subcategories.png', '/dashboard/subcategories', 1200);
  await snap(adminPage, '19-admin-brands.png', '/dashboard/brands', 1200);
  await snap(adminPage, '20-admin-orders.png', '/dashboard/orders', 1200);
  await snap(adminPage, '21-admin-users.png', '/dashboard/users', 1200);
  await snap(adminPage, '22-admin-coupons.png', '/dashboard/coupons', 1200);

  // 4. Mobile Responsive
  await adminPage.setViewportSize({ width: 375, height: 812 });
  await snap(adminPage, '23-mobile-home.png', '/home', 1200);
  await snap(adminPage, '24-mobile-admin.png', '/dashboard/home', 1200);
  await adminCtx.close();

  await browser.close();
  console.log('All screenshots captured!');
})();
