# Technical Implementation Plan: Storefront UX, Discovery, Variants, i18n/RTL & Dark Mode

- **Feature ID**: `004-storefront-ux-and-discovery`
- **Spec Reference**: `./spec.md`

---

## 1. Constitution Check
- [x] **Article III**: `ProductVariant` stock is decremented/restored atomically alongside base `Product.quantity`.
- [x] **Article V**: Preserves Light Editorial aesthetic, adds accessible Dark Mode tokens, logical RTL CSS, and SSR-friendly dynamic SEO metadata.

---

## 2. Schema Changes (`web api/prisma/schema.prisma`)
1. **`ProductVariant`**:
   - `id String @id @default(cuid())`, `productId String`, `sku String @unique`, `color String?`, `size String?`, `storage String?`, `price Float?`, `quantity Int @default(0)`, `image String?`.
   - Optional `variantId String?` on `CartItem` and `OrderItem`.
2. **`Notification`**:
   - `id String @id @default(cuid())`, `userId String`, `type String`, `title String`, `message String`, `link String?`, `isRead Boolean @default(false)`, `createdAt DateTime @default(now())`, `@@index([userId, isRead, createdAt])`.

---

## 3. Backend Additions (`web api/`)
- **`services/productService.js`**: Add `minRating` (`ratingsAverage: { gte }`) and `inStock=true` (`quantity: { gt: 0 }`) filters to `GET /api/v1/products`; include `variants` in product detail & admin CRUD.
- **`routes/notificationRoute.js` & `services/notificationService.js`**:
  - Add `GET /api/v1/notifications`, `PUT /api/v1/notifications/:id/read`, `PUT /api/v1/notifications/read-all`.
  - Helper `createAndBroadcastNotification({ userId, type, title, message, link })` persists to DB and pushes over SSE.
- **Related Products & Recently Viewed**: Add `GET /api/v1/products/:id/related` (same subcategory/category, top-rated, excluding current ID).

---

## 4. Frontend Implementation Plan (`frontend/`)
- **Catalog Filtering (`pages/products/`, `pages/category-detail/`, `pages/brand-products/`)**:
  - Build reusable `ProductFiltersComponent` (`shared/product-filters/`) supporting Category, Subcategory, Brand, Price min/max, Rating stars, In-Stock toggle, Clear All, synced via `ActivatedRoute.queryParams` and `Router.navigate`.
  - Add pagination bar (`p-paginator` or custom Tailwind pagination) + total count header.
- **Global Search (`components/user-nav/`)**:
  - Debounced (`300ms`) typeahead input querying `GET /api/v1/products?keyword=...&limit=5`, keyboard navigation (`ArrowDown`/`Enter`/`Escape`).
- **Theme Service (`core/service/theme.service.ts`)**:
  - Enable `darkMode: 'class'` in `tailwind.config.js`; define dark CSS custom properties in `styles.scss` (`--color-canvas`, `--color-surface`, `--color-ink`, `--color-brand`); add Sun/Moon toggle in `UserNavComponent` & `AdminLayoutComponent`.
- **i18n & RTL (`@ngx-translate/core` + `core/service/language.service.ts`)**:
  - Create `assets/i18n/en.json` and `assets/i18n/ar.json`; toggle `document.documentElement.dir = 'rtl' | 'ltr'` and `lang`; add Cairo/IBM Plex Sans Arabic font for crisp Arabic typography.
- **SEO Service (`core/service/seo.service.ts`)**:
  - Uses Angular `Title` and `Meta` services; update `index.html` title to `ShopVerse — Modern E-Commerce Storefront`; add route `title` properties in `app.routes.ts` and dynamic OG/product meta on `DetailsComponent`.
- **Static & Error Pages**:
  - `pages/not-found/` (`/404` and wildcard `**`), `pages/static-pages/` (`/faq`, `/shipping`, `/returns`, `/privacy`), and update `UserFooterComponent`.
- **Persistent Notifications**:
  - Update `NotificationService` to load `GET /api/v1/notifications` on connect, merge live SSE events, wire Mark Read / Mark All Read, navigate on click, and add Bell dropdown to `AdminLayoutComponent`.
