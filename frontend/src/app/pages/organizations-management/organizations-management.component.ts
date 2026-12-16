import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TenantService } from '../../core/service/tenant.service';
import { NotifecationsService } from '../../core/service/notifecations.service';

@Component({
  selector: 'app-organizations-management',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="p-6 max-w-6xl mx-auto space-y-8">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 class="font-display text-2xl font-bold text-ink">B2B Organization Workspaces</h1>
          <p class="text-xs text-ink-muted mt-1">
            Manage corporate buyers, monthly purchasing budgets, spending limits, and PO order approvals.
          </p>
        </div>
        <button
          type="button"
          (click)="showCreate = !showCreate"
          class="px-4 py-2.5 rounded-xl bg-brand text-white text-xs font-semibold hover:opacity-95 cursor-pointer flex items-center gap-2 self-start"
        >
          <i class="pi pi-plus"></i>
          <span>New B2B Organization</span>
        </button>
      </div>

      @if (showCreate) {
        <form
          (ngSubmit)="createOrg()"
          class="bg-surface border border-brand/30 rounded-2xl p-6 grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div>
            <label class="block text-xs font-semibold text-ink-secondary mb-1" for="orgName">Company Name *</label>
            <input
              id="orgName"
              name="orgName"
              [(ngModel)]="form.name"
              required
              placeholder="e.g. Nile Logistics Group"
              class="w-full px-3 py-2 rounded-xl bg-elevated border border-line text-sm text-ink"
            />
          </div>
          <div>
            <label class="block text-xs font-semibold text-ink-secondary mb-1" for="orgBudget">Monthly Budget (USD) *</label>
            <input
              id="orgBudget"
              name="orgBudget"
              type="number"
              [(ngModel)]="form.monthlyBudget"
              required
              class="w-full px-3 py-2 rounded-xl bg-elevated border border-line text-sm text-ink"
            />
          </div>
          <div>
            <label class="block text-xs font-semibold text-ink-secondary mb-1" for="orgThreshold">Approval Threshold (USD) *</label>
            <input
              id="orgThreshold"
              name="orgThreshold"
              type="number"
              [(ngModel)]="form.approvalThreshold"
              required
              class="w-full px-3 py-2 rounded-xl bg-elevated border border-line text-sm text-ink"
            />
          </div>
          <div>
            <label class="block text-xs font-semibold text-ink-secondary mb-1" for="orgTax">Tax ID</label>
            <input
              id="orgTax"
              name="orgTax"
              [(ngModel)]="form.taxId"
              placeholder="EG-123-456-789"
              class="w-full px-3 py-2 rounded-xl bg-elevated border border-line text-sm text-ink"
            />
          </div>
          <div>
            <label class="block text-xs font-semibold text-ink-secondary mb-1" for="orgEmail">Billing Email</label>
            <input
              id="orgEmail"
              name="orgEmail"
              type="email"
              [(ngModel)]="form.billingEmail"
              placeholder="ap@company.com"
              class="w-full px-3 py-2 rounded-xl bg-elevated border border-line text-sm text-ink"
            />
          </div>
          <div class="flex items-end justify-end gap-2">
            <button
              type="button"
              (click)="showCreate = false"
              class="px-4 py-2 rounded-xl border border-line text-xs font-semibold text-ink-secondary cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              [disabled]="saving"
              class="px-5 py-2 rounded-xl bg-brand text-white text-xs font-semibold cursor-pointer"
            >
              {{ saving ? 'Creating...' : 'Create Organization' }}
            </button>
          </div>
        </form>
      }

      <!-- Organizations List -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        @for (org of organizations; track org.id) {
          <div class="bg-surface border border-line rounded-2xl p-6 space-y-4">
            <div class="flex items-start justify-between gap-3">
              <div>
                <h3 class="font-display font-bold text-lg text-ink">{{ org.name }}</h3>
                <p class="text-xs text-ink-muted font-mono">{{ org.slug }} · {{ org.taxId || 'No Tax ID' }}</p>
              </div>
              <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-700">
                {{ org.membersCount }} Member(s)
              </span>
            </div>

            <!-- Budget Meter -->
            <div class="space-y-1.5">
              <div class="flex justify-between text-xs">
                <span class="text-ink-secondary font-medium">Monthly Budget Utilization</span>
                <span class="font-mono font-bold text-ink">
                  \${{ org.spentThisMonth | number:'1.2-2' }} / \${{ org.monthlyBudget | number:'1.2-2' }}
                </span>
              </div>
              <div class="h-2 rounded-full bg-elevated overflow-hidden">
                <div
                  class="h-full rounded-full bg-brand"
                  [style.width.%]="budgetPct(org)"
                ></div>
              </div>
              <p class="text-[11px] text-ink-muted">
                Orders above <strong>\${{ org.approvalThreshold | number:'1.2-2' }}</strong> require approver sign-off.
              </p>
            </div>

            <!-- Members Preview -->
            @if (org.members?.length) {
              <div class="flex flex-wrap gap-1.5 pt-2 border-t border-line">
                @for (m of org.members; track m.id) {
                  <span class="px-2.5 py-1 rounded-lg bg-elevated text-[11px] text-ink-secondary">
                    {{ m.user?.name || m.user?.email }} · <strong class="text-ink">{{ m.role }}</strong>
                  </span>
                }
              </div>
            }

            <div class="flex justify-end pt-1">
              <button
                type="button"
                (click)="inspectOrg(org.id)"
                class="px-3.5 py-1.5 rounded-xl border border-line text-xs font-semibold text-ink hover:bg-elevated cursor-pointer"
              >
                Inspect &amp; Manage Approvals
              </button>
            </div>
          </div>
        } @empty {
          <div class="lg:col-span-2 bg-surface border border-line rounded-2xl p-10 text-center space-y-2">
            <i class="pi pi-briefcase text-2xl text-ink-muted"></i>
            <p class="text-sm font-semibold text-ink">No B2B Organizations in this Store Yet</p>
            <p class="text-xs text-ink-muted">Create a B2B organization to enable corporate budgets and PO order approvals.</p>
          </div>
        }
      </div>

      <!-- Selected Organization Details Drawer -->
      @if (selectedOrg) {
        <div class="bg-surface border border-line rounded-2xl p-6 space-y-6">
          <div class="flex items-center justify-between">
            <h2 class="font-display text-lg font-bold text-ink">
              {{ selectedOrg.organization.name }} — Orders &amp; Approvals
            </h2>
            <button type="button" (click)="selectedOrg = null" class="p-1.5 rounded-lg text-ink-muted hover:bg-elevated cursor-pointer">
              <i class="pi pi-times"></i>
            </button>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead>
                <tr class="border-b border-line text-ink-muted">
                  <th class="py-2 pr-4">Order #</th>
                  <th class="py-2 pr-4">PO #</th>
                  <th class="py-2 pr-4">Total</th>
                  <th class="py-2 pr-4">Approval Status</th>
                  <th class="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-line">
                @for (ord of selectedOrg.orders; track ord.id) {
                  <tr>
                    <td class="py-2.5 pr-4 font-mono font-semibold text-ink">{{ ord.orderNumber }}</td>
                    <td class="py-2.5 pr-4 text-ink-secondary">{{ ord.poNumber || '—' }}</td>
                    <td class="py-2.5 pr-4 font-semibold text-ink">\${{ ord.totalOrderPrice | number:'1.2-2' }}</td>
                    <td class="py-2.5 pr-4">
                      <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-elevated text-ink">
                        {{ ord.approvalStatus }}
                      </span>
                    </td>
                    <td class="py-2.5 text-right space-x-2">
                      @if (ord.approvalStatus === 'pending_approval') {
                        <button
                          type="button"
                          (click)="decide(selectedOrg.organization.id, ord.id, 'approved')"
                          class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          (click)="decide(selectedOrg.organization.id, ord.id, 'rejected')"
                          class="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                        >
                          Reject
                        </button>
                      } @else {
                        <span class="text-ink-muted">—</span>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="5" class="py-6 text-center text-ink-muted">No B2B orders recorded yet.</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    </div>
  `,
})
export class OrganizationsManagementComponent implements OnInit {
  organizations: any[] = [];
  selectedOrg: any = null;
  showCreate: boolean = false;
  saving: boolean = false;

  form = {
    name: '',
    taxId: '',
    billingEmail: '',
    monthlyBudget: 10000,
    approvalThreshold: 1000,
  };

  constructor(
    private tenantService: TenantService,
    private toast: NotifecationsService
  ) {}

  ngOnInit(): void {
    this.loadOrgs();
  }

  loadOrgs(): void {
    this.tenantService.listOrganizations().subscribe({
      next: (res) => (this.organizations = res?.data || []),
      error: () => {},
    });
  }

  budgetPct(org: any): number {
    if (!org?.monthlyBudget) return 0;
    return Math.min(100, Math.round((org.spentThisMonth / org.monthlyBudget) * 100));
  }

  createOrg(): void {
    if (!this.form.name.trim()) return;
    this.saving = true;
    this.tenantService.createOrganization(this.form).subscribe({
      next: () => {
        this.saving = false;
        this.showCreate = false;
        this.form = { name: '', taxId: '', billingEmail: '', monthlyBudget: 10000, approvalThreshold: 1000 };
        this.toast.showSuccess('Organization Created', 'B2B organization workspace is ready.');
        this.loadOrgs();
      },
      error: (err) => {
        this.saving = false;
        this.toast.showError('Failed', err?.error?.message || 'Could not create organization.');
      },
    });
  }

  inspectOrg(orgId: string): void {
    this.tenantService.getOrganization(orgId).subscribe({
      next: (res) => (this.selectedOrg = res?.data || null),
      error: () => {},
    });
  }

  decide(orgId: string, orderId: string, decision: 'approved' | 'rejected'): void {
    this.tenantService.decideOrgOrder(orgId, orderId, decision).subscribe({
      next: () => {
        this.toast.showSuccess('Order Updated', `B2B order ${decision}.`);
        this.inspectOrg(orgId);
        this.loadOrgs();
      },
      error: (err) => {
        this.toast.showError('Decision Failed', err?.error?.message || 'Action failed.');
      },
    });
  }
}
