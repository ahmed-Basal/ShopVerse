# Feature Specification: Backend-to-Frontend Feature Parity & UI Bug Fixes

- **Feature ID**: `003-backend-to-frontend-parity`
- **Priority**: `P1 (High — Core Product Completeness)`
- **Status**: `Planned`
- **Owner / Area**: `Frontend (Angular 17) + Minor Backend Alignment`

---

## 1. Problem Statement & Goals

Over **12 implemented backend endpoints** currently have **no Angular UI** (or only partial UI), leaving major customer and admin workflows unfinished:
- Customers cannot edit their profile (`updateMe`), change their password (`changeMyPassword`), deactivate their account (`deleteMe`), edit/delete their own reviews, view a single order detail page, or manage Developer API keys.
- Admins cannot create/edit users, change user roles, reset user passwords, edit coupons, assign `brand` or `subCategory` when creating/editing products, inspect order items/shipping details in `/dashboard/orders`, or moderate reviews.
- Additionally, multiple high-visibility UI bugs break usability: invisible white-on-white text (`bg-ocean-800` + `text-white`), broken relative images missing `| imageUrl`, hidden `priceAfterDiscount` on product cards, unimported PrimeFlex styles on Coupons Management, Manager users seeing Admin-only Delete buttons (causing `403`), fake `4.8` ratings on unrated products, fake `Verified` review badges, and Lorem Ipsum / author leftovers in `aut-footer`.

This spec closes **100% of backend-to-frontend parity gaps** and resolves every confirmed frontend defect.

---

## 2. User Stories & Acceptance Scenarios

### US-1: Complete Customer Account Self-Service (`/profile`)
- **As a** Customer, **I want** to edit my profile info & avatar, change my password, deactivate my account, and manage my Developer API Keys, **so that** I have full control over my account.
- **Acceptance Criteria**:
  1. `/profile` adds an **Account Settings** tab calling `GET /users/getMe`, `PUT /users/updateMe` (name, email, phone, avatar upload), `PUT /users/changeMyPassword`, and `DELETE /users/deleteMe` (with confirmation modal).
  2. `/profile` (or `/dashboard/api-keys` for admins/devs) adds an **API Keys** tab calling `GET/POST/DELETE /api/v1/apikeys` with route/method permission selector, expiry picker, and one-time copy modal.
  3. Phone validation matches international + Egyptian numbers consistently with Checkout.

### US-2: Complete Admin CRUD & Moderation
- **As an** Admin/Manager, **I want** complete CRUD on Users, Products (with Brand & Subcategory), Coupons, Orders Detail, and Reviews Moderation, **so that** I can run store operations without calling APIs manually.
- **Acceptance Criteria**:
  1. `/dashboard/users` (`admin` only): Supports **Create User**, **Edit User** (name, email, phone, role `user|manager|admin`, active toggle), **Reset Password**, and **Search/Filter/Pagination**.
  2. `/dashboard/products`: Add/Edit modal includes **Brand** dropdown and dependent **SubCategory** dropdown (filtered by chosen Category).
  3. `/dashboard/coupons`: Adds **Edit Coupon** modal (`PUT /api/v1/coupons/:id`) and migrates off broken PrimeFlex / undefined CSS variables to Tailwind Light Editorial classes + a dedicated `CouponsService`.
  4. `/dashboard/orders`: Clicking an order opens a full **Order Detail Drawer/Page** (`GET /api/v1/orders/:id`) showing all items, colors, prices, shipping address, phone, postal code, payment method, and status controls.
  5. `/dashboard/reviews` (new Admin page): Lists all reviews (`GET /api/v1/reviews`) with product/user info, rating filter, search, and **Delete** moderation action.
  6. `/dashboard/subcategories`: Modal supports `description` and `image` fields (matching backend schema).
  7. **Manager RBAC Alignment**: Delete buttons on Products, Categories, Subcategories, and Brands are hidden for `manager` role (visible to `admin` only), preventing `403` errors.

### US-3: Customer Review Edit/Delete & Honest Product Data
- **As a** Customer, **I want** to edit or delete my own product review and see accurate prices, discounts, and ratings, **so that** the storefront feels trustworthy.
- **Acceptance Criteria**:
  1. On `/details/:id`, logged-in users see **Edit** and **Delete** actions on their own review (`PUT/DELETE /api/v1/reviews/:id`), refreshing product rating stats immediately.
  2. Unrated products (`ratingsQuantity === 0`) display `"No reviews yet"` instead of a fake `4.8` / 5-star rating.
  3. `Verified Purchase` badge only displays when `review.isVerifiedPurchase === true` (computed on backend from delivered/paid orders).
  4. Product cards (`HomeComponent`, `CardComponent`, `CategoryDetailComponent`, `BrandProductsComponent`) render `priceAfterDiscount` prominently alongside struck-through original `price`.

### US-4: Visual, Media & Template Defect Eradication
- **As a** Shopper, **I want** every image, modal input, button, and footer link to render crisply without broken icons or placeholder text.
- **Acceptance Criteria**:
  1. All 5 templates missing `| imageUrl` (`home`, `brands`, `brand-products`, `category-detail`, `brands-management`) apply `| imageUrl` with fallback placeholders.
  2. All `bg-ocean-800` + `text-white` white-on-white contrast traps (`subcategory-form`, `details` guest login button) are replaced with high-contrast Light Editorial tokens.
  3. `SubcategoryFormComponent` passes `[initialUrl]="imagePreview || ''"` and supports `isCategory` properly.
  4. `AutFooterComponent` removes Lorem Ipsum, leftover author data (`Marwan Abubakr`), broken FontAwesome icons, and dead `#` form, replacing them with clean ShopVerse branding.
  5. `WishlistComponent` fixes `moveToCart` to actually remove the item from wishlist (or clearly label as "Add to Cart") and safely uses `product.id || product._id`; `CardComponent` subscribes to shared reactive `WishlistService` state instead of firing N redundant `GET /wishlist` calls.
  6. `DashboardHomeComponent` displays `categoriesCount` returned by `GET /dashboard/stats`.
  7. Customer **Order Detail Page** (`/orders/:id`) renders full single-order details via `OrdersService.getOrder(id)`.
