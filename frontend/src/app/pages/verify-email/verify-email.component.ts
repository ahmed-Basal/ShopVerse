import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/service/auth.service';

@Component({
  selector: 'app-verify-email',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="min-h-[calc(100vh-4rem)] flex items-center justify-center bg-canvas px-4 py-12">
      <div class="w-full max-w-md bg-surface border border-line rounded-2xl p-8 text-center space-y-4 shadow-sm">
        @if (status === 'loading') {
          <i class="pi pi-spin pi-spinner text-4xl text-brand"></i>
          <h1 class="text-xl font-bold text-ink">Verifying your email...</h1>
        } @else if (status === 'success') {
          <div class="w-14 h-14 rounded-full bg-brand-muted text-brand flex items-center justify-center mx-auto">
            <i class="pi pi-check text-2xl"></i>
          </div>
          <h1 class="text-xl font-bold text-ink">Email Verified!</h1>
          <p class="text-sm text-ink-secondary">Your ShopVerse email address has been verified successfully.</p>
          <a routerLink="/home" class="inline-block px-6 py-2.5 rounded-xl bg-brand text-white text-sm font-semibold">Continue Shopping</a>
        } @else {
          <div class="w-14 h-14 rounded-full bg-rose-500/15 text-rose-700 flex items-center justify-center mx-auto">
            <i class="pi pi-times text-2xl"></i>
          </div>
          <h1 class="text-xl font-bold text-ink">Verification Failed</h1>
          <p class="text-sm text-ink-secondary">{{ message }}</p>
          <a routerLink="/home" class="inline-block px-6 py-2.5 rounded-xl bg-ink text-canvas text-sm font-semibold">Back to Home</a>
        }
      </div>
    </div>
  `,
})
export class VerifyEmailComponent implements OnInit {
  status: 'loading' | 'success' | 'error' = 'loading';
  message = 'This verification link is invalid or has expired.';

  constructor(private _route: ActivatedRoute, private _auth: AuthService) {}

  ngOnInit(): void {
    const token = this._route.snapshot.paramMap.get('token');
    if (!token) {
      this.status = 'error';
      return;
    }
    this._auth.verifyEmail(token).subscribe({
      next: () => (this.status = 'success'),
      error: (err) => {
        this.status = 'error';
        this.message = err?.error?.message || this.message;
      },
    });
  }
}
