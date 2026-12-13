import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_ENDPOINTS } from '../apiRoot/baseUrl';

export interface ApiKeyPermission {
  route: string;
  methods: string[];
}

export interface ApiKeyModel {
  id: string;
  name: string;
  keyPrefix: string;
  maskedKey: string;
  key?: string; // returned ONCE on creation
  isActive: boolean;
  expiresAt?: string | null;
  lastUsedAt?: string | null;
  permissions: ApiKeyPermission[];
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class ApiKeysService {
  constructor(private _http: HttpClient) {}

  list(): Observable<{ results: number; data: ApiKeyModel[] }> {
    return this._http.get<{ results: number; data: ApiKeyModel[] }>(API_ENDPOINTS.API_KEYS);
  }

  create(payload: {
    name: string;
    expiresAt?: string;
    permissions: ApiKeyPermission[];
  }): Observable<{ data: ApiKeyModel; message?: string }> {
    return this._http.post<{ data: ApiKeyModel; message?: string }>(API_ENDPOINTS.API_KEYS, payload);
  }

  revoke(id: string): Observable<void> {
    return this._http.delete<void>(`${API_ENDPOINTS.API_KEYS}/${id}`);
  }
}
