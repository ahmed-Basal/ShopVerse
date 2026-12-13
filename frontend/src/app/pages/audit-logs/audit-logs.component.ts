import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { DashboardService } from '../../core/service/dashboard.service';

@Component({
  selector: 'app-audit-logs',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-display font-bold text-ink m-0">Admin Audit Logs</h1>
        <p class="text-xs text-ink-secondary mt-1">Immutable record of administrative changes across users, orders, products, and coupons.</p>
      </div>

      <div class="rounded-2xl bg-surface border border-line shadow-card overflow-hidden">
        @if (loading) {
          <div class="py-16 text-center"><i class="pi pi-spin pi-spinner text-3xl text-brand"></i></div>
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="bg-elevated text-ink-secondary uppercase border-b border-line">
                <tr>
                  <th class="px-4 py-3.5">Timestamp</th>
                  <th class="px-4 py-3.5">Actor</th>
                  <th class="px-4 py-3.5">Action</th>
                  <th class="px-4 py-3.5">Entity</th>
                  <th class="px-4 py-3.5">Details</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-line">
                @for (log of logs; track log.id) {
                  <tr class="hover:bg-elevated/40">
                    <td class="px-4 py-3 text-ink-muted whitespace-nowrap">{{ log.createdAt | date:'short' }}</td>
                    <td class="px-4 py-3 font-semibold text-ink">{{ log.actor?.email || log.actorEmail || 'System' }}</td>
                    <td class="px-4 py-3">
                      <span class="px-2 py-0.5 rounded-md bg-brand-muted text-brand font-mono text-[11px] font-bold">{{ log.action }}</span>
                    </td>
                    <td class="px-4 py-3 text-ink-secondary">{{ log.entityType }} <span class="font-mono text-ink-muted">{{ log.entityId || '' }}</span></td>
                    <td class="px-4 py-3 font-mono text-[11px] text-ink-muted max-w-xs truncate">{{ log.metadata | json }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="5" class="px-4 py-10 text-center text-ink-muted">No audit events recorded yet.</td></tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>
    </div>
  `,
})
export class AuditLogsComponent implements OnInit {
  logs: any[] = [];
  loading = true;

  constructor(private _dashboard: DashboardService) {}

  ngOnInit(): void {
    this._dashboard.getAuditLogs(1, 50).subscribe({
      next: (res) => {
        this.logs = res?.data || [];
        this.loading = false;
      },
      error: () => (this.loading = false),
    });
  }
}
