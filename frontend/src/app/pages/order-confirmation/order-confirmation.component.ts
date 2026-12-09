import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy } from '@angular/core';
import { OrdersService } from '../../core/service/orders.service';
import { NotifecationsService } from '../../core/service/notifecations.service';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { OrderModel } from '../../core/models/orders/order.model';

@Component({
  selector: 'app-order-confirmation',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './order-confirmation.component.html',
  styleUrl: './order-confirmation.component.scss'
})
export class OrderConfirmationComponent implements OnInit, OnDestroy {
  loading = true;
  paymentConfirmed = false;
  isStripeReturn = false;
  orders: OrderModel[] = [];
  latestOrder: OrderModel | null = null;
  pollInterval: any = null;
  pollCount = 0;

  constructor(
    private _orders: OrdersService,
    private _toast: NotifecationsService,
    private _route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.isStripeReturn = this._route.snapshot.queryParams['stripe'] === 'true';
    this.loadOrders();
  }

  loadOrders(): void {
    this.loading = true;
    this._orders.getOrders().subscribe({
      next: (res) => {
        this.orders = res.data || [];
        this.latestOrder = this.orders[0] || null;
        if (this.latestOrder && this.latestOrder.isPaid) {
          this.paymentConfirmed = true;
        }
        this.loading = false;

        if (this.isStripeReturn && !this.paymentConfirmed) {
          this.startStripePoll();
        }
      },
      error: (err) => {
        console.error('Error fetching orders:', err);
        this.loading = false;
      },
    });
  }

  startStripePoll(): void {
    this.pollCount = 0;
    this.pollInterval = setInterval(() => {
      this.pollCount++;
      if (this.pollCount >= 5 || this.paymentConfirmed) {
        clearInterval(this.pollInterval);
      } else {
        this._orders.getOrders().subscribe({
          next: (res) => {
            this.orders = res.data || [];
            if (this.orders.length > 0) {
              this.latestOrder = this.orders[0];
              if (this.latestOrder.isPaid) {
                this.paymentConfirmed = true;
                clearInterval(this.pollInterval);
                this._toast.showSuccess('Payment Confirmed!', 'Your Stripe payment was successfully verified.');
              }
            }
          },
          error: () => {},
        });
      }
    }, 3000);
  }

  ngOnDestroy(): void {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
    }
  }
}
