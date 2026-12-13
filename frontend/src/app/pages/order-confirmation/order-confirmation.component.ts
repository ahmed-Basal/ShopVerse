import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy } from '@angular/core';
import { OrdersService } from '../../core/service/orders.service';
import { NotifecationsService } from '../../core/service/notifecations.service';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { OrderModel } from '../../core/models/orders/order.model';
import { AppCurrencyPipe } from '../../core/pipes/app-currency.pipe';

@Component({
  selector: 'app-order-confirmation',
  standalone: true,
  imports: [CommonModule, RouterLink, AppCurrencyPipe],
  templateUrl: './order-confirmation.component.html',
  styleUrl: './order-confirmation.component.scss'
})
export class OrderConfirmationComponent implements OnInit, OnDestroy {
  loading = true;
  paymentConfirmed = false;
  isStripeReturn = false;
  stripeSessionId: string | null = null;
  orders: OrderModel[] = [];
  latestOrder: OrderModel | null = null;
  pollInterval: any = null;
  pollCount = 0;

  readonly steps = ['pending', 'confirmed', 'processing', 'shipped', 'delivered'];

  constructor(
    private _orders: OrdersService,
    private _toast: NotifecationsService,
    private _route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.isStripeReturn = this._route.snapshot.queryParams['stripe'] === 'true';
    this.stripeSessionId = this._route.snapshot.queryParams['session_id'] || null;
    this.loadOrders();
  }

  loadOrders(): void {
    this.loading = true;
    this._orders.getOrders().subscribe({
      next: (res) => {
        this.orders = res.data || [];
        if (this.stripeSessionId) {
          const matched = this.orders.find((o: any) => o.stripeSessionId === this.stripeSessionId);
          this.latestOrder = matched || this.orders[0] || null;
          this.paymentConfirmed = Boolean(matched?.isPaid);
        } else {
          this.latestOrder = this.orders[0] || null;
          this.paymentConfirmed = Boolean(this.isStripeReturn && this.latestOrder?.isPaid);
        }
        this.loading = false;

        if (this.isStripeReturn && !this.paymentConfirmed) {
          this.startStripePoll();
        }
      },
      error: () => {
        this.loading = false;
      },
    });
  }

  startStripePoll(): void {
    this.pollCount = 0;
    this.pollInterval = setInterval(() => {
      this.pollCount++;
      if (this.pollCount >= 6 || this.paymentConfirmed) {
        clearInterval(this.pollInterval);
        return;
      }
      this._orders
        .getOrders(this.stripeSessionId ? { stripeSessionId: this.stripeSessionId } : undefined)
        .subscribe({
          next: (res) => {
            const list = res.data || [];
            const matched = this.stripeSessionId
              ? list.find((o: any) => o.stripeSessionId === this.stripeSessionId)
              : list[0];
            if (matched && matched.isPaid) {
              this.paymentConfirmed = true;
              this.latestOrder = matched;
              clearInterval(this.pollInterval);
              this._toast.showSuccess('Payment Confirmed!', 'Your Stripe payment has been verified.');
              this.loadOrders();
            }
          },
          error: () => {},
        });
    }, 2500);
  }

  canCancel(order: any): boolean {
    const status = order.status || (order.isDelivered ? 'delivered' : 'pending');
    return status === 'pending' || status === 'confirmed';
  }

  cancelOrder(order: any): void {
    if (!confirm('Are you sure you want to cancel this order? Inventory will be restored.')) return;
    const id = order.id || order._id;
    this._orders.cancelOrder(id, 'Cancelled by customer').subscribe({
      next: () => {
        this._toast.showSuccess('Order Cancelled', 'Your order was cancelled successfully.');
        this.loadOrders();
      },
      error: (err) => {
        this._toast.showError('Error', err?.error?.message || 'Could not cancel order.');
      },
    });
  }

  stepIndex(order: any): number {
    const status = order.status || (order.isDelivered ? 'delivered' : order.isPaid ? 'confirmed' : 'pending');
    return this.steps.indexOf(status);
  }

  ngOnDestroy(): void {
    if (this.pollInterval) clearInterval(this.pollInterval);
  }
}
