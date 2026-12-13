import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ReviewsService } from '../../core/service/reviews.service';
import { NotifecationsService } from '../../core/service/notifecations.service';

@Component({
  selector: 'app-reviews-management',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-display font-bold text-ink m-0">Reviews Moderation</h1>
          <p class="text-xs text-ink-secondary mt-1">Monitor customer feedback, verified purchases, and remove abusive reviews.</p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <input type="search" [(ngModel)]="keyword" (keyup.enter)="loadReviews()" placeholder="Search review text, customer, or product..."
          class="px-3.5 py-2 rounded-xl bg-surface border border-line-strong text-xs text-ink w-full sm:w-72" />
        <select [(ngModel)]="minRating" (change)="loadReviews()" class="px-3 py-2 rounded-xl bg-surface border border-line-strong text-xs text-ink">
          <option [ngValue]="null">All Ratings</option>
          <option [ngValue]="5">5 Stars</option>
          <option [ngValue]="4">4+ Stars</option>
          <option [ngValue]="3">3+ Stars</option>
        </select>
        <button type="button" (click)="loadReviews()" class="px-3.5 py-2 rounded-xl bg-elevated border border-line-strong text-xs font-semibold text-ink cursor-pointer">
          Filter
        </button>
      </div>

      <div class="rounded-2xl bg-surface border border-line shadow-card overflow-hidden">
        @if (loading) {
          <div class="py-16 text-center"><i class="pi pi-spin pi-spinner text-3xl text-brand"></i></div>
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="bg-elevated text-ink-secondary uppercase border-b border-line">
                <tr>
                  <th class="px-4 py-3.5">Product</th>
                  <th class="px-4 py-3.5">Customer</th>
                  <th class="px-4 py-3.5">Rating</th>
                  <th class="px-4 py-3.5">Comment</th>
                  <th class="px-4 py-3.5">Date</th>
                  <th class="px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-line">
                @for (rev of reviews; track (rev.id || rev._id)) {
                  <tr class="hover:bg-elevated/40">
                    <td class="px-4 py-3">
                      <a [routerLink]="['/details', rev.productId]" class="font-semibold text-brand hover:underline">
                        {{ rev.product?.title || rev.productId }}
                      </a>
                    </td>
                    <td class="px-4 py-3">
                      <div class="font-semibold text-ink">{{ rev.user?.name || 'User' }}</div>
                      @if (rev.isVerifiedPurchase) {
                        <span class="text-[10px] font-bold text-brand">Verified Purchase</span>
                      }
                    </td>
                    <td class="px-4 py-3 font-bold text-amber-500 whitespace-nowrap">{{ rev.ratings }} ★</td>
                    <td class="px-4 py-3 text-ink-secondary max-w-xs truncate">{{ rev.title }}</td>
                    <td class="px-4 py-3 text-ink-muted">{{ rev.createdAt | date:'mediumDate' }}</td>
                    <td class="px-4 py-3 text-right">
                      <button type="button" (click)="deleteReview(rev.id || rev._id)" class="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-700 hover:bg-rose-700 hover:text-white text-xs font-semibold cursor-pointer">
                        Delete
                      </button>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="px-4 py-10 text-center text-ink-muted">No reviews found.</td></tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>
    </div>
  `,
})
export class ReviewsManagementComponent implements OnInit {
  reviews: any[] = [];
  loading = false;
  keyword = '';
  minRating: number | null = null;

  constructor(private _reviews: ReviewsService, private _toast: NotifecationsService) {}

  ngOnInit(): void {
    this.loadReviews();
  }

  loadReviews(): void {
    this.loading = true;
    this._reviews
      .getAllReviews({
        limit: 100,
        keyword: this.keyword.trim() || undefined,
        minRating: this.minRating ?? undefined,
      })
      .subscribe({
        next: (res) => {
          this.reviews = res?.data || [];
          this.loading = false;
        },
        error: () => {
          this._toast.showError('Error', 'Failed to load reviews');
          this.loading = false;
        },
      });
  }

  deleteReview(id: string): void {
    if (!confirm('Remove this customer review?')) return;
    this._reviews.deleteReview(id).subscribe({
      next: () => {
        this._toast.showSuccess('Deleted', 'Review removed and product rating updated.');
        this.loadReviews();
      },
      error: (err) => this._toast.showError('Error', err?.error?.message || 'Failed to delete review.'),
    });
  }
}
