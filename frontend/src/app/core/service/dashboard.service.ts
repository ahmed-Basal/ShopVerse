import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_ENDPOINTS } from '../apiRoot/baseUrl';
import { DashboardStatsResponseModel } from '../models/dashboard/dashboard-stats-response.model';
import { DashboardUsersResponseModel } from '../models/dashboard/dashboard-users-response.model';
import { OrderListResponseModel } from '../models/orders/order-list-response.model';
import { OrderResponseModel } from '../models/orders/order-response.model';

@Injectable({
  providedIn: 'root',
})
export class DashboardService {
  constructor(private _http: HttpClient) {}

  getStats(): Observable<DashboardStatsResponseModel> {
    return this._http.get<DashboardStatsResponseModel>(API_ENDPOINTS.STATS);
  }

  getAnalytics(range: string = '30d'): Observable<any> {
    return this._http.get<any>(`${API_ENDPOINTS.ANALYTICS}?range=${range}`);
  }

  exportCsv(type: 'orders' | 'products'): Observable<Blob> {
    return this._http.get(`${API_ENDPOINTS.EXPORT}/${type}`, { responseType: 'blob' });
  }

  getAuditLogs(page: number = 1, limit: number = 30): Observable<any> {
    return this._http.get<any>(`${API_ENDPOINTS.AUDIT_LOGS}?page=${page}&limit=${limit}`);
  }

  getUsers(page: number = 1, limit: number = 25, keyword?: string, role?: string): Observable<DashboardUsersResponseModel> {
    let params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    if (keyword) params = params.set('keyword', keyword);
    if (role) params = params.set('role', role);
    return this._http.get<DashboardUsersResponseModel>(API_ENDPOINTS.USERS, { params });
  }

  createUser(payload: any): Observable<any> {
    return this._http.post<any>(API_ENDPOINTS.USERS, payload);
  }

  updateUser(id: string, payload: any): Observable<any> {
    return this._http.put<any>(`${API_ENDPOINTS.USERS}/${id}`, payload);
  }

  changeUserPassword(id: string, payload: { password: string; passwordConfirm?: string }): Observable<any> {
    return this._http.put<any>(`${API_ENDPOINTS.USERS}/changePassword/${id}`, payload);
  }

  deleteUser(id: string): Observable<void> {
    return this._http.delete<void>(`${API_ENDPOINTS.USERS}/${id}`);
  }

  getOrders(page: number = 1, limit: number = 25, keyword?: string, status?: string): Observable<OrderListResponseModel> {
    let params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    if (keyword) params = params.set('keyword', keyword);
    if (status) params = params.set('status', status);
    return this._http.get<OrderListResponseModel>(API_ENDPOINTS.ORDERS, { params });
  }

  updateOrderToPaid(id: string): Observable<OrderResponseModel> {
    return this._http.put<OrderResponseModel>(`${API_ENDPOINTS.ORDERS}/${id}/pay`, {});
  }

  updateOrderToDelivered(id: string): Observable<OrderResponseModel> {
    return this._http.put<OrderResponseModel>(`${API_ENDPOINTS.ORDERS}/${id}/deliver`, {});
  }

  updateOrderStatus(
    id: string,
    payload: { status: string; carrier?: string; trackingNumber?: string }
  ): Observable<OrderResponseModel> {
    return this._http.put<OrderResponseModel>(`${API_ENDPOINTS.ORDERS}/${id}/status`, payload);
  }

  refundOrder(id: string): Observable<OrderResponseModel> {
    return this._http.post<OrderResponseModel>(`${API_ENDPOINTS.ORDERS}/${id}/refund`, {});
  }
}
