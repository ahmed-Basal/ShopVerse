import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { OrdersService } from '../../core/service/orders.service';
import { NotifecationsService } from '../../core/service/notifecations.service';
import { AppCurrencyPipe } from '../../core/pipes/app-currency.pipe';
import { ImageUrlPipe } from '../../core/pipes/image-url.pipe';

@Component({
  selector: 'app-order-detail',
  standalone: true,
  imports: [CommonModule, RouterLink, AppCurrencyPipe, ImageUrlPipe],
  template: `
    <section class="py-10 bg-canvas min-h-screen">
      <div class="max-w-4xl mx-auto px-4 space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-3 no-print">
          <a routerLink="/orders" class="text-xs font-semibold text-ink-secondary hover:text-brand flex items-center gap-1.5">
            <i class="pi pi-arrow-left text-[11px]"></i> Back to My Orders
          </a>
          <div class="flex items-center gap-2">
            @if (order && canCancel()) {
              <button type="button" (click)="cancelOrder()" class="px-4 py-2 rounded-xl bg-rose-500/10 text-rose-700 hover:bg-rose-700 hover:text-white text-xs font-bold cursor-pointer transition-colors">
                Cancel Order
              </button>
            }
            <button type="button" (click)="printReceipt()" class="px-4 py-2 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
              <i class="pi pi-print text-xs"></i> Print Receipt
            </button>
          </div>
        </div>

        @if (loading) {
          <div class="py-20 text-center"><i class="pi pi-spin pi-spinner text-4xl text-brand"></i></div>
        } @else if (error) {
          <div class="p-8 rounded-2xl bg-surface border border-rose-500/30 text-center">
            <p class="text-sm text-rose-700 font-semibold">{{ error }}</p>
            <a routerLink="/orders" class="mt-4 inline-block px-4 py-2 rounded-xl bg-brand text-white text-xs font-semibold">Return to Orders</a>
          </div>
        } @else if (order) {
          <div class="p-6 sm:p-8 rounded-2xl bg-surface border border-line shadow-card space-y-6">
            <!-- Invoice Header -->
            <div class="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
              <div>
                <div class="flex items-center gap-2 mb-1">
                  <span class="w-7 h-7 rounded bg-ink text-canvas font-display font-bold text-xs flex items-center justify-center">SV</span>
                  <span class="font-display font-bold text-lg text-ink">ShopVerse Receipt</span>
                </div>
                <p class="text-xs font-mono text-ink-muted m-0">Order: {{ order.orderNumber || order.id }}</p>
                <p class="text-xs text-ink-secondary m-0 mt-0.5">Placed {{ order.createdAt | date:'medium' }}</p>
              </div>
              <div class="text-end space-y-1">
                <span class="inline-block px-3 py-1 rounded-full text-xs font-bold uppercase"
                      [ngClass]="order.status === 'cancelled' || order.status === 'refunded' ? 'bg-rose-500/15 text-rose-700' : 'bg-brand-muted text-brand'">
                  {{ order.status || 'pending' }}
                </span>
                <p class="text-xs text-ink-secondary m-0">Payment: <strong class="uppercase">{{ order.paymentMethodType }}</strong> ({{ order.isPaid ? 'Paid' : 'Unpaid' }})</p>
              </div>
            </div>

            <!-- Timeline -->
            @if (stepIndex() >= 0) {
              <div class="grid grid-cols-5 gap-2 no-print">
                @for (step of steps; track step; let idx = $index) {
                  <div class="flex flex-col items-center">
                    <div class="w-full h-2 rounded-full" [ngClass]="idx <= stepIndex() ? 'bg-brand' : 'bg-subtle'"></div>
                    <span class="text-[11px] mt-1.5 capitalize font-semibold" [ngClass]="idx <= stepIndex() ? 'text-brand' : 'text-ink-muted'">{{ step }}</span>
                  </div>
                }
              </div>
            }

            <!-- Shipping & Customer Info -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-elevated border border-line text-xs">
              <div class="space-y-1">
                <span class="uppercase font-bold text-ink-muted block">Shipping Address</span>
                <p class="text-ink font-semibold m-0">{{ order.user?.name || order.customerName || 'Customer' }}</p>
                <p class="text-ink-secondary m-0">{{ order.shippingAddress?.details || order.shippingDetails || 'N/A' }}</p>
                <p class="text-ink-secondary m-0">{{ order.shippingAddress?.city || order.shippingCity }} {{ order.shippingAddress?.postalCode || order.shippingPostalCode }}</p>
                <p class="text-ink-secondary m-0">{{ order.shippingAddress?.phone || order.shippingPhone }}</p>
              </div>
              <div class="space-y-1">
                <span class="uppercase font-bold text-ink-muted block">Fulfillment & Tracking</span>
                <p class="text-ink-secondary m-0">Carrier: <strong class="text-ink">{{ order.carrier || 'Standard Courier' }}</strong></p>
                <p class="text-ink-secondary m-0">Tracking #: <code class="font-mono text-ink">{{ order.trackingNumber || 'Pending assignment' }}</code></p>
                @if (order.deliveredAt) {
                  <p class="text-brand font-semibold m-0">Delivered on {{ order.deliveredAt | date:'mediumDate' }}</p>
                }
                @if (order.cancelReason) {
                  <p class="text-rose-700 font-semibold m-0">Note: {{ order.cancelReason }}</p>
                }
              </div>
            </div>

            <!-- Items -->
            <div class="divide-y divide-line">
              @for (item of (order.orderItems || []); track item.id) {
                <div class="py-3.5 flex items-center gap-4">
                  <div class="w-14 h-14 rounded-lg bg-frame border border-line flex items-center justify-center p-1 shrink-0">
                    <img [src]="(item.product?.imageCover || item.productImage) | imageUrl" alt="Item" class="max-h-full max-w-full object-contain" />
                  </div>
                  <div class="flex-1 min-w-0">
                    <p class="font-bold text-sm text-ink m-0 truncate">{{ item.product?.title || item.productTitle || 'Product' }}</p>
                    <p class="text-xs text-ink-muted m-0 mt-0.5">
                      Qty: {{ item.quantity }}
                      @if (item.color) { · {{ item.color }} }
                      @if (item.size) { · Size {{ item.size }} }
                      @if (item.storage) { · {{ item.storage }} }
                    </p>
                  </div>
                  <div class="text-end tabular-nums">
                    <p class="font-bold text-sm text-ink m-0">{{ (item.price * item.quantity) | appCurrency }}</p>
                    <p class="text-[11px] text-ink-muted m-0">{{ item.price | appCurrency }} each</p>
                  </div>
                </div>
              }
            </div>

            <!-- Totals -->
            <div class="pt-4 border-t border-line space-y-2 text-sm max-w-xs ms-auto tabular-nums">
              @if (order.discountAmount > 0) {
                <div class="flex justify-between text-brand">
                  <span>Discount</span>
                  <span>-{{ order.discountAmount | appCurrency }}</span>
                </div>
              }
              <div class="flex justify-between text-ink-secondary">
                <span>Shipping</span>
                <span>{{ order.shippingPrice > 0 ? (order.shippingPrice | appCurrency) : 'Free' }}</span>
              </div>
              @if (order.taxPrice > 0) {
                <div class="flex justify-between text-ink-secondary">
                  <span>Tax</span>
                  <span>{{ order.taxPrice | appCurrency }}</span>
                </div>
              }
              <div class="flex justify-between text-base font-extrabold text-ink pt-2 border-t border-line">
                <span>Total ({{ order.currency || 'USD' }})</span>
                <span>{{ order.totalOrderPrice | appCurrency }}</span>
              </div>
            </div>
          </div>
        }
      </div>
    </section>
  `,
})
export class OrderDetailComponent implements OnInit {
  order: any = null;
  loading = true;
  error = '';
  readonly steps = ['pending', 'confirmed', 'processing', 'shipped', 'delivered'];

  constructor(
    private _route: ActivatedRoute,
    private _orders: OrdersService,
    private _toast: NotifecationsService
  ) {}

  ngOnInit(): void {
    const id = this._route.snapshot.paramMap.get('id');
    if (id) this.loadOrder(id);
  }

  loadOrder(id: string): void {
    this.loading = true;
    this._orders.getOrder(id).subscribe({
      next: (res: any) => {
        this.order = res?.data || res;
        this.loading = false;
      },
      error: (err) => {
        this.error = err?.error?.message || 'Unable to load order details.';
        this.loading = false;
      },
    });
  }

  stepIndex(): number {
    if (!this.order) return -1;
    return this.steps.indexOf(this.order.status || 'pending');
  }

  canCancel(): boolean {
    return this.order && ['pending', 'confirmed'].includes(this.order.status);
  }

  cancelOrder(): void {
    if (!this.order || !confirm('Cancel this order and restore product stock?')) return;
    this._orders.cancelOrder(this.order.id, 'Cancelled by customer').subscribe({
      next: (res) => {
        this.order = res?.data || this.order;
        this._toast.showSuccess('Cancelled', 'Order cancelled successfully.');
      },
      error: (err) => this._toast.showError('Error', err?.error?.message || 'Failed to cancel order.'),
    });
  }

  printReceipt(): void {
    if (typeof window !== 'undefined') window.print();
  }
}
