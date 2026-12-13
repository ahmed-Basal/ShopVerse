import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { API_ENDPOINTS } from '../apiRoot/baseUrl';
import { ProductModel } from '../models/products/product.model';
import { ProductListResponseModel } from '../models/products/product-list-response.model';
import { ProductDetailsResponseModel } from '../models/products/product-details-response.model';
import { ProductCouponResponseModel } from '../models/products/product-coupon-response.model';
import { ProductAdminResponseModel } from '../models/products/product-admin-response.model';

@Injectable({
  providedIn: 'root',
})
export class ProductsService {
  constructor(private _httpClient: HttpClient) {}

  mapProductToFrontend(prod: any): ProductModel {
    const categoryName = prod.category && typeof prod.category === 'object' && prod.category.name
      ? prod.category.name
      : prod.category
      ? prod.category.toString()
      : 'general';

    const brandName = prod.brand && typeof prod.brand === 'object' && prod.brand.name
      ? prod.brand.name
      : prod.brand
      ? prod.brand.toString()
      : 'Generic';

    return {
      id: prod._id || prod.id,
      title: prod.title,
      price: prod.price,
      priceAfterDiscount: prod.priceAfterDiscount ?? null,
      description: prod.description || '',
      imageCover: prod.imageCover || '',
      images: Array.isArray(prod.images) && prod.images.length > 0 ? prod.images : [prod.imageCover || ''],
      brand: brandName,
      brandId: prod.brandId || prod.brandObj?.id || null,
      brandObj: prod.brandObj || null,
      model: prod.slug || 'standard',
      color: prod.colors && prod.colors.length > 0 ? prod.colors[0] : 'Default',
      colors: Array.isArray(prod.colors) ? prod.colors : [],
      category: categoryName.toLowerCase(),
      categoryName: prod.categoryName || categoryName,
      categoryId: prod.categoryId || prod.categoryObj?.id || null,
      categoryObj: prod.categoryObj || null,
      subCategory: prod.subCategory || null,
      subCategoryId: prod.subCategoryId || prod.subCategoryObj?.id || null,
      subCategoryObj: prod.subCategoryObj || null,
      discount:
        prod.priceAfterDiscount && prod.priceAfterDiscount < prod.price
          ? Math.round(((prod.price - prod.priceAfterDiscount) / prod.price) * 100)
          : 0,
      quantity: prod.quantity ?? 0,
      sold: prod.sold ?? 0,
      popular: (prod.sold || 0) > 25,
      isAddedToCart: false,
      ratingsAverage: prod.ratingsAverage ?? 0,
      ratingsQuantity: prod.ratingsQuantity ?? 0,
      variants: Array.isArray(prod.variants) ? prod.variants : [],
      _id: prod._id || prod.id,
    };
  }

  getProducts(queryParams: {
    keyword?: string;
    sort?: string;
    page?: number;
    limit?: number;
    categoryId?: string;
    brandId?: string;
    subCategoryId?: string;
    minPrice?: number | null;
    maxPrice?: number | null;
    minRating?: number | null;
    inStock?: boolean;
  }): Observable<ProductListResponseModel> {
    let params = new HttpParams();
    if (queryParams.keyword) params = params.set('keyword', queryParams.keyword);
    if (queryParams.sort) params = params.set('sort', queryParams.sort);
    if (queryParams.page) params = params.set('page', queryParams.page.toString());
    if (queryParams.limit) params = params.set('limit', queryParams.limit.toString());
    if (queryParams.categoryId) params = params.set('categoryId', queryParams.categoryId);
    if (queryParams.brandId) params = params.set('brandId', queryParams.brandId);
    if (queryParams.subCategoryId) params = params.set('subCategoryId', queryParams.subCategoryId);
    if (queryParams.minPrice != null) params = params.set('minPrice', queryParams.minPrice.toString());
    if (queryParams.maxPrice != null) params = params.set('maxPrice', queryParams.maxPrice.toString());
    if (queryParams.minRating != null) params = params.set('minRating', queryParams.minRating.toString());
    if (queryParams.inStock) params = params.set('inStock', 'true');

    return this._httpClient.get<any>(API_ENDPOINTS.PRODUCTS, { params }).pipe(
      map((res) => ({
        ...res,
        products: (res.data || []).map((p: any) => this.mapProductToFrontend(p)),
        data: res.data || [],
      }))
    );
  }

  getDetails(id: string): Observable<ProductDetailsResponseModel> {
    return this._httpClient.get<any>(`${API_ENDPOINTS.PRODUCTS}/${id}`).pipe(
      map((res) => ({
        ...res,
        data: {
          ...res.data,
          product: this.mapProductToFrontend(res.data.product ?? res.data),
        },
      }))
    );
  }

  getRelatedProducts(id: string): Observable<{ data: ProductModel[] }> {
    return this._httpClient.get<any>(`${API_ENDPOINTS.PRODUCTS}/${id}/related`).pipe(
      map((res) => ({
        data: (res.data || []).map((p: any) => this.mapProductToFrontend(p)),
      }))
    );
  }

  applyProductCoupon(productId: string, couponCode: string): Observable<ProductCouponResponseModel> {
    return this._httpClient.post<ProductCouponResponseModel>(
      `${API_ENDPOINTS.PRODUCTS}/${productId}/apply-coupon`,
      { couponCode }
    );
  }

  getAllProductsAdmin(page: number = 1, limit: number = 25, keyword?: string): Observable<ProductListResponseModel> {
    let params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    if (keyword) params = params.set('keyword', keyword);
    return this._httpClient.get<any>(API_ENDPOINTS.ADMIN_PRODUCTS, { params }).pipe(
      map((res) => ({
        ...res,
        products: (res.data || []).map((p: any) => this.mapProductToFrontend(p)),
        data: res.data || [],
      }))
    );
  }

  createProduct(productData: FormData): Observable<ProductAdminResponseModel> {
    return this._httpClient.post<ProductAdminResponseModel>(API_ENDPOINTS.ADMIN_PRODUCTS, productData);
  }

  updateProduct(id: string, productData: FormData): Observable<ProductAdminResponseModel> {
    return this._httpClient.put<ProductAdminResponseModel>(
      `${API_ENDPOINTS.ADMIN_PRODUCTS}/${id}`,
      productData
    );
  }

  deleteProduct(id: string): Observable<void> {
    return this._httpClient.delete<void>(`${API_ENDPOINTS.ADMIN_PRODUCTS}/${id}`);
  }
}
