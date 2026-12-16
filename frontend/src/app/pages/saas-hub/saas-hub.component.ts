import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TenantService } from '../../core/service/tenant.service';
import { AuthService } from '../../core/service/auth.service';
import { NotifecationsService } from '../../core/service/notifecations.service';

@Component({
  selector: 'app-saas-hub',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="max-w-7xl mx-auto px-4 pt-24 pb-16 space-y-12">
      <!-- Hero Header -->
      <section class="bg-surface border border-line rounded-3xl p-8 md:p-10 shadow-sm">
        <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div class="max-w-2xl space-y-3">
            <span class="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-brand-muted text-brand">
              <i class="pi pi-building"></i>
              Multi-Tenant Commerce SaaS + B2B Workspaces
            </span>
            <h1 class="font-display text-3xl md:text-4xl font-bold text-ink tracking-tight">
              Storefront Directory &amp; Merchant Onboarding
            </h1>
            <p class="text-sm md:text-base text-ink-secondary leading-relaxed">
              Every store runs in an isolated Row-Level Security tenant with its own catalog, coupons,
              orders, Stripe subscription quotas, and B2B client organization budgets.
            </p>
          </div>
          <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <div class="px-4 py-2.5 rounded-xl bg-elevated border border-line text-xs">
              <span class="text-ink-muted block">Active Storefront</span>
              <span class="font-bold text-ink text-sm">{{ activeSlug }}</span>
            </div>
            <button
              type="button"
              (click)="showCreateForm = !showCreateForm"
              class="px-5 py-3 rounded-xl bg-brand text-white text-sm font-semibold hover:opacity-95 transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <i class="pi pi-plus"></i>
              <span>Launch New Store</span>
            </button>
          </div>
        </div>
      </section>

      <!-- Launch New Store Onboarding Form -->
      @if (showCreateForm) {
        <section class="bg-surface border border-brand/30 rounded-3xl p-6 md:p-8 shadow-sm space-y-6">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="font-display text-xl font-bold text-ink">Launch Your Isolated Storefront</h2>
              <p class="text-xs text-ink-muted mt-1">Provisions a dedicated tenant, owner membership, subscription plan, and starter catalog atomically.</p>
            </div>
            <button type="button" (click)="showCreateForm = false" class="p-2 rounded-lg text-ink-muted hover:bg-elevated cursor-pointer">
              <i class="pi pi-times"></i>
            </button>
          </div>

          @if (!isLoggedIn) {
            <div class="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-4">
              <p class="text-sm text-ink">Sign in or create an account first to launch your own SaaS storefront.</p>
              <a routerLink="/login" class="px-4 py-2 rounded-xl bg-ink text-canvas text-xs font-semibold shrink-0">Sign In</a>
            </div>
          } @else {
            <form (ngSubmit)="submitCreateStore()" class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-ink-secondary mb-1.5" for="storeName">Store Name *</label>
                <input
                  id="storeName"
                  name="storeName"
                  [(ngModel)]="newStore.name"
                  required
                  placeholder="e.g. Cairo Tech Boutique"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-elevated border border-line text-sm text-ink focus:outline-none focus:border-brand"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold text-ink-secondary mb-1.5" for="storeSlug">Storefront Slug *</label>
                <input
                  id="storeSlug"
                  name="storeSlug"
                  [(ngModel)]="newStore.slug"
                  required
                  placeholder="e.g. cairo-tech"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-elevated border border-line text-sm text-ink focus:outline-none focus:border-brand"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold text-ink-secondary mb-1.5" for="storeTagline">Tagline</label>
                <input
                  id="storeTagline"
                  name="storeTagline"
                  [(ngModel)]="newStore.tagline"
                  placeholder="Curated essentials for creators"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-elevated border border-line text-sm text-ink focus:outline-none focus:border-brand"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold text-ink-secondary mb-1.5" for="storePlan">Initial SaaS Plan</label>
                <select
                  id="storePlan"
                  name="storePlan"
                  [(ngModel)]="newStore.planCode"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-elevated border border-line text-sm text-ink focus:outline-none focus:border-brand"
                >
                  @for (p of plans; track p.code) {
                    <option [value]="p.code">{{ p.name }} ({{ p.priceMonthly === 0 ? 'Free' : '$' + p.priceMonthly + '/mo' }})</option>
                  }
                </select>
              </div>
              <div class="md:col-span-2 flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  (click)="showCreateForm = false"
                  class="px-4 py-2.5 rounded-xl border border-line text-xs font-semibold text-ink-secondary hover:bg-elevated cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  [disabled]="creating"
                  class="px-6 py-2.5 rounded-xl bg-brand text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  {{ creating ? 'Provisioning Store...' : 'Create Isolated Store' }}
                </button>
              </div>
            </form>
          }
        </section>
      }

      <!-- Active Storefronts Directory -->
      <section class="space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="font-display text-xl font-bold text-ink">Live Multi-Tenant Storefronts</h2>
          <span class="text-xs text-ink-muted">{{ stores.length }} active tenant(s)</span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          @for (store of stores; track store.id) {
            <div
              class="bg-surface border rounded-2xl p-6 flex flex-col justify-between gap-5 transition-all"
              [ngClass]="store.slug === activeSlug ? 'border-brand ring-1 ring-brand/20' : 'border-line'"
            >
              <div class="space-y-3">
                <div class="flex items-start justify-between gap-2">
                  <div class="flex items-center gap-3 min-w-0">
                    <div
                      class="w-10 h-10 rounded-xl flex items-center justify-center text-white font-display font-bold text-sm shrink-0"
                      [style.background]="store.primaryColor || '#111827'"
                    >
                      {{ store.name.slice(0, 2).toUpperCase() }}
                    </div>
                    <div class="min-w-0">
                      <h3 class="font-display font-bold text-base text-ink truncate">{{ store.name }}</h3>
                      <p class="text-xs text-ink-muted font-mono truncate">/s/{{ store.slug }}</p>
                    </div>
                  </div>
                  <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase bg-elevated border border-line text-ink-secondary shrink-0">
                    {{ store.plan?.code || 'free' }}
                  </span>
                </div>

                <p class="text-xs text-ink-secondary line-clamp-2">
                  {{ store.tagline || store.description || 'Isolated SaaS commerce storefront.' }}
                </p>

                <div class="flex flex-wrap gap-2 text-[11px] text-ink-muted">
                  <span class="px-2 py-0.5 rounded-md bg-elevated">Isolation: {{ store.isolationTier }}</span>
                  <span class="px-2 py-0.5 rounded-md bg-elevated">Currency: {{ store.currency }}</span>
                  @if (store.plan?.b2bEnabled) {
                    <span class="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 font-semibold">B2B Enabled</span>
                  }
                </div>
              </div>

              <div class="flex items-center gap-2 pt-2 border-t border-line">
                <button
                  type="button"
                  (click)="enterStore(store.slug)"
                  class="flex-1 py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                  [ngClass]="
                    store.slug === activeSlug
                      ? 'bg-elevated text-ink border border-line'
                      : 'bg-ink text-canvas hover:opacity-90'
                  "
                >
                  {{ store.slug === activeSlug ? 'Active Storefront' : 'Switch to Storefront' }}
                </button>
              </div>
            </div>
          }
        </div>
      </section>

      <!-- SaaS Subscription Tiers Overview -->
      <section class="space-y-4">
        <h2 class="font-display text-xl font-bold text-ink">SaaS Subscription Tiers (Stripe Billing)</h2>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
          @for (plan of plans; track plan.code) {
            <div class="bg-surface border border-line rounded-2xl p-6 flex flex-col justify-between gap-4">
              <div class="space-y-3">
                <div class="flex items-center justify-between">
                  <h3 class="font-display font-bold text-lg text-ink">{{ plan.name }}</h3>
                  <span class="text-xs font-mono uppercase px-2 py-0.5 rounded bg-elevated text-ink-muted">{{ plan.code }}</span>
                </div>
                <p class="text-2xl font-display font-bold text-ink">
                  {{ plan.priceMonthly === 0 ? '$0' : '$' + plan.priceMonthly }}
                  <span class="text-xs font-normal text-ink-muted">/month</span>
                </p>
                <p class="text-xs text-ink-secondary">{{ plan.description }}</p>
                <ul class="space-y-1.5 pt-2 text-xs text-ink-secondary">
                  @for (feat of plan.features; track feat) {
                    <li class="flex items-center gap-2">
                      <i class="pi pi-check text-emerald-600 text-[10px]"></i>
                      <span>{{ feat }}</span>
                    </li>
                  }
                </ul>
              </div>
            </div>
          }
        </div>
      </section>
    </div>
  `,
})
export class SaasHubComponent implements OnInit {
  stores: any[] = [];
  plans: any[] = [];
  activeSlug: string = 'shopverse';
  isLoggedIn: boolean = false;
  showCreateForm: boolean = false;
  creating: boolean = false;

  newStore = {
    name: '',
    slug: '',
    tagline: '',
    primaryColor: '#111827',
    planCode: 'pro',
  };

  constructor(
    private tenantService: TenantService,
    private authService: AuthService,
    private toast: NotifecationsService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.activeSlug = this.tenantService.getActiveSlug();
    this.isLoggedIn = this.authService.authorized();
    this.tenantService.activeSlug$.subscribe((s) => (this.activeSlug = s));
    this.authService.isLoggedIn$.subscribe((v) => (this.isLoggedIn = v));
    this.loadDirectory();
  }

  loadDirectory(): void {
    this.tenantService.listPublicStores().subscribe({
      next: (res) => (this.stores = res?.data || []),
      error: () => {},
    });
    this.tenantService.listPlans().subscribe({
      next: (res) => (this.plans = res?.data || []),
      error: () => {},
    });
  }

  enterStore(slug: string): void {
    if (this.isLoggedIn) {
      this.tenantService.switchStoreAuthenticated(slug).subscribe({
        next: () => {
          this.toast.showSuccess('Storefront Switched', `Now browsing isolated tenant "${slug}".`);
          this.router.navigate(['/products']);
        },
        error: () => {
          this.tenantService.setActiveSlug(slug);
          this.router.navigate(['/products']);
        },
      });
    } else {
      this.tenantService.setActiveSlug(slug);
      this.toast.showSuccess('Storefront Switched', `Now browsing "${slug}".`);
      this.router.navigate(['/products']);
    }
  }

  submitCreateStore(): void {
    if (!this.newStore.name.trim()) return;
    this.creating = true;
    this.tenantService.createStore(this.newStore).subscribe({
      next: (res) => {
        this.creating = false;
        this.showCreateForm = false;
        const createdSlug = res?.data?.slug;
        this.toast.showSuccess('Store Provisioned', `"${res?.data?.name}" is live at /s/${createdSlug}.`);
        this.loadDirectory();
        this.router.navigate(['/dashboard/billing']);
      },
      error: (err) => {
        this.creating = false;
        this.toast.showError('Onboarding Failed', err?.error?.message || 'Could not create store.');
      },
    });
  }
}
