# Platform Specification: ShopVerse Full-Stack E-Commerce Platform

- **Feature ID**: `000-shopverse-platform`
- **Status**: `As-Built Baseline (with Identified Gaps)`
- **Scope**: Complete Monorepo (`frontend/` + `web api/`)

---

## 1. Product Overview

**ShopVerse** is a full-stack e-commerce storefront and role-based operations console built with **Angular 17 + Tailwind CSS + PrimeNG** on the frontend and **Node.js + Express + PostgreSQL + Prisma ORM** on the backend.

### Personas & Role-Based Access Control (RBAC)

| Role | Access Scope | Frontend Routes | Backend Privileges |
|---|---|---|---|
| **Guest** | Public storefront browsing & auth | `/home`, `/products`, `/details/:id`, `/categories`, `/categories/:id`, `/brands`, `/brands/:id`, `/login`, `/register`, `/forgot-password`, `/verify-code`, `/reset-password` | Public `GET` catalog & auth endpoints |
| **`user` (Customer)** | Storefront + shopping & self-service | Guest routes + `/cart`, `/wishlist`, `/profile`, `/orders` | Cart, Wishlist, Addresses, Orders (own), Reviews (own), Profile (`getMe`, `updateMe`, `changeMyPassword`, `deleteMe`), API Keys (own), SSE notifications |
| **`manager` (Store Manager)** | Storefront + 7 Admin Console views | Customer routes + `/dashboard/{home,products,categories,subcategories,brands,orders,coupons}` | Customer privileges + create/update catalog, manage orders (`pay`/`deliver`), manage coupons, delete reviews, view dashboard stats |
| **`admin` (Administrator)** | Full platform access (all 8 Admin views) | Manager routes + `/dashboard/users` (`superAdminGuard`) | Full CRUD across all entities including `DELETE` catalog items and `/api/v1/users` management |

---

## 2. Implemented Functional Domains (Current State)

### 2.1 Public Storefront (`UserLayoutComponent`)
- **Home (`/home`)**: Hero carousel (4 featured products), Featured Brands strip, search input, sort dropdown, paginated 4-column product grid with wishlist toggle, add/remove cart toggle, and inline single-product coupon preview.
- **Products Catalog (`/products`)**: Search bar + sort dropdown + product card grid (currently lacks category/brand/price filters and pagination).
- **Product Details (`/details/:id`)**: Image gallery with thumbnails, taxonomy badges, ratings display, color selector, quantity stepper, Add to Cart, wishlist toggle, per-product coupon preview, description/specs/shipping tabs, write-a-review form, and paginated customer reviews ("Load More").
- **Categories (`/categories` & `/categories/:id`)**: Searchable category directory with expandable subcategory pills, plus category detail page with subcategory chip filtering.
- **Brands (`/brands` & `/brands/:id`)**: Searchable brand grid and brand-filtered product listing.

### 2.2 Authentication & Password Recovery (`AuthLayoutComponent`)
- **Sign Up (`/register`) & Sign In (`/login`)**: Email/password registration and login issuing stateless 90-day JWT tokens stored in `localStorage`. Role-based post-login routing (`admin`/`manager` -> `/dashboard`, `user` -> `/home`).
- **Password Reset Flow (`/forgot-password` -> `/verify-code` -> `/reset-password`)**: 6-digit OTP emailed via Nodemailer (10-minute expiry), verification step, and password update.

### 2.3 Authenticated Customer Experience
- **Shopping Cart (`/cart`)**: Line items with quantity increment/decrement, item removal, clear cart, coupon application, order summary, and `CheckoutFormComponent` modal supporting **Cash on Delivery (COD)** and **Stripe Checkout** external redirect.
- **Wishlist (`/wishlist`)**: Saved favorite products with remove and Add to Cart actions.
- **Order History (`/orders`)**: Customer order list with paid/delivered status badges and post-Stripe polling (`?stripe=true`).
- **Profile (`/profile`)**: 3 tabs — **Favorites**, **Saved Addresses** (CRUD + `localStorage` default address), and **Order History**. *(Note: Account details editing, password change, and account deactivation UI are currently missing.)*
- **Live Notifications (Navbar Bell)**: Connects to `GET /api/v1/notifications/stream` via `EventSource` SSE to receive `order_confirmed` events on Stripe card checkout.

### 2.4 Admin Operations Console (`AdminLayoutComponent` — `/dashboard`)
- **Overview (`/dashboard/home`)**: 4 KPI cards (Users, Products, Orders, Paid Revenue) + 10 Recent Orders table.
- **Products Management (`/dashboard/products`)**: Product table + Add/Edit modal (title, description, price, discount price, quantity, category, colors, Multer/Sharp cover + gallery image upload) + Delete. *(Missing `brand` and `subCategory` fields.)*
- **Categories & Subcategories (`/dashboard/categories`, `/dashboard/subcategories`)**: Category grid/table view with nested subcategory form + dedicated Subcategories table CRUD.
- **Brands Management (`/dashboard/brands`)**: Searchable brand table + Add/Edit modal with logo upload + Delete.
- **Orders Management (`/dashboard/orders`)**: Flat orders table with **Mark Paid** and **Mark Delivered** actions. *(Missing order item inspection, shipping info, search/filters, cancellation.)*
- **Users Management (`/dashboard/users` — `admin` only)**: Users table with Delete action. *(Missing Create, Edit, Role change, Password reset, Reactivate.)*
- **Coupons Management (`/dashboard/coupons`)**: Coupon table + Create modal + Delete. *(Missing Edit modal and usage limits.)*

---

## 3. Master Gap Summary (What Is Missing Across ShopVerse)

All identified gaps from the full codebase audit are decomposed into **5 prioritized feature specs**:

| Spec | Priority | Summary of Gaps Addressed |
|---|---|---|
| [`001-security-hardening-and-auth`](../001-security-hardening-and-auth/spec.md) | **P0 (Critical)** | IDOR on `GET /orders/:id`, Stripe webhook signature bypass, deactivated users still logging in, password reset/change flaws, unrestricted `/upload`, plaintext API keys + broken permission matching, missing `helmet`/rate-limit/CORS/file-size limits, missing `express-validator` coverage, refresh tokens + logout + email verification + 401 Angular interceptor |
| [`002-commerce-integrity-and-orders`](../002-commerce-integrity-and-orders/spec.md) | **P0/P1 (High)** | Atomic stock validation & `prisma.$transaction`, unhandled rejection crash in Stripe webhook, webhook idempotency (`stripeSessionId`), Order `status` state machine, Order Cancellation & stock restoration, Stripe Refunds, live price recalculation, EGP vs USD currency mismatch, saved addresses in checkout, coupon usage/per-user/min-spend limits, non-destructive order cascades, printable invoices/receipts |
| [`003-backend-to-frontend-parity`](../003-backend-to-frontend-parity/spec.md) | **P1 (High)** | Profile Edit (`updateMe`), Change Password (`changeMyPassword`), Deactivate Account (`deleteMe`), Admin User Create/Edit/Role/Password UI, Admin Coupon Edit UI, Review Edit/Delete + Admin Review Moderation, Product Admin Brand & Subcategory selectors, Single Order Detail view (Customer & Admin), API Keys management UI, Manager RBAC UI alignment, critical CSS contrast (`bg-ocean-800` + `text-white`), `imageUrl` pipe, `priceAfterDiscount`, and leftover footer fixes |
| [`004-storefront-ux-and-discovery`](../004-storefront-ux-and-discovery/spec.md) | **P2 (Medium)** | Faceted filters (category, subcategory, brand, price range, rating, in-stock) & pagination on `/products`, global navbar search, product variants/SKUs (size/storage/color stock), Dark Mode, Arabic i18n + RTL support, dedicated 404 + `/faq`/`/shipping`/`/returns`/`/privacy` pages, dynamic SEO titles/meta tags, persistent DB-backed notifications across all order events |
| [`005-production-ops-and-observability`](../005-production-ops-and-observability/spec.md) | **P2/P3 (Medium)** | Wire dead Redis/BullMQ email queue, Pino logger, Prometheus `/metrics`, and unified SSE Hub; remove legacy Mongoose `models/` & dead `ngx-spinner`/PrimeFlex; single `PrismaClient` & move `@prisma/client` to `dependencies`; cloud object storage (S3/R2) + orphan cleanup; `/health` & `/ready` + graceful shutdown; DB indexes; Docker + CI/CD + `.env.example`; backend Jest/Supertest suite + Angular tests + Admin Analytics charts & CSV export |
