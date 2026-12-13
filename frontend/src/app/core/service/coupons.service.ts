import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_ENDPOINTS } from '../apiRoot/baseUrl';

export interface CouponModel {
  id: string;
  _id?: string;
  name: string;
  expire: string;
  discount: number;
  discountType: 'percentage' | 'fixed';
  maxUses?: number | null;
  usedCount?: number;
  perUserLimit?: number | null;
  minOrderAmount?: number | null;
  maxDiscountAmount?: number | null;
  isActive: boolean;
  createdAt?: string;
}

@Injectable({ providedIn: 'root' })
export class CouponsService {
  constructor(private _http: HttpClient) {}

  getAll(page: number = 1, limit: number = 50): Observable<{ data: CouponModel[]; paginationResult?: any }> {
    return this._http.get<any>(`${API_ENDPOINTS.COUPONS}?page=${page}&limit=${limit}`);
  }

  create(payload: Partial<CouponModel>): Observable<{ data: CouponModel }> {
    return this._http.post<{ data: CouponModel }>(API_ENDPOINTS.COUPONS, payload);
  }

  update(id: string, payload: Partial<CouponModel>): Observable<{ data: CouponModel }> {
    return this._http.put<{ data: CouponModel }>(`${API_ENDPOINTS.COUPONS}/${id}`, payload);
  }

  delete(id: string): Observable<void> {
    return this._http.delete<void>(`${API_ENDPOINTS.COUPONS}/${id}`);
  }
}
