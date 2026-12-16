import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, BehaviorSubject } from 'rxjs';
import { tap } from 'rxjs/operators';
import { API_ENDPOINTS, baseUrl } from '../apiRoot/baseUrl';
import { CartService } from './cart.service';
import { UserDataService } from './user-data.service';
import { RegisterRequestModel } from '../models/auth/register-request.model';
import { RegisterResponseModel } from '../models/auth/register-response.model';
import { LoginRequestModel } from '../models/auth/login-request.model';
import { LoginResponseModel } from '../models/auth/login-response.model';
import { ForgotRequestModel } from '../models/auth/forgot-request.model';
import { ForgotResponseModel } from '../models/auth/forgot-response.model';
import { VerifyResetCodeResponseModel } from '../models/auth/verify-reset-code-response.model';
import { ResetPasswordRequestModel } from '../models/auth/reset-password-request.model';
import { ResetPasswordResponseModel } from '../models/auth/reset-password-response.model';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  isLoggedIn$ = new BehaviorSubject<boolean>(this.authorized());
  userRole$ = new BehaviorSubject<string>(this.getUserRole());
  currentUser$ = new BehaviorSubject<any>(null);

  constructor(
    private _httpClient: HttpClient,
    private router: Router,
    private _userData: UserDataService,
    private _cart: CartService
  ) {
    if (this.authorized()) {
      this.refreshUserRole().subscribe({ next: () => {}, error: () => {} });
    }
  }

  refreshUserRole(): Observable<any> {
    return this._httpClient.get<any>(`${baseUrl}/api/v1/users/getMe`).pipe(
      tap((res) => {
        const user = res.data;
        if (user) {
          this.currentUser$.next(user);
          if (typeof window !== 'undefined') {
            if (user.role) localStorage.setItem('userRole', user.role);
            if (user.name) localStorage.setItem('username', user.name);
            if (user.id || user._id) localStorage.setItem('userId', user.id || user._id);
          }
          if (user.name) this._userData.userName.next(user.name);
          if (user.role) this.userRole$.next(user.role);
        }
      })
    );
  }

  saveSession(token: string, username: string, role: string, user?: any): void {
    if (typeof window !== 'undefined') {
      localStorage.setItem('token', token);
      localStorage.setItem('username', username);
      localStorage.setItem('userRole', role);
      if (user?.id || user?._id) localStorage.setItem('userId', user.id || user._id);
    }
    if (user) this.currentUser$.next(user);
    this._userData.userName.next(username);
    this.userRole$.next(role);
    this.isLoggedIn$.next(true);
    this._cart.syncCartCount();
  }

  register(registerData: RegisterRequestModel): Observable<RegisterResponseModel> {
    const body = {
      name: registerData.name,
      email: registerData.email,
      password: registerData.password,
      passwordConfirm: registerData.rePassword,
    };
    return this._httpClient.post<RegisterResponseModel>(API_ENDPOINTS.SIGNUP, body);
  }

  login(loginUser: LoginRequestModel): Observable<LoginResponseModel> {
    return this._httpClient.post<LoginResponseModel>(API_ENDPOINTS.LOGIN, loginUser);
  }

  verifyEmail(token: string): Observable<any> {
    return this._httpClient.get<any>(`${API_ENDPOINTS.VERIFY_EMAIL}/${token}`).pipe(
      tap((res) => {
        if (res?.data) this.currentUser$.next(res.data);
      })
    );
  }

  resendVerificationEmail(): Observable<any> {
    return this._httpClient.post<any>(API_ENDPOINTS.RESEND_VERIFICATION, {});
  }

  updateMyProfile(payload: FormData | { name?: string; email?: string; phone?: string }): Observable<any> {
    return this._httpClient.put<any>(`${API_ENDPOINTS.USERS}/updateMe`, payload).pipe(
      tap((res) => {
        const user = res?.data;
        if (user) {
          this.currentUser$.next(user);
          if (typeof window !== 'undefined' && user.name) {
            localStorage.setItem('username', user.name);
          }
          if (user.name) this._userData.userName.next(user.name);
        }
      })
    );
  }

  changeMyPassword(payload: { currentPassword: string; password: string; passwordConfirm: string }): Observable<any> {
    return this._httpClient.put<any>(`${API_ENDPOINTS.USERS}/changeMyPassword`, payload).pipe(
      tap((res) => {
        if (res?.token && typeof window !== 'undefined') {
          localStorage.setItem('token', res.token);
        }
      })
    );
  }

  deactivateMyAccount(): Observable<void> {
    return this._httpClient.delete<void>(`${API_ENDPOINTS.USERS}/deleteMe`);
  }

  authorized(): boolean {
    return typeof window !== 'undefined' && localStorage.getItem('token') != null;
  }

  getToken(): string | null {
    return typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  }

  getCurrentUserId(): string | null {
    const u = this.currentUser$.value;
    if (u?.id || u?._id) return u.id || u._id;
    return typeof window !== 'undefined' ? localStorage.getItem('userId') : null;
  }

  getUserRole(): string {
    return typeof window !== 'undefined' ? localStorage.getItem('userRole') || 'user' : 'user';
  }

  getTenantRole(): string {
    return typeof window !== 'undefined' ? localStorage.getItem('tenantRole') || '' : '';
  }

  isAdmin(): boolean {
    const role = this.getUserRole();
    const tRole = this.getTenantRole();
    return (
      role === 'admin' ||
      role === 'manager' ||
      tRole === 'owner' ||
      tRole === 'admin' ||
      tRole === 'manager'
    );
  }

  isSuperAdmin(): boolean {
    return this.getUserRole() === 'admin' || this.getTenantRole() === 'owner';
  }

  // Persist password-reset state in sessionStorage so refresh does not break flow
  setResetEmail(email: string) {
    if (typeof window !== 'undefined') sessionStorage.setItem('sv_reset_email', email);
  }

  getResetEmail(): string {
    return typeof window !== 'undefined' ? sessionStorage.getItem('sv_reset_email') || '' : '';
  }

  setVerifiedCode(code: string) {
    if (typeof window !== 'undefined') sessionStorage.setItem('sv_reset_code', code);
  }

  getVerifiedCode(): string {
    return typeof window !== 'undefined' ? sessionStorage.getItem('sv_reset_code') || '' : '';
  }

  requestResetCode(email: string): Observable<ForgotResponseModel> {
    const body: ForgotRequestModel = { email };
    return this._httpClient.post<ForgotResponseModel>(API_ENDPOINTS.FORGOT_PASSWORD, body);
  }

  verifyResetCode(resetCode: string): Observable<VerifyResetCodeResponseModel> {
    const email = this.getResetEmail();
    return this._httpClient.post<VerifyResetCodeResponseModel>(API_ENDPOINTS.VERIFY_RESET_CODE, {
      resetCode,
      ...(email ? { email } : {}),
    });
  }

  resetPassword(email: string, newPassword: string): Observable<ResetPasswordResponseModel> {
    const body: ResetPasswordRequestModel = { email, newPassword };
    return this._httpClient.put<ResetPasswordResponseModel>(API_ENDPOINTS.RESET_PASSWORD, body);
  }

  logout(): void {
    this._httpClient.post(API_ENDPOINTS.LOGOUT, {}).subscribe({ next: () => {}, error: () => {} });
    if (typeof window !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('username');
      localStorage.removeItem('userRole');
      localStorage.removeItem('tenantRole');
      localStorage.removeItem('userId');
      localStorage.removeItem('cartState');
      sessionStorage.removeItem('sv_reset_email');
      sessionStorage.removeItem('sv_reset_code');
    }
    this.currentUser$.next(null);
    this._userData.userName.next('');
    this._cart.resetLocalCartState();
    this.userRole$.next('user');
    this.isLoggedIn$.next(false);
    this.router.navigate(['/login']);
  }
}
