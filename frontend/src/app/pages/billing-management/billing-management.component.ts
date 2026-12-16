import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { TenantService } from '../../core/service/tenant.service';
import { NotifecationsService } from '../../core/service/notifecations.service';

@Component({
  selector: 'app-billing-management',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="p-6 max-w-6xl mx-auto space-y-8">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 class="font-display text-2xl font-bold text-ink">SaaS Billing &amp; Plan Quotas</h1>
          <p class="text-xs text-ink-muted mt-1">
            Manage Stripe subscription tiers, noisy-neighbour limits, and tenant isolation settings.
          </p>
        </div>

        <div class="flex items-center gap-2">
          <div class="inline-flex p-1 rounded-xl bg-elevated border border-line text-xs">
            <button
              type="button"
              (click)="interval = 'monthly'"
              class="px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
              [ngClass]="interval === 'monthly' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'"
            >
              Monthly
            </button>
            <button
              type="button"
              (click)="interval = 'yearly'"
              class="px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
              [ngClass]="interval === 'yearly' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'"
            >
              Yearly (Save 20%)
            </button>
          </div>
          <button
            type="button"
            (click)="openPortal()"
            class="px-4 py-2 rounded-xl border border-line bg-surface text-xs font-semibold text-ink hover:bg-elevated cursor-pointer"
          >
            <i class="pi pi-credit-card mr-1.5"></i>Billing Portal
          </button>
        </div>
      </div>

      @if (summary) {
        <!-- Active Subscription Banner -->
        <div class="bg-surface border border-line rounded-2xl p-6 grid grid-cols-1 md:grid-cols-4 gap-5">
          <div>
            <span class="text-xs text-ink-muted block">Active Tenant</span>
            <span class="font-display font-bold text-lg text-ink">{{ summary.tenant?.name }}</span>
            <span class="block text-xs font-mono text-ink-muted">{{ summary.tenant?.slug }}</span>
          </div>
          <div>
            <span class="text-xs text-ink-muted block">Current Plan</span>
            <span class="font-display font-bold text-lg text-brand">{{ summary.plan?.name }}</span>
            <span class="block text-xs uppercase text-ink-muted">Status: {{ summary.subscription?.status || 'active' }}</span>
          </div>
          <div>
            <span class="text-xs text-ink-muted block">Isolation Tier</span>
            <span class="font-display font-bold text-lg text-ink uppercase">{{ summary.tenant?.isolationTier }}</span>
            <span class="block text-xs text-ink-muted">PostgreSQL RLS Enforced</span>
          </div>
          <div>
            <span class="text-xs text-ink-muted block">Rate Limit Budget</span>
            <span class="font-display font-bold text-lg text-ink">{{ summary.plan?.entitlements?.rateLimitRps || 20 }} RPS</span>
            <span class="block text-xs text-ink-muted">
              Stripe Mode: {{ summary.stripeConfigured ? 'Live/Test Keys' : 'Sandbox' }}
            </span>
          </div>
        </div>

        <!-- Live Quota Utilization Meters -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          @for (m of quotaMeters; track m.label) {
            <div class="bg-surface border border-line rounded-2xl p-4 space-y-2.5">
              <div class="flex items-center justify-between text-xs">
                <span class="font-semibold text-ink-secondary">{{ m.label }}</span>
                <span class="font-mono font-bold text-ink">{{ m.used }} / {{ m.limit }}</span>
              </div>
              <div class="h-2 rounded-full bg-elevated overflow-hidden">
                <div
                  class="h-full rounded-full transition-all"
                  [ngClass]="m.pct >= 85 ? 'bg-rose-600' : 'bg-brand'"
                  [style.width.%]="m.pct"
                ></div>
              </div>
            </div>
          }
        </div>
      }

      <!-- Plan Upgrade Cards -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
        @for (plan of plans; track plan.code) {
          <div
            class="bg-surface border rounded-2xl p-6 flex flex-col justify-between gap-6"
            [ngClass]="plan.code === summary?.plan?.code ? 'border-brand ring-1 ring-brand/20' : 'border-line'"
          >
            <div class="space-y-3">
              <div class="flex items-center justify-between">
                <h3 class="font-display font-bold text-lg text-ink">{{ plan.name }}</h3>
                @if (plan.code === summary?.plan?.code) {
                  <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-brand-muted text-brand">Current</span>
                }
              </div>
              <div class="text-3xl font-display font-bold text-ink">
                \${{ interval === 'yearly' ? plan.priceYearly : plan.priceMonthly }}
                <span class="text-xs font-normal text-ink-muted">/{{ interval === 'yearly' ? 'yr' : 'mo' }}</span>
              </div>
              <p class="text-xs text-ink-secondary">{{ plan.description }}</p>
              <ul class="space-y-1.5 text-xs text-ink-secondary pt-2">
                @for (feat of plan.features; track feat) {
                  <li class="flex items-center gap-2">
                    <i class="pi pi-check text-emerald-600 text-[10px]"></i>
                    <span>{{ feat }}</span>
                  </li>
                }
              </ul>
            </div>

            <button
              type="button"
              [disabled]="upgradingCode === plan.code || plan.code === summary?.plan?.code"
              (click)="selectPlan(plan.code)"
              class="w-full py-2.5 px-4 rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
              [ngClass]="
                plan.code === summary?.plan?.code
                  ? 'bg-elevated text-ink-muted border border-line'
                  : 'bg-brand text-white hover:opacity-95'
              "
            >
              {{
                plan.code === summary?.plan?.code
                  ? 'Active Plan'
                  : upgradingCode === plan.code
                  ? 'Processing...'
                  : 'Switch to ' + plan.name
              }}
            </button>
          </div>
        }
      </div>
    </div>
  `,
})
export class BillingManagementComponent implements OnInit {
  summary: any = null;
  plans: any[] = [];
  interval: 'monthly' | 'yearly' = 'monthly';
  upgradingCode: string | null = null;
  quotaMeters: { label: string; used: number; limit: number; pct: number }[] = [];

  constructor(
    private tenantService: TenantService,
    private toast: NotifecationsService
  ) {}

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.tenantService.listPlans().subscribe({
      next: (res) => (this.plans = res?.data || []),
      error: () => {},
    });
    this.tenantService.getBillingSummary().subscribe({
      next: (res) => {
        this.summary = res?.data || null;
        this.computeMeters();
      },
      error: (err) => {
        this.toast.showError('Billing Error', err?.error?.message || 'Unable to load billing summary.');
      },
    });
  }

  computeMeters(): void {
    if (!this.summary?.usage || !this.summary?.plan?.quotas) return;
    const u = this.summary.usage;
    const q = this.summary.plan.quotas;
    const calc = (label: string, used: number, limit: number) => ({
      label,
      used,
      limit,
      pct: Math.min(100, Math.round((used / Math.max(1, limit)) * 100)),
    });
    this.quotaMeters = [
      calc('Products', u.productCount, q.maxProducts),
      calc('Team Staff', u.staffCount, q.maxStaff),
      calc('B2B Organizations', u.organizationCount, q.maxOrganizations),
      calc('Monthly Orders', u.ordersThisMonth, q.maxOrdersPerMonth),
    ];
  }

  selectPlan(planCode: string): void {
    this.upgradingCode = planCode;
    this.tenantService.checkoutSubscription(planCode, this.interval).subscribe({
      next: (res) => {
        this.upgradingCode = null;
        const data = res?.data;
        if (data?.mode === 'stripe' && data?.url) {
          window.location.href = data.url;
          return;
        }
        this.toast.showSuccess('Plan Updated', `Store subscription switched to "${planCode}".`);
        this.loadData();
      },
      error: (err) => {
        this.upgradingCode = null;
        this.toast.showError('Upgrade Failed', err?.error?.message || 'Could not switch plan.');
      },
    });
  }

  openPortal(): void {
    this.tenantService.openBillingPortal().subscribe({
      next: (res) => {
        const data = res?.data;
        if (data?.mode === 'stripe' && data?.url) {
          window.location.href = data.url;
        } else {
          this.toast.showSuccess('Stripe Billing Portal', data?.message || 'Sandbox mode active.');
        }
      },
      error: () => {},
    });
  }
}
