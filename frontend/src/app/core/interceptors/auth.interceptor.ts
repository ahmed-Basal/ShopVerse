import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, catchError, filter, switchMap, take, throwError } from 'rxjs';
import { API_ENDPOINTS, baseUrl } from '../apiRoot/baseUrl';

let isRefreshing = false;
const refreshSubject = new BehaviorSubject<string | null>(null);

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const http = inject(HttpClient);
  const router = inject(Router);

  const isApiRequest = req.url.startsWith(baseUrl);
  let cloned = req;

  if (typeof window !== 'undefined' && isApiRequest) {
    const token = localStorage.getItem('token');
    const tenantSlug = localStorage.getItem('activeTenantSlug') || 'shopverse';
    const headers: Record<string, string> = { 'x-tenant-slug': tenantSlug };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    cloned = req.clone({
      withCredentials: true,
      setHeaders: headers,
    });
  }

  return next(cloned).pipe(
    catchError((err: HttpErrorResponse) => {
      const isAuthEndpoint =
        req.url.includes('/auth/login') ||
        req.url.includes('/auth/signup') ||
        req.url.includes('/auth/refresh') ||
        req.url.includes('/auth/logout');

      if (
        typeof window !== 'undefined' &&
        err.status === 401 &&
        isApiRequest &&
        !isAuthEndpoint &&
        localStorage.getItem('token')
      ) {
        if (!isRefreshing) {
          isRefreshing = true;
          refreshSubject.next(null);

          return http
            .post<any>(API_ENDPOINTS.REFRESH, {}, { withCredentials: true })
            .pipe(
              switchMap((res) => {
                isRefreshing = false;
                const newToken = res?.token;
                if (newToken) {
                  localStorage.setItem('token', newToken);
                  refreshSubject.next(newToken);
                  return next(
                    req.clone({
                      withCredentials: true,
                      setHeaders: { Authorization: `Bearer ${newToken}` },
                    })
                  );
                }
                return throwError(() => err);
              }),
              catchError((refreshErr) => {
                isRefreshing = false;
                localStorage.removeItem('token');
                localStorage.removeItem('username');
                localStorage.removeItem('userRole');
                router.navigate(['/login']);
                return throwError(() => refreshErr);
              })
            );
        }

        return refreshSubject.pipe(
          filter((token) => token !== null),
          take(1),
          switchMap((token) =>
            next(
              req.clone({
                withCredentials: true,
                setHeaders: { Authorization: `Bearer ${token}` },
              })
            )
          )
        );
      }

      return throwError(() => err);
    })
  );
};
