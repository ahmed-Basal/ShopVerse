import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

interface PageSection {
  heading: string;
  body: string;
}

const CONTENT_MAP: Record<string, { badge: string; title: string; subtitle: string; sections: PageSection[] }> = {
  faq: {
    badge: 'Help Center',
    title: 'Frequently Asked Questions',
    subtitle: 'Answers to the most common questions about ShopVerse orders, payments, and accounts.',
    sections: [
      { heading: 'What payment methods do you accept?', body: 'We support Cash on Delivery (COD) and secure Credit/Debit Card checkout powered by Stripe in USD.' },
      { heading: 'How can I cancel an order?', body: 'You can cancel any order in "Pending" or "Confirmed" status directly from your Orders page. Product inventory is automatically restored.' },
      { heading: 'How do coupon codes work?', body: 'Enter valid coupon codes (such as DISCOUNT10) in your Shopping Cart before checkout. Coupons validate minimum spend, expiry, and per-user limits.' },
    ],
  },
  shipping: {
    badge: 'Delivery',
    title: 'Shipping Information',
    subtitle: 'Transparent rates, free shipping thresholds, and live tracking.',
    sections: [
      { heading: 'Free Standard Shipping', body: 'Orders totaling $100 or more qualify automatically for Free Standard Shipping.' },
      { heading: 'Flat-Rate Shipping', body: 'Orders under $100 ship for a flat $10 rate via tracked couriers (DHL Express, Aramex, or local partners).' },
      { heading: 'Order Tracking', body: 'Once your order ships, you will receive an in-app notification and email with your carrier and tracking number.' },
    ],
  },
  returns: {
    badge: 'Guarantee',
    title: 'Returns & Refunds Policy',
    subtitle: 'Hassle-free 14-day returns on unused items in original packaging.',
    sections: [
      { heading: 'Return Window', body: 'Eligible items may be returned within 14 days of delivery in unused condition with original tags and packaging.' },
      { heading: 'Refund Processing', body: 'Card payments are refunded back to the original Stripe payment method within 5–7 business days after inspection.' },
    ],
  },
  privacy: {
    badge: 'Legal',
    title: 'Privacy Policy',
    subtitle: 'How ShopVerse protects your personal information and credentials.',
    sections: [
      { heading: 'Data Security', body: 'Passwords are salted and hashed with bcrypt; API keys and refresh tokens are stored strictly as SHA-256 hashes.' },
      { heading: 'Account Control', body: 'You can update your personal data, change your password, or deactivate your account anytime from Account Settings.' },
    ],
  },
};

@Component({
  selector: 'app-static-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="py-12 bg-canvas min-h-[75vh]">
      <div class="max-w-3xl mx-auto px-4 space-y-8">
        <div class="space-y-2 border-b border-line pb-6">
          <span class="inline-block px-3 py-1 rounded-full bg-brand-muted text-brand text-xs font-bold uppercase">{{ page.badge }}</span>
          <h1 class="text-3xl font-display font-extrabold text-ink m-0">{{ page.title }}</h1>
          <p class="text-sm text-ink-secondary m-0">{{ page.subtitle }}</p>
        </div>

        <div class="space-y-4">
          @for (sec of page.sections; track sec.heading) {
            <div class="p-5 rounded-2xl bg-surface border border-line shadow-card space-y-1.5">
              <h2 class="text-base font-bold text-ink m-0">{{ sec.heading }}</h2>
              <p class="text-sm text-ink-secondary leading-relaxed m-0">{{ sec.body }}</p>
            </div>
          }
        </div>

        <div class="pt-4">
          <a routerLink="/products" class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-bold">
            Explore Products
          </a>
        </div>
      </div>
    </section>
  `,
})
export class StaticPageComponent implements OnInit {
  page = CONTENT_MAP['faq'];

  constructor(private _route: ActivatedRoute) {}

  ngOnInit(): void {
    const key = this._route.snapshot.data['pageKey'] || 'faq';
    this.page = CONTENT_MAP[key] || CONTENT_MAP['faq'];
  }
}
