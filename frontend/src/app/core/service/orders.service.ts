import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_ENDPOINTS } from '../apiRoot/baseUrl';
import { OrderListResponseModel } from '../models/orders/order-list-response.model';
import { OrderResponseModel } from '../models/orders/order-response.model';

@Injectable({
  providedIn: 'root',
})
export class OrdersService {
  constructor(private _http: HttpClient) {}

  getOrders(filters?: { stripeSessionId?: string; status?: string; page?: number; limit?: number }): Observable<OrderListResponseModel> {
    let params = new HttpParams();
    if (filters?.stripeSessionId) params = params.set('stripeSessionId', filters.stripeSessionId);
    if (filters?.status) params = params.set('status', filters.status);
    if (filters?.page) params = params.set('page', String(filters.page));
    if (filters?.limit) params = params.set('limit', String(filters.limit));
    return this._http.get<OrderListResponseModel>(API_ENDPOINTS.ORDERS, { params });
  }

  getOrder(orderId: string): Observable<OrderResponseModel> {
    return this._http.get<OrderResponseModel>(`${API_ENDPOINTS.ORDERS}/${orderId}`);
  }

  createCashOrder(cartId: string, shippingAddress: any): Observable<any> {
    return this._http.post<any>(`${API_ENDPOINTS.ORDERS}/${cartId}`, { shippingAddress });
  }

  createCheckoutSession(cartId: string, shippingAddress: any): Observable<any> {
    return this._http.post<any>(`${API_ENDPOINTS.ORDERS}/checkout-session/${cartId}`, {
      shippingAddress,
    });
  }

  cancelOrder(orderId: string, reason?: string): Observable<any> {
    return this._http.put<any>(`${API_ENDPOINTS.ORDERS}/${orderId}/cancel`, { reason });
  }

  updateOrderStatus(
    orderId: string,
    payload: { status: string; carrier?: string; trackingNumber?: string; reason?: string }
  ): Observable<any> {
    return this._http.put<any>(`${API_ENDPOINTS.ORDERS}/${orderId}/status`, payload);
  }

  refundOrder(orderId: string): Observable<any> {
    return this._http.post<any>(`${API_ENDPOINTS.ORDERS}/${orderId}/refund`, {});
  }
}
