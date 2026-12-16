import { test, expect, Page } from '@playwright/test';

interface ErrorMonitor {
  pageErrors: string[];
  serverErrors: { url: string; status: number }[];
}

function attachMonitors(page: Page): ErrorMonitor {
  const monitor: ErrorMonitor = { pageErrors: [], serverErrors: [] };
  page.on('pageerror', (err) => monitor.pageErrors.push(err.message));
  page.on('response', (res) => {
    if (res.status() >= 500) {
      monitor.serverErrors.push({ url: res.url(), status: res.status() });
    }
  });
  return monitor;
}

async function loginViaUI(page: Page, email: string, password: string) {
  await page.goto('/login', { waitUntil: 'networkidle' });
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15_000 });
}

test.describe.serial('ShopVerse Multi-Tenant SaaS + B2B + Billing E2E Suite', () => {
  const stamp = Date.now().toString().slice(-6);
  const newStoreSlug = `studio-${stamp}`;
  const newStoreName = `Studio SaaS ${stamp}`;
  const newOrgName = `Helios B2B ${stamp}`;

  test('1. Multi-Tenant Storefront Directory & Live Isolated Tenant Switching', async ({ page }) => {
    const monitor = attachMonitors(page);

    await page.goto('/saas', { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toContainText('Storefront Directory');
    await expect(page.getByText('ShopVerse Flagship')).toBeVisible();
    await expect(page.getByText('TechVault Studio')).toBeVisible();

    // Switch to isolated Tenant 2 (TechVault Studio)
    const vaultCard = page.locator('div', { hasText: '/s/techvault' }).filter({ has: page.getByRole('button', { name: /switch to storefront/i }) }).last();
    await vaultCard.getByRole('button', { name: /switch to storefront/i }).click();
    await page.waitForURL(/\/products/, { timeout: 10_000 });

    // TechVault storefront displays ONLY TechVault product (NOT MacBook Air!)
    await expect(page.getByText('TechVault Quantum Thunderbolt 5 Dock')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Apple MacBook Air')).toHaveCount(0);

    // Switch back to ShopVerse Flagship
    await page.goto('/saas', { waitUntil: 'networkidle' });
    const svCard = page.locator('div', { hasText: '/s/shopverse' }).filter({ has: page.getByRole('button', { name: /switch to storefront/i }) }).last();
    await svCard.getByRole('button', { name: /switch to storefront/i }).click();
    await page.waitForURL(/\/products/, { timeout: 10_000 });
    await expect(page.getByText('Apple MacBook Air')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('TechVault Quantum Thunderbolt 5 Dock')).toHaveCount(0);

    expect(monitor.pageErrors).toEqual([]);
    expect(monitor.serverErrors).toEqual([]);
  });

  test('2. Admin SaaS Billing Dashboard, Quota Meters & B2B Organization Workspace', async ({ page }) => {
    const monitor = attachMonitors(page);

    await loginViaUI(page, 'admin@gmail.com', 'adminpassword123');

    // Visit SaaS Billing & Plan Quotas dashboard
    await page.goto('/dashboard/billing', { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toContainText('SaaS Billing');
    await expect(page.getByText('ShopVerse Flagship')).toBeVisible();
    await expect(page.getByText('Growth Pro').first()).toBeVisible();
    await expect(page.getByText('PostgreSQL RLS Enforced')).toBeVisible();

    // Visit B2B Organizations dashboard
    await page.goto('/dashboard/organizations', { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toContainText('B2B Organization Workspaces');
    await expect(page.getByText('Acme Corp Egypt')).toBeVisible();

    // Create a new B2B organization via UI
    await page.getByRole('button', { name: /new b2b organization/i }).click();
    await page.locator('#orgName').fill(newOrgName);
    await page.locator('#orgBudget').fill('12000');
    await page.locator('#orgThreshold').fill('1500');
    await page.locator('#orgTax').fill(`EG-${stamp}`);
    await page.getByRole('button', { name: /create organization/i }).click();

    await expect(page.getByText(newOrgName)).toBeVisible({ timeout: 10_000 });

    // Inspect seeded Acme Corp B2B orders drawer
    await page.getByRole('button', { name: /inspect & manage approvals/i }).first().click();
    await expect(page.getByText(/Orders & Approvals/i)).toBeVisible({ timeout: 10_000 });

    expect(monitor.pageErrors).toEqual([]);
    expect(monitor.serverErrors).toEqual([]);
  });

  test('3. Merchant SaaS Onboarding: Launch Brand-New Isolated Store & Verify Billing Access', async ({ page }) => {
    const monitor = attachMonitors(page);

    // Register a fresh merchant user
    const email = `founder_${stamp}@saas-e2e.io`;
    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.locator('#name').fill(`Founder ${stamp}`);
    await page.locator('#email').fill(email);
    await page.locator('#password').fill('FounderPass123!');
    await page.locator('#rePassword').fill('FounderPass123!');
    await page.getByRole('button', { name: /sign up/i }).click();
    await page.waitForURL(/\/home/, { timeout: 15_000 });

    // Go to SaaS Hub and launch a new isolated store
    await page.goto('/saas', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /launch new store/i }).click();
    await page.locator('#storeName').fill(newStoreName);
    await page.locator('#storeSlug').fill(newStoreSlug);
    await page.locator('#storeTagline').fill('Provisioned by Playwright E2E');
    await page.getByRole('button', { name: /create isolated store/i }).click();

    // Redirects straight into the new tenant's Billing Dashboard as Store Owner!
    await page.waitForURL(/\/dashboard\/billing/, { timeout: 15_000 });
    await expect(page.getByText(newStoreName)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(newStoreSlug)).toBeVisible();

    // Verify responsive mobile layout (zero horizontal overflow)
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(300);
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(hasOverflow).toBe(false);

    expect(monitor.pageErrors).toEqual([]);
    expect(monitor.serverErrors).toEqual([]);
  });
});
