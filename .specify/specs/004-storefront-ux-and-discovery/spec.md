# Feature Specification: Storefront UX, Discovery, Variants, i18n/RTL & Dark Mode

- **Feature ID**: `004-storefront-ux-and-discovery`
- **Priority**: `P2 (Medium — Market-Ready Storefront Features)`
- **Status**: `Planned`
- **Owner / Area**: `Full-Stack (Storefront Experience)`

---

## 1. Problem Statement & Goals

While ShopVerse has an attractive Light Editorial design, key modern e-commerce discovery and experience features are missing:
- `/products` has **no filter sidebar** (category, subcategory, brand, price range, rating, in-stock) and **no pagination** even though the backend already supports most of those query params.
- `/categories/:id` and `/brands/:id` have no sort, search, or pagination (hardcoded `limit=50`).
- There is **no global header search bar** (with instant autocomplete suggestions).
- Products only have a flat `colors: string[]` with no **SKU-level Variants** (size, storage, per-variant stock & price).
- There is **no Dark Mode**, **no Arabic localization / RTL support**, **no dedicated 404 Not Found page**, **no static help/legal pages** (`/faq`, `/shipping`, `/returns`, `/privacy` — currently broken footer links), and **no dynamic SSR `<title>` / SEO meta tags** (`index.html` still says `<title>Ecommerce</title>`).
- Notifications are **ephemeral** (lost on page refresh, missing Admin notification bell, click does nothing).

---

## 2. User Stories & Acceptance Scenarios

### US-1: Faceted Catalog Discovery, Pagination & Global Search
- **As a** Shopper, **I want** to filter products by category, subcategory, brand, price range, minimum rating, and availability with URL-synced pagination and a global navbar search bar, **so that** I can find products effortlessly and share filtered links.
- **Acceptance Criteria**:
  1. `/products` renders a responsive filter sidebar (drawer on mobile) synced with URL query params (`?categoryId=&brandId=&minPrice=&maxPrice=&minRating=&inStock=true&sort=&page=`) and a paginator showing total count.
  2. `/categories/:id` and `/brands/:id` add search, sort, and pagination.
  3. `UserNavComponent` includes a debounced global search bar with instant dropdown results and Enter-to-search navigation to `/products?keyword=...`.

### US-2: Product Variants / SKUs (Color, Size, Storage)
- **As a** Store Manager & Shopper, **I want** products to support SKU-level variants with independent stock and optional price adjustments, **so that** clothing sizes or electronics storage tiers are tracked accurately.
- **Acceptance Criteria**:
  1. Optional `ProductVariant` records (`sku`, `color`, `size`, `storage`, `price`, `quantity`, `image`) can be defined per product; products without variants fall back seamlessly to base `Product.quantity` / `price`.
  2. `/details/:id` dynamically updates price, stock availability, and selected image when switching variants, and adds `variantId` to Cart/Order.

### US-3: Dark Mode & Arabic Localization (i18n + RTL)
- **As a** Bilingual / Night-time Shopper, **I want** to toggle between Light/Dark themes and English (LTR) / Arabic (RTL), **so that** ShopVerse feels native to my preferences.
- **Acceptance Criteria**:
  1. Theme toggle persists preference (`light | dark | system`), sets `class="dark"` on `<html>`, and switches semantic CSS variables (`canvas`, `surface`, `ink`, `brand`) with WCAG AA contrast.
  2. Language toggle (`EN | AR`) loads translated UI strings (`en.json` / `ar.json`), switches `<html lang="ar" dir="rtl">`, and uses Tailwind logical properties (`ms-`, `me-`, `ps-`, `pe-`, `text-start`).

### US-4: Persistent Notifications Center (Customer & Admin)
- **As a** Customer & Admin, **I want** notifications persisted in PostgreSQL with unread counts, mark-as-read, and click-to-navigate, **so that** I never miss an order update after reloading the page.
- **Acceptance Criteria**:
  1. `GET /api/v1/notifications`, `PUT /api/v1/notifications/:id/read`, `PUT /api/v1/notifications/read-all` back the bell dropdown in BOTH `UserNavComponent` and `AdminLayoutComponent`.
  2. New orders (COD & Card), status changes (`shipped`, `delivered`, `cancelled`, `refunded`), and low-stock alerts (for Admins) create DB rows AND push live over SSE.

### US-5: SEO, 404 Page & Support/Legal Pages
- **As a** Visitor arriving from search engines or clicking footer links, **I want** accurate page titles, Open Graph meta tags, working Help/Legal pages, and a helpful 404 page.
- **Acceptance Criteria**:
  1. Every route defines an Angular `title` (e.g., `ShopVerse — Products`, dynamic product title + description/OG tags on `/details/:id`).
  2. Working pages exist for `/faq`, `/shipping`, `/returns`, `/privacy`, and `/404` (wildcard `**` renders `NotFoundComponent` instead of silently redirecting to `/home`).
  3. `UserFooterComponent` replaces placeholder email/phone with configurable store contact details.
