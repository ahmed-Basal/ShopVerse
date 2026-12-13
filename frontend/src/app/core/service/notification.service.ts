import { HttpClient } from '@angular/common/http';
import { Injectable, OnDestroy, Injector } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { API_ENDPOINTS } from '../apiRoot/baseUrl';
import { NotifecationsService } from './notifecations.service';
import { AuthService } from './auth.service';
import { NotificationModel } from '../models/notification/notification.model';

@Injectable({
  providedIn: 'root',
})
export class NotificationService implements OnDestroy {
  private eventSource: EventSource | null = null;
  notifications$ = new BehaviorSubject<NotificationModel[]>([]);
  unreadCount$ = new BehaviorSubject<number>(0);

  constructor(
    private _http: HttpClient,
    private _toast: NotifecationsService,
    private _injector: Injector
  ) {
    setTimeout(() => {
      const auth = this._injector.get(AuthService);
      auth.isLoggedIn$.subscribe((loggedIn) => {
        if (loggedIn) {
          this.loadPersisted();
          this.connect();
        } else {
          this.disconnect();
        }
      });
    });
  }

  loadPersisted(): void {
    if (typeof window === 'undefined' || !localStorage.getItem('token')) return;
    this._http.get<any>(API_ENDPOINTS.NOTIFICATIONS).subscribe({
      next: (res) => {
        const items: NotificationModel[] = (res?.data || []).map((n: any) => ({
          id: n.id,
          title: n.title || 'ShopVerse Update',
          type: n.type,
          message: n.message,
          link: n.link || '/orders',
          timestamp: new Date(n.createdAt || Date.now()),
          read: Boolean(n.isRead),
        }));
        this.notifications$.next(items);
        this.unreadCount$.next(res?.unreadCount ?? items.filter((i) => !i.read).length);
      },
      error: () => {},
    });
  }

  connect(): void {
    if (this.eventSource || typeof window === 'undefined') return;
    if (!localStorage.getItem('token')) return;

    // Request single-use short-lived SSE ticket (avoids exposing JWT in URL)
    this._http.post<{ ticket: string }>(`${API_ENDPOINTS.NOTIFICATIONS}/ticket`, {}).subscribe({
      next: (res) => {
        if (!res?.ticket || this.eventSource) return;
        const url = `${API_ENDPOINTS.NOTIFICATIONS}/stream?ticket=${encodeURIComponent(res.ticket)}`;
        this.eventSource = new EventSource(url);

        const handleIncoming = (event: MessageEvent) => {
          try {
            const data = JSON.parse(event.data);
            const id = data.id || data.orderId || Date.now().toString();
            const existing = this.notifications$.value;
            if (existing.some((n) => n.id === id)) return;

            this._toast.showSuccess(data.title || 'ShopVerse Update', data.message || 'New update received.');
            const item: NotificationModel = {
              id,
              title: data.title || 'ShopVerse Update',
              type: data.type,
              message: data.message,
              link: data.link || '/orders',
              timestamp: new Date(data.createdAt || Date.now()),
              read: false,
            };
            this.notifications$.next([item, ...existing]);
            this.unreadCount$.next(this.unreadCount$.value + 1);
          } catch {
            // ignore malformed event
          }
        };

        this.eventSource.addEventListener('notification', handleIncoming);
        this.eventSource.addEventListener('order_confirmed', handleIncoming);

        this.eventSource.onerror = () => {
          // Close broken single-use stream cleanly without endless invalid-ticket retries
          if (this.eventSource) {
            this.eventSource.close();
            this.eventSource = null;
          }
        };
      },
      error: () => {},
    });
  }

  disconnect(): void {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    this.notifications$.next([]);
    this.unreadCount$.next(0);
  }

  markAsRead(id: string): void {
    const list = this.notifications$.value.map((n) => (n.id === id ? { ...n, read: true } : n));
    this.notifications$.next(list);
    this.unreadCount$.next(list.filter((n) => !n.read).length);
    this._http.put(`${API_ENDPOINTS.NOTIFICATIONS}/${id}/read`, {}).subscribe({ error: () => {} });
  }

  markAllAsRead(): void {
    const list = this.notifications$.value.map((n) => ({ ...n, read: true }));
    this.notifications$.next(list);
    this.unreadCount$.next(0);
    this._http.put(`${API_ENDPOINTS.NOTIFICATIONS}/read-all`, {}).subscribe({ error: () => {} });
  }

  ngOnDestroy(): void {
    this.disconnect();
  }
}
