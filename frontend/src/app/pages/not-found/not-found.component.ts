import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="min-h-[70vh] flex items-center justify-center bg-canvas px-4 py-16">
      <div class="max-w-md w-full text-center space-y-5 bg-surface border border-line rounded-3xl p-10 shadow-card">
        <span class="inline-block px-3 py-1 rounded-full bg-brand-muted text-brand text-xs font-bold uppercase tracking-wider">404 Error</span>
        <h1 class="text-4xl font-display font-extrabold text-ink tracking-tight m-0">Page Not Found</h1>
        <p class="text-sm text-ink-secondary leading-relaxed">
          The page you're looking for may have moved or doesn't exist in the ShopVerse catalog.
        </p>
        <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
          <a routerLink="/home" class="px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-bold transition-colors">
            Back to Home
          </a>
          <a routerLink="/products" class="px-5 py-2.5 rounded-xl bg-elevated border border-line-strong text-ink hover:bg-subtle text-xs font-bold transition-colors">
            Browse Catalog
          </a>
        </div>
      </div>
    </section>
  `,
})
export class NotFoundComponent {}
