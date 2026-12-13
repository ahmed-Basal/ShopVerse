# Task Breakdown: Storefront UX, Discovery, Variants, i18n/RTL & Dark Mode

- **Feature ID**: `004-storefront-ux-and-discovery`
- **Plan Reference**: `./plan.md`

---

## Phase 1 â€” Discovery, Search & Pagination
- [x] **T001** Add `minRating`, `inStock`, and `GET /api/v1/products/:id/related` support to backend product service (`web api/services/productService.js`, `web api/routes/productRoute.js`)
- [x] **T002** Build reusable `ProductFiltersComponent` and wire faceted filters + URL query sync + pagination onto `/products` (`frontend/src/app/shared/product-filters/`, `frontend/src/app/pages/products/`)
- [x] **T003** Add search, sort, and pagination to `CategoryDetailComponent` (`/categories/:id`) and `BrandProductsComponent` (`/brands/:id`) (`frontend/src/app/pages/category-detail/`, `frontend/src/app/pages/brand-products/`)
- [x] **T004** Add debounced global search bar with live autocomplete dropdown to `UserNavComponent` (`frontend/src/app/components/user-nav/`)
- [x] **T005** Add "Related Products" carousel section to `DetailsComponent` (`frontend/src/app/pages/details/`)

## Phase 2 â€” Product Variants (SKUs)
- [x] **T006** Add `ProductVariant` model + optional `variantId` on `CartItem`/`OrderItem` in Prisma schema and update cart/order stock logic (`web api/prisma/schema.prisma`, `web api/services/productService.js`, `web api/services/cartService.js`, `web api/services/orderService.js`)
- [x] **T007** Build variant selector UI (Color/Size/Storage) in `DetailsComponent` and variant editor section in `ProductsManagementComponent` (`frontend/src/app/pages/details/`, `frontend/src/app/pages/products-management/`)

## Phase 3 â€” Persistent Notifications
- [x] **T008** Add `Notification` Prisma model and CRUD endpoints (`GET /notifications`, `PUT /:id/read`, `PUT /read-all`) with unified DB+SSE helper (`web api/prisma/schema.prisma`, `web api/services/notificationService.js`, `web api/routes/notificationRoute.js`)
- [x] **T009** Upgrade `NotificationService` to hydrate persisted notifications, mark read, navigate on click, and mount notification bell in `AdminLayoutComponent` (`frontend/src/app/core/service/notification.service.ts`, `frontend/src/app/components/user-nav/`, `frontend/src/app/layouts/admin-layout/`)

## Phase 4 â€” Dark Mode, Arabic i18n/RTL, SEO & Static Pages
- [x] **T010** [P] Configure CSS variable semantic tokens + `darkMode: 'class'` in `tailwind.config.js`/`styles.scss` and build `ThemeService` toggle in storefront & admin navbars (`frontend/tailwind.config.js`, `frontend/src/styles.scss`, `frontend/src/app/core/service/theme.service.ts`)
- [x] **T011** [P] Integrate `@ngx-translate/core`, create `en.json` & `ar.json` translations, build `LanguageService` with `dir="rtl"` switching, and audit logical spacing classes (`frontend/src/assets/i18n/`, `frontend/src/app/core/service/language.service.ts`)
- [x] **T012** [P] Create `NotFoundComponent` (`**`), `FaqComponent`, `ShippingInfoComponent`, `ReturnsPolicyComponent`, `PrivacyPolicyComponent`, and update `UserFooterComponent` contact info (`frontend/src/app/pages/`, `frontend/src/app/components/user-footer/`, `frontend/src/app/app.routes.ts`)
- [x] **T013** [P] Create `SeoService`, update `src/index.html` title, add route `title` metadata in `app.routes.ts`, and inject dynamic Open Graph meta tags on `DetailsComponent` (`frontend/src/index.html`, `frontend/src/app/core/service/seo.service.ts`, `frontend/src/app/app.routes.ts`)

## Phase 5 â€” Verification
- [x] **T014** Verify SSR rendering (`npm run build` + `serve:ssr:Ecommerce`) for SEO meta tags, 404 route, and zero hydration warnings.
- [x] **T015** Add Playwright E2E coverage for `/products` filters + pagination, dark mode toggle, Arabic RTL layout (zero horizontal overflow), and `/404` page (`frontend/e2e/full-site.spec.ts`).
