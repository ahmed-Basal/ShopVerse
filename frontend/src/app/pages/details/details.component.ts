import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { ProductModel, ProductVariantModel } from '../../core/models/products/product.model';
import { CartService } from '../../core/service/cart.service';
import { ReviewsService } from '../../core/service/reviews.service';
import { AuthService } from '../../core/service/auth.service';
import { ReviewModel } from '../../core/models/reviews/review.model';
import { NotifecationsService } from '../../core/service/notifecations.service';
import { WishlistService } from '../../core/service/wishlist.service';
import { ProductsService } from '../../core/service/products.service';
import { SeoService } from '../../core/service/seo.service';
import { ImageUrlPipe } from '../../core/pipes/image-url.pipe';
import { AppCurrencyPipe } from '../../core/pipes/app-currency.pipe';

@Component({
  selector: 'app-details',
  standalone: true,
  imports: [ButtonModule, RouterLink, CommonModule, FormsModule, ReactiveFormsModule, ImageUrlPipe, AppCurrencyPipe],
  templateUrl: './details.component.html',
  styleUrl: './details.component.scss',
})
export class DetailsComponent implements OnInit {
  id: string = '';
  productDetails!: ProductModel;
  relatedProducts: ProductModel[] = [];
  isAddedToCart: boolean = false;
  isLoggedIn: boolean = false;
  currentUserId: string | null = null;
  isInWishlist: boolean = false;

  // Selected state
  selectedImage: string = '';
  selectedColor: string = '';
  selectedVariant: ProductVariantModel | null = null;
  quantity: number = 1;
  activeTab: 'desc' | 'specs' | 'shipping' = 'desc';

  // Reviews list and pagination
  reviewsList: ReviewModel[] = [];
  reviewsPage = 1;
  reviewsLimit = 5;
  hasMoreReviews = true;
  reviewsLoading = false;

  // Review Form + Edit state
  reviewForm!: FormGroup;
  submittingReview = false;
  editingReviewId: string | null = null;
  editReviewTitle = '';
  editReviewRatings = 5;

  // Coupon fields
  couponCode = '';
  couponLoading = false;
  couponError = '';
  appliedCoupon: any = null;

  constructor(
    private _activateRoute: ActivatedRoute,
    private _cartService: CartService,
    private _reviews: ReviewsService,
    private _auth: AuthService,
    private _toast: NotifecationsService,
    private _wishlist: WishlistService,
    private _productsService: ProductsService,
    private _seo: SeoService
  ) {}

  ngOnInit(): void {
    this.isLoggedIn = this._auth.authorized();
    this.currentUserId = this._auth.getCurrentUserId();
    this._auth.currentUser$.subscribe((u) => {
      if (u?.id || u?._id) this.currentUserId = u.id || u._id;
    });

    this._activateRoute.paramMap.subscribe((next: any) => {
      this.id = next.params['id'];
      this.reviewsPage = 1;
      this.reviewsList = [];
      this.quantity = 1;
      this.appliedCoupon = null;
      this.selectedVariant = null;
      this.editingReviewId = null;
      this.displayDetails();
      this.loadProductReviews();
      this.loadRelatedProducts();
      this.checkWishlistState();
    });

    this.initReviewForm();
  }

  loadRelatedProducts(): void {
    if (!this.id) return;
    this._productsService.getRelatedProducts(this.id).subscribe({
      next: (res) => (this.relatedProducts = res?.data || []),
      error: () => (this.relatedProducts = []),
    });
  }

  checkWishlistState(): void {
    if (this._auth.authorized() && this.id) {
      this._wishlist.ensureLoaded();
      this._wishlist.wishlistIds$.subscribe((ids) => {
        this.isInWishlist = ids.has(this.id);
      });
    }
  }

  toggleWishlist(event: Event): void {
    event.stopPropagation();
    if (!this._auth.authorized()) {
      this._toast.showError('Authentication Required', 'Please log in to add items to your favorites.');
      return;
    }
    if (!this.id) return;

    if (this.isInWishlist) {
      this._wishlist.removeFromWishlist(this.id).subscribe({
        next: () => {
          this.isInWishlist = false;
          this._toast.showSuccess('Success', 'Removed from favorites.');
        },
        error: (err) => this._toast.showError('Error', err.error?.message || 'Failed to remove from wishlist.')
      });
    } else {
      this._wishlist.addToWishlist(this.id).subscribe({
        next: () => {
          this.isInWishlist = true;
          this._toast.showSuccess('Success', 'Added to favorites.');
        },
        error: (err) => this._toast.showError('Error', err.error?.message || 'Failed to add to wishlist.')
      });
    }
  }

  initReviewForm(): void {
    this.reviewForm = new FormGroup({
      ratings: new FormControl(5, [Validators.required, Validators.min(1), Validators.max(5)]),
      title: new FormControl('', [Validators.required, Validators.minLength(3)])
    });
  }

  selectImage(img: string): void {
    this.selectedImage = img;
  }

  selectColor(color: string): void {
    this.selectedColor = color;
    if (this.productDetails?.variants?.length) {
      const matching = this.productDetails.variants.find((v) => v.color === color);
      if (matching) this.selectVariant(matching);
    }
  }

  selectVariant(variant: ProductVariantModel): void {
    this.selectedVariant = variant;
    if (variant.color) this.selectedColor = variant.color;
    if (variant.image) this.selectedImage = variant.image;
    if (this.quantity > this.availableStock && this.availableStock > 0) {
      this.quantity = this.availableStock;
    }
  }

  formatVariantLabel(v: ProductVariantModel): string {
    const parts = [v.color, v.size, v.storage].filter((p): p is string => Boolean(p));
    return parts.length > 0 ? parts.join(' · ') : v.sku;
  }

  get availableStock(): number {
    if (this.selectedVariant) return this.selectedVariant.quantity ?? 0;
    return this.productDetails?.quantity ?? 0;
  }

  incrementQty(): void {
    const max = this.availableStock || 0;
    if (this.quantity < max) this.quantity++;
  }

  decrementQty(): void {
    if (this.quantity > 1) this.quantity--;
  }

  setActiveTab(tab: 'desc' | 'specs' | 'shipping'): void {
    this.activeTab = tab;
  }

  private applyLoadedProduct(prod: ProductModel): void {
    this.productDetails = {
      ...prod,
      isAddedToCart: this._cartService.isAddedToCart(prod),
    };
    this.selectedImage = this.productDetails.imageCover || this.productDetails.image || '';
    if (this.productDetails.variants && this.productDetails.variants.length > 0) {
      this.selectedVariant =
        this.productDetails.variants.find((v) => v.quantity > 0) || this.productDetails.variants[0];
      this.selectedColor = this.selectedVariant.color || this.productDetails.colors?.[0] || 'Default';
    } else {
      this.selectedVariant = null;
      this.selectedColor =
        (this.productDetails.colors && this.productDetails.colors[0]) ||
        this.productDetails.color ||
        'Default';
    }
    this._seo.update(
      this.productDetails.title,
      this.productDetails.description?.slice(0, 160),
      this.productDetails.imageCover
    );
  }

  displayDetails(): void {
    this._activateRoute.data.subscribe((data: any) => {
      const prod =
        data.details?.data?.product ||
        data.details?.product ||
        data.details?.data ||
        data.details;

      if (prod && (prod.title || prod.id)) {
        this.applyLoadedProduct(prod);
      } else if (this.id) {
        this._productsService.getDetails(this.id).subscribe({
          next: (res: any) => {
            const fetched = res.data?.product || res.data || res.product || res;
            if (fetched) this.applyLoadedProduct(fetched);
          },
          error: () => {},
        });
      }
    });
  }

  loadProductReviews(append = false): void {
    this.reviewsLoading = true;
    this._reviews.getProductReviews(this.id, this.reviewsPage, this.reviewsLimit).subscribe({
      next: (res) => {
        const fetched = res.data || [];
        this.reviewsList = append ? [...this.reviewsList, ...fetched] : fetched;
        this.hasMoreReviews = fetched.length === this.reviewsLimit;
        this.reviewsLoading = false;
      },
      error: () => {
        this.reviewsLoading = false;
      }
    });
  }

  loadMoreReviews(): void {
    if (this.reviewsLoading || !this.hasMoreReviews) return;
    this.reviewsPage++;
    this.loadProductReviews(true);
  }

  isOwnReview(rev: any): boolean {
    if (!this.currentUserId) return false;
    const revUserId = rev.userId || rev.user?.id || rev.user?._id;
    return Boolean(revUserId && revUserId === this.currentUserId);
  }

  startEditReview(rev: any): void {
    this.editingReviewId = rev.id || rev._id;
    this.editReviewTitle = rev.title || '';
    this.editReviewRatings = Number(rev.ratings || 5);
  }

  cancelEditReview(): void {
    this.editingReviewId = null;
  }

  saveEditedReview(rev: any): void {
    const id = rev.id || rev._id;
    if (!id || this.editReviewTitle.trim().length < 3) return;
    this._reviews.updateReview(id, { title: this.editReviewTitle.trim(), ratings: this.editReviewRatings }).subscribe({
      next: () => {
        this._toast.showSuccess('Updated', 'Your review has been updated.');
        this.editingReviewId = null;
        this.reviewsPage = 1;
        this.loadProductReviews(false);
        this.refreshProductRatings();
      },
      error: (err) => this._toast.showError('Error', err?.error?.message || 'Failed to update review.'),
    });
  }

  deleteOwnReview(rev: any): void {
    const id = rev.id || rev._id;
    if (!id || !confirm('Delete your review?')) return;
    this._reviews.deleteReview(id).subscribe({
      next: () => {
        this._toast.showSuccess('Deleted', 'Review deleted.');
        this.reviewsPage = 1;
        this.loadProductReviews(false);
        this.refreshProductRatings();
      },
      error: (err) => this._toast.showError('Error', err?.error?.message || 'Failed to delete review.'),
    });
  }

  private refreshProductRatings(): void {
    this._productsService.getDetails(this.id).subscribe({
      next: (res: any) => {
        const fetched = res.data?.product || res.data || res.product || res;
        if (fetched && this.productDetails) {
          this.productDetails.ratingsAverage = fetched.ratingsAverage;
          this.productDetails.ratingsQuantity = fetched.ratingsQuantity;
        }
      },
      error: () => {},
    });
  }

  submitReview(): void {
    if (this.reviewForm.invalid) {
      this.reviewForm.markAllAsTouched();
      return;
    }

    this.submittingReview = true;
    const payload = {
      title: this.reviewForm.value.title,
      ratings: Number(this.reviewForm.value.ratings),
      product: this.id
    };

    this._reviews.createReview(payload).subscribe({
      next: () => {
        this._toast.showSuccess('Success', 'Your review has been posted successfully.');
        this.reviewForm.reset({ ratings: 5, title: '' });
        this.reviewsPage = 1;
        this.loadProductReviews(false);
        this.submittingReview = false;
        this.refreshProductRatings();
      },
      error: (err) => {
        this._toast.showError('Error', err.error?.message || 'Failed to post review.');
        this.submittingReview = false;
      }
    });
  }

  get unitPrice(): number {
    if (this.appliedCoupon?.discountedPrice !== undefined) {
      return this.appliedCoupon.discountedPrice;
    }
    if (this.selectedVariant?.price != null) {
      return this.selectedVariant.price;
    }
    if (this.productDetails?.priceAfterDiscount && this.productDetails.priceAfterDiscount < this.productDetails.price) {
      return this.productDetails.priceAfterDiscount;
    }
    return this.productDetails?.price || 0;
  }

  get totalPrice(): number {
    return this.unitPrice * (this.quantity || 1);
  }

  addToCart(product: ProductModel): void {
    if (this.availableStock <= 0) return;
    this._cartService.addToCart(
      product,
      this.selectedColor || 'Default',
      this.quantity || 1,
      this.selectedVariant?.id || null
    );
    if (this._auth.authorized()) {
      this.isAddedToCart = true;
      product.isAddedToCart = true;
    }
  }

  applyCoupon(): void {
    if (!this._auth.authorized()) {
      this._toast.showError('Authentication Required', 'Please log in to apply coupons.');
      return;
    }

    const code = this.couponCode.trim();
    if (!code) {
      this.couponError = 'Please enter a coupon code.';
      return;
    }

    this.couponLoading = true;
    this.couponError = '';
    this.appliedCoupon = null;

    this._productsService.applyProductCoupon(this.id, code).subscribe({
      next: (res) => {
        this.couponLoading = false;
        if (res.status === 'success') {
          this.appliedCoupon = res;
          this._toast.showSuccess('Success', `Coupon applied!`);
        } else {
          this.couponError = 'Failed to apply coupon.';
        }
      },
      error: (err) => {
        this.couponLoading = false;
        this.couponError = err.error?.message || 'Invalid or expired coupon.';
        this._toast.showError('Error', this.couponError);
      }
    });
  }
}
