import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_ENDPOINTS, baseUrl } from '../apiRoot/baseUrl';
import { ReviewListResponseModel } from '../models/reviews/review-list-response.model';
import { ReviewResponseModel } from '../models/reviews/review-response.model';
import { ReviewRequestModel } from '../models/reviews/review-request.model';

@Injectable({
  providedIn: 'root',
})
export class ReviewsService {
  constructor(private _http: HttpClient) {}

  getProductReviews(productId: string, page: number = 1, limit: number = 5): Observable<ReviewListResponseModel> {
    return this._http.get<ReviewListResponseModel>(
      `${baseUrl}/api/v1/products/${productId}/reviews?page=${page}&limit=${limit}`
    );
  }

  getAllReviews(filters?: { page?: number; limit?: number; keyword?: string; minRating?: number }): Observable<any> {
    let params = new HttpParams();
    if (filters?.page) params = params.set('page', String(filters.page));
    if (filters?.limit) params = params.set('limit', String(filters.limit));
    if (filters?.keyword) params = params.set('keyword', filters.keyword);
    if (filters?.minRating) params = params.set('minRating', String(filters.minRating));
    return this._http.get<any>(API_ENDPOINTS.REVIEWS, { params });
  }

  createReview(review: ReviewRequestModel): Observable<ReviewResponseModel> {
    return this._http.post<ReviewResponseModel>(API_ENDPOINTS.REVIEWS, review);
  }

  updateReview(reviewId: string, payload: { title?: string; ratings?: number }): Observable<ReviewResponseModel> {
    return this._http.put<ReviewResponseModel>(`${API_ENDPOINTS.REVIEWS}/${reviewId}`, payload);
  }

  deleteReview(reviewId: string): Observable<void> {
    return this._http.delete<void>(`${API_ENDPOINTS.REVIEWS}/${reviewId}`);
  }
}
