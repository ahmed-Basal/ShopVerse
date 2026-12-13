import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { BehaviorSubject, Subscription } from 'rxjs';
import { debounceTime, switchMap, tap } from 'rxjs/operators';
import { PaginatorModule } from 'primeng/paginator';
import { ProductModel } from '../../core/models/products/product.model';
import { CartService } from '../../core/service/cart.service';
import { ProductsService } from '../../core/service/products.service';
import { CategoryService } from '../../core/service/category.service';
import { BrandService } from '../../core/service/brand.service';
import { CardComponent } from '../../shared/card/card/card.component';
import { SearchBarComponent } from '../../shared/search-bar/search-bar.component';
import { SortDropdownComponent, SortOption } from '../../shared/sort-dropdown/sort-dropdown.component';
import { SkeletonLoaderComponent } from '../../shared/skeleton-loader/skeleton-loader.component';
import { TranslatePipe } from '../../core/pipes/t.pipe';

interface FilterState {
  keyword: string;
  sort: string;
  categoryId: string;
  brandId: string;
  minPrice: number | null;
  maxPrice: number | null;
  minRating: number | null;
  inStock: boolean;
  page: number;
  limit: number;
}

@Component({
  selector: 'app-products',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    PaginatorModule,
    CardComponent,
    SearchBarComponent,
    SortDropdownComponent,
    SkeletonLoaderComponent,
    TranslatePipe,
  ],
  templateUrl: './products.component.html',
  styleUrl: './products.component.scss',
})
export class ProductsComponent implements OnInit, OnDestroy {
  allProducts: ProductModel[] = [];
  categories: any[] = [];
  brands: any[] = [];
  totalProducts = 0;
  loading = false;
  error = '';
  mobileFiltersOpen = false;

  // Bound filter fields
  searchKey = '';
  selectedSort = '-createdAt';
  selectedCategoryId = '';
  selectedBrandId = '';
  minPrice: number | null = null;
  maxPrice: number | null = null;
  minRating: number | null = null;
  inStockOnly = false;
  currentPage = 1;
  pageSize = 12;

  private filter$ = new BehaviorSubject<FilterState>({
    keyword: '',
    sort: '-createdAt',
    categoryId: '',
    brandId: '',
    minPrice: null,
    maxPrice: null,
    minRating: null,
    inStock: false,
    page: 1,
    limit: 12,
  });

  private productsSub?: Subscription;
  private routeSub?: Subscription;

  sortOptions: SortOption[] = [
    { label: 'Newest', value: '-createdAt' },
    { label: 'Most Popular', value: 'popular' },
    { label: 'Top Rated', value: '-ratingsAverage' },
    { label: 'Name A-Z', value: 'title' },
    { label: 'Price Low-to-High', value: 'price' },
    { label: 'Price High-to-Low', value: '-price' },
  ];

  constructor(
    private _productsService: ProductsService,
    private _categoriesService: CategoryService,
    private _brandsService: BrandService,
    private _cart: CartService,
    private _route: ActivatedRoute,
    private _router: Router
  ) {}

  ngOnInit(): void {
    this._categoriesService.getCategories().subscribe({
      next: (res: any) => (this.categories = res?.data || []),
      error: () => {},
    });
    this._brandsService.getAllBrands(1, 100).subscribe({
      next: (res: any) => (this.brands = res?.data || []),
      error: () => {},
    });

    this.routeSub = this._route.queryParams.subscribe((params) => {
      this.searchKey = params['keyword'] ?? '';
      this.selectedSort = params['sort'] ?? '-createdAt';
      this.selectedCategoryId = params['categoryId'] ?? '';
      this.selectedBrandId = params['brandId'] ?? '';
      this.minPrice = params['minPrice'] ? Number(params['minPrice']) : null;
      this.maxPrice = params['maxPrice'] ? Number(params['maxPrice']) : null;
      this.minRating = params['minRating'] ? Number(params['minRating']) : null;
      this.inStockOnly = params['inStock'] === 'true';
      this.currentPage = params['page'] ? Math.max(1, Number(params['page'])) : 1;

      this.filter$.next({
        keyword: this.searchKey,
        sort: this.selectedSort,
        categoryId: this.selectedCategoryId,
        brandId: this.selectedBrandId,
        minPrice: this.minPrice,
        maxPrice: this.maxPrice,
        minRating: this.minRating,
        inStock: this.inStockOnly,
        page: this.currentPage,
        limit: this.pageSize,
      });
    });

    this.productsSub = this.filter$
      .pipe(
        debounceTime(180),
        tap(() => {
          this.loading = true;
          this.error = '';
        }),
        switchMap((f) =>
          this._productsService.getProducts({
            keyword: f.keyword.trim() || undefined,
            sort: f.sort,
            categoryId: f.categoryId || undefined,
            brandId: f.brandId || undefined,
            minPrice: f.minPrice,
            maxPrice: f.maxPrice,
            minRating: f.minRating,
            inStock: f.inStock || undefined,
            page: f.page,
            limit: f.limit,
          })
        )
      )
      .subscribe({
        next: (response: any) => {
          this.allProducts = (response.products || []).map((product: ProductModel) => ({
            ...product,
            isAddedToCart: this._cart.isAddedToCart(product) || false,
          }));
          this.totalProducts =
            response.paginationResult?.totalCount ??
            response.paginationResult?.totalResults ??
            this.allProducts.length;
          this.loading = false;
        },
        error: () => {
          this.error = 'Failed to load products. Please try again.';
          this.loading = false;
        },
      });
  }

  ngOnDestroy(): void {
    this.productsSub?.unsubscribe();
    this.routeSub?.unsubscribe();
  }

  onSearch(keyword: string): void {
    this.searchKey = keyword;
    this._updateUrl({ keyword: keyword || null, page: null });
  }

  onSortChange(value: string): void {
    this.selectedSort = value;
    this._updateUrl({ sort: value === '-createdAt' ? null : value, page: null });
  }

  applyFacetFilters(): void {
    this._updateUrl({
      categoryId: this.selectedCategoryId || null,
      brandId: this.selectedBrandId || null,
      minPrice: this.minPrice != null ? String(this.minPrice) : null,
      maxPrice: this.maxPrice != null ? String(this.maxPrice) : null,
      minRating: this.minRating != null ? String(this.minRating) : null,
      inStock: this.inStockOnly ? 'true' : null,
      page: null,
    });
    this.mobileFiltersOpen = false;
  }

  clearAllFilters(): void {
    this.searchKey = '';
    this.selectedSort = '-createdAt';
    this.selectedCategoryId = '';
    this.selectedBrandId = '';
    this.minPrice = null;
    this.maxPrice = null;
    this.minRating = null;
    this.inStockOnly = false;
    this.currentPage = 1;
    this._router.navigate([], { relativeTo: this._route, queryParams: {}, replaceUrl: true });
    this.mobileFiltersOpen = false;
  }

  onPageChange(event: any): void {
    const nextPage = (event.page ?? 0) + 1;
    this.pageSize = event.rows ?? this.pageSize;
    this._updateUrl({ page: nextPage > 1 ? String(nextPage) : null });
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  retry(): void {
    this.filter$.next({ ...this.filter$.value });
  }

  get hasActiveFilters(): boolean {
    return Boolean(
      this.searchKey ||
        this.selectedCategoryId ||
        this.selectedBrandId ||
        this.minPrice != null ||
        this.maxPrice != null ||
        this.minRating != null ||
        this.inStockOnly
    );
  }

  private _updateUrl(changes: Record<string, string | null>): void {
    const current = { ...this._route.snapshot.queryParams };
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === '') delete current[key];
      else current[key] = value;
    }
    this._router.navigate([], {
      relativeTo: this._route,
      queryParams: current,
      replaceUrl: true,
    });
  }
}
