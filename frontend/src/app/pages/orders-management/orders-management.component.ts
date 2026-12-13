import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DashboardService } from '../../core/service/dashboard.service';
import { NotifecationsService } from '../../core/service/notifecations.service';
import { OrderModel } from '../../core/models/orders/order.model';
import { AppCurrencyPipe } from '../../core/pipes/app-currency.pipe';
import { ImageUrlPipe } from '../../core/pipes/image-url.pipe';

@Component({
  selector: 'app-orders-management',
  standalone: true,
  imports: [CommonModule, FormsModule, AppCurrencyPipe, ImageUrlPipe],
  templateUrl: './orders-management.component.html',
  styleUrl: './orders-management.component.scss',
})
export class OrdersManagementComponent implements OnInit {
  orders: OrderModel[] = [];
  loading = false;
  searchTerm = '';
  statusFilter = '';

  // Order Detail & Fulfillment Drawer
  selectedOrder: any = null;
  editStatus = 'pending';
  editCarrier = '';
  editTrackingNumber = '';

  readonly statuses = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];

  constructor(
    private _dashboardService: DashboardService,
    private _notifecationsService: NotifecationsService
  ) {}

  ngOnInit(): void {
    this.loadOrders();
  }

  loadOrders(): void {
    this.loading = true;
    this._dashboardService
      .getOrders(1, 100, this.searchTerm.trim() || undefined, this.statusFilter || undefined)
      .subscribe({
        next: (res) => {
          this.orders = res.data || [];
          this.loading = false;
        },
        error: () => {
          this._notifecationsService.showError('Error', 'Failed to load orders');
          this.loading = false;
        },
      });
  }

  openOrderDrawer(order: any): void {
    this.selectedOrder = order;
    this.editStatus = order.status || (order.isDelivered ? 'delivered' : order.isPaid ? 'confirmed' : 'pending');
    this.editCarrier = order.carrier || '';
    this.editTrackingNumber = order.trackingNumber || '';
  }

  closeOrderDrawer(): void {
    this.selectedOrder = null;
  }

  saveOrderStatus(): void {
    if (!this.selectedOrder) return;
    const id = this.selectedOrder.id || this.selectedOrder._id;
    this._dashboardService
      .updateOrderStatus(id, {
        status: this.editStatus,
        carrier: this.editCarrier || undefined,
        trackingNumber: this.editTrackingNumber || undefined,
      })
      .subscribe({
        next: (res: any) => {
          this._notifecationsService.showSuccess('Updated', `Order updated to ${this.editStatus}.`);
          this.selectedOrder = res?.data || null;
          this.loadOrders();
        },
        error: (err) => this._notifecationsService.showError('Error', err?.error?.message || 'Status transition failed'),
      });
  }

  markAsPaid(id: string): void {
    this._dashboardService.updateOrderToPaid(id).subscribe({
      next: () => {
        this._notifecationsService.showSuccess('Success', 'Order marked as paid');
        this.loadOrders();
      },
      error: (err) => this._notifecationsService.showError('Error', err.error?.message || 'Failed to update order'),
    });
  }

  markAsDelivered(id: string): void {
    this._dashboardService.updateOrderToDelivered(id).subscribe({
      next: () => {
        this._notifecationsService.showSuccess('Success', 'Order marked as delivered');
        this.loadOrders();
      },
      error: (err) => this._notifecationsService.showError('Error', err.error?.message || 'Failed to update order'),
    });
  }

  refundOrder(order: any): void {
    if (!confirm(`Refund order ${order.orderNumber || order.id} and restore inventory?`)) return;
    const id = order.id || order._id;
    this._dashboardService.refundOrder(id).subscribe({
      next: () => {
        this._notifecationsService.showSuccess('Refunded', 'Order refunded and stock restored.');
        this.closeOrderDrawer();
        this.loadOrders();
      },
      error: (err) => this._notifecationsService.showError('Error', err?.error?.message || 'Refund failed.'),
    });
  }
}
