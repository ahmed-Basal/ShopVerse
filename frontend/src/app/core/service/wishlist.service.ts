import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { API_ENDPOINTS } from '../apiRoot/baseUrl';
import { WishlistResponseModel } from '../models/wishlist/wishlist-response.model';
import { WishlistActionResponseModel } from '../models/wishlist/wishlist-action-response.model';
import { WishlistAddRequestModel } from '../models/wishlist/wishlist-add-request.model';

@Injectable({
  providedIn: 'root',
})
export class WishlistService {
  wishlistIds$ = new BehaviorSubject<Set<string>>(new Set());
  private loaded = false;

  constructor(private _http: HttpClient) {}

  ensureLoaded(): void {
    if (this.loaded || typeof window === 'undefined' || !localStorage.getItem('token')) return;
    this.loaded = true;
    this.getWishlist().subscribe({ error: () => { this.loaded = false; } });
  }

  resetCache(): void {
    this.loaded = false;
    this.wishlistIds$.next(new Set());
  }

  isInWishlist(productId: string): boolean {
    return this.wishlistIds$.value.has(productId);
  }

  getWishlist(): Observable<WishlistResponseModel> {
    return this._http.get<WishlistResponseModel>(API_ENDPOINTS.WISHLIST).pipe(
      tap((res) => {
        const ids = new Set<string>(
          (res?.data || []).map((p: any) => p.id || p._id).filter(Boolean)
        );
        this.wishlistIds$.next(ids);
        this.loaded = true;
      })
    );
  }

  addToWishlist(productId: string): Observable<WishlistActionResponseModel> {
    const body: WishlistAddRequestModel = { productId };
    return this._http.post<WishlistActionResponseModel>(API_ENDPOINTS.WISHLIST, body).pipe(
      tap(() => {
        const next = new Set(this.wishlistIds$.value);
        next.add(productId);
        this.wishlistIds$.next(next);
      })
    );
  }

  removeFromWishlist(productId: string): Observable<WishlistActionResponseModel> {
    return this._http.delete<WishlistActionResponseModel>(`${API_ENDPOINTS.WISHLIST}/${productId}`).pipe(
      tap(() => {
        const next = new Set(this.wishlistIds$.value);
        next.delete(productId);
        this.wishlistIds$.next(next);
      })
    );
  }
}
