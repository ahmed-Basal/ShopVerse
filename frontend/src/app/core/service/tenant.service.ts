import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { API_ENDPOINTS } from '../apiRoot/baseUrl';

@Injectable({
  providedIn: 'root',
})
export class TenantService {
  activeSlug$ = new BehaviorSubject<string>(this.getActiveSlug());
  currentTenant$ = new BehaviorSubject<any>(null);

  constructor(private http: HttpClient) {}

  getActiveSlug(): string {
    if (typeof window === 'undefined') return 'shopverse';
    return localStorage.getItem('activeTenantSlug') || 'shopverse';
  }

  setActiveSlug(slug: string, tenantRole?: string): void {
    const clean = (slug || 'shopverse').trim().toLowerCase();
    if (typeof window !== 'undefined') {
      localStorage.setItem('activeTenantSlug', clean);
      if (tenantRole !== undefined) {
        localStorage.setItem('tenantRole', tenantRole);
      }
    }
    this.activeSlug$.next(clean);
  }

  listPublicStores(): Observable<any> {
    return this.http.get<any>(`${API_ENDPOINTS.TENANTS}/public`);
  }

  getCurrentStore(): Observable<any> {
    return this.http.get<any>(`${API_ENDPOINTS.TENANTS}/current`).pipe(
      tap((res) => {
        if (res?.data) this.currentTenant$.next(res.data);
      })
    );
  }

  listMyTenants(): Observable<any> {
    return this.http.get<any>(`${API_ENDPOINTS.TENANTS}/mine`);
  }

  createStore(payload: {
    name: string;
    slug?: string;
    tagline?: string;
    description?: string;
    primaryColor?: string;
    planCode?: string;
  }): Observable<any> {
    return this.http.post<any>(API_ENDPOINTS.TENANTS, payload).pipe(
      tap((res) => {
        if (res?.token && typeof window !== 'undefined') {
          localStorage.setItem('token', res.token);
        }
        if (res?.data?.slug) {
          this.setActiveSlug(res.data.slug, res.role || 'owner');
          this.currentTenant$.next(res.data);
        }
      })
    );
  }

  switchStoreAuthenticated(slug: string): Observable<any> {
    return this.http.post<any>(`${API_ENDPOINTS.TENANTS}/switch`, { slug }).pipe(
      tap((res) => {
        if (res?.token && typeof window !== 'undefined') {
          localStorage.setItem('token', res.token);
        }
        if (res?.data?.slug) {
          this.setActiveSlug(res.data.slug, res.role || 'customer');
          this.currentTenant$.next(res.data);
        }
      })
    );
  }

  // ── Billing (Dual Stripe SaaS Subscriptions) ──
  listPlans(): Observable<any> {
    return this.http.get<any>(`${API_ENDPOINTS.BILLING}/plans`);
  }

  getBillingSummary(): Observable<any> {
    return this.http.get<any>(`${API_ENDPOINTS.BILLING}/summary`);
  }

  checkoutSubscription(planCode: string, interval: 'monthly' | 'yearly' = 'monthly'): Observable<any> {
    return this.http.post<any>(`${API_ENDPOINTS.BILLING}/checkout`, { planCode, interval });
  }

  openBillingPortal(): Observable<any> {
    return this.http.post<any>(`${API_ENDPOINTS.BILLING}/portal`, {});
  }

  cancelSubscription(): Observable<any> {
    return this.http.post<any>(`${API_ENDPOINTS.BILLING}/cancel`, {});
  }

  // ── B2B Organization Workspaces ──
  listOrganizations(): Observable<any> {
    return this.http.get<any>(API_ENDPOINTS.ORGANIZATIONS);
  }

  listMyOrganizations(): Observable<any> {
    return this.http.get<any>(`${API_ENDPOINTS.ORGANIZATIONS}/mine`);
  }

  createOrganization(payload: {
    name: string;
    slug?: string;
    taxId?: string;
    billingEmail?: string;
    monthlyBudget?: number;
    approvalThreshold?: number;
  }): Observable<any> {
    return this.http.post<any>(API_ENDPOINTS.ORGANIZATIONS, payload);
  }

  getOrganization(orgId: string): Observable<any> {
    return this.http.get<any>(`${API_ENDPOINTS.ORGANIZATIONS}/${orgId}`);
  }

  addOrgMember(
    orgId: string,
    payload: { email: string; role: string; spendingLimit?: number | null }
  ): Observable<any> {
    return this.http.post<any>(`${API_ENDPOINTS.ORGANIZATIONS}/${orgId}/members`, payload);
  }

  updateOrgBudget(
    orgId: string,
    payload: { monthlyBudget?: number; approvalThreshold?: number }
  ): Observable<any> {
    return this.http.patch<any>(`${API_ENDPOINTS.ORGANIZATIONS}/${orgId}/budget`, payload);
  }

  decideOrgOrder(orgId: string, orderId: string, decision: 'approved' | 'rejected'): Observable<any> {
    return this.http.post<any>(
      `${API_ENDPOINTS.ORGANIZATIONS}/${orgId}/orders/${orderId}/decision`,
      { decision }
    );
  }
}
