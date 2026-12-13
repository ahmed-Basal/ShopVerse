import { CommonModule } from '@angular/common';
import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Chart, registerables } from 'chart.js';
import { DashboardService } from '../../core/service/dashboard.service';
import { NotifecationsService } from '../../core/service/notifecations.service';
import { AppCurrencyPipe } from '../../core/pipes/app-currency.pipe';
import { ImageUrlPipe } from '../../core/pipes/image-url.pipe';

Chart.register(...registerables);

@Component({
  selector: 'app-dashboard-home',
  standalone: true,
  imports: [CommonModule, RouterLink, AppCurrencyPipe, ImageUrlPipe],
  templateUrl: './dashboard-home.component.html',
  styleUrl: './dashboard-home.component.scss',
})
export class DashboardHomeComponent implements OnInit, OnDestroy {
  @ViewChild('revenueCanvas') revenueCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('categoryCanvas') categoryCanvas?: ElementRef<HTMLCanvasElement>;

  stats: any = {};
  analytics: any = null;
  selectedRange = '30d';
  loading = true;
  error = '';

  private revenueChart: Chart | null = null;
  private categoryChart: Chart | null = null;

  constructor(
    private _dashboardService: DashboardService,
    private _toast: NotifecationsService
  ) {}

  ngOnInit(): void {
    this.loadStats();
    this.loadAnalytics('30d');
  }

  ngOnDestroy(): void {
    this.revenueChart?.destroy();
    this.categoryChart?.destroy();
  }

  loadStats(): void {
    this.loading = true;
    this._dashboardService.getStats().subscribe({
      next: (res) => {
        this.stats = res.data;
        this.loading = false;
      },
      error: () => {
        this.error = 'Failed to load dashboard stats';
        this.loading = false;
        this.stats = {
          usersCount: 0,
          productsCount: 0,
          ordersCount: 0,
          categoriesCount: 0,
          lowStockCount: 0,
          totalRevenue: 0,
          recentOrders: [],
        };
      },
    });
  }

  loadAnalytics(range: string): void {
    this.selectedRange = range;
    this._dashboardService.getAnalytics(range).subscribe({
      next: (res) => {
        this.analytics = res?.data || null;
        if (typeof window !== 'undefined') {
          setTimeout(() => this.renderCharts(), 60);
        }
      },
      error: () => {},
    });
  }

  renderCharts(): void {
    if (!this.analytics) return;

    if (this.revenueCanvas?.nativeElement) {
      this.revenueChart?.destroy();
      const series = this.analytics.timeSeries || [];
      this.revenueChart = new Chart(this.revenueCanvas.nativeElement, {
        type: 'line',
        data: {
          labels: series.map((s: any) => s.date),
          datasets: [
            {
              label: 'Revenue ($)',
              data: series.map((s: any) => s.revenue),
              borderColor: '#0F6B50',
              backgroundColor: 'rgba(15, 107, 80, 0.14)',
              fill: true,
              tension: 0.35,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true } },
        },
      });
    }

    if (this.categoryCanvas?.nativeElement) {
      this.categoryChart?.destroy();
      const cats = this.analytics.categoryBreakdown || [];
      this.categoryChart = new Chart(this.categoryCanvas.nativeElement, {
        type: 'doughnut',
        data: {
          labels: cats.map((c: any) => c.category),
          datasets: [
            {
              data: cats.map((c: any) => c.revenue),
              backgroundColor: ['#0F6B50', '#1D4ED8', '#D97706', '#BE123C', '#7C3AED', '#0891B2'],
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom' } },
        },
      });
    }
  }

  exportCsv(type: 'orders' | 'products'): void {
    this._dashboardService.exportCsv(type).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `shopverse-${type}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
        this._toast.showSuccess('Exported', `Downloaded shopverse-${type}.csv`);
      },
      error: () => this._toast.showError('Error', `Failed to export ${type} CSV.`),
    });
  }
}
