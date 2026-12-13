# Technical Implementation Plan: Backend-to-Frontend Feature Parity & UI Bug Fixes

- **Feature ID**: `003-backend-to-frontend-parity`
- **Spec Reference**: `./spec.md`

---

## 1. Constitution Check
- [x] **Article II**: Aligns Manager vs. Admin Delete buttons in UI with backend `allowedTo("admin")`.
- [x] **Article IV**: Achieves 100% UI parity with backend customer & admin endpoints; removes direct `HttpClient` calls from `CouponsManagementComponent`.
- [x] **Article V**: Fixes all contrast bugs, `| imageUrl` omissions, PrimeFlex leftovers, `priceAfterDiscount` display, and placeholder `aut-footer`.

---

## 2. Frontend Architecture & File Plan (`frontend/src/app/`)

### New Services & Shared State
1. `core/service/api-keys.service.ts`: `list()`, `create(payload)`, `revoke(id)`.
2. `core/service/coupons.service.ts`: `getAll()`, `getById(id)`, `create(payload)`, `update(id, payload)`, `delete(id)`.
3. Extend `core/service/reviews.service.ts`: add `getAllReviews(params)`, `updateReview(id, payload)`, `deleteReview(id)`.
4. Extend `core/service/wishlist.service.ts`: maintain a `BehaviorSubject<Set<string>>` (`wishlistIds$`) loaded once on login so `CardComponent` / `HomeComponent` / `DetailsComponent` share reactive state without duplicate API requests.
5. Extend `core/service/user-data.service.ts` (or `profile.service.ts`): `getMe()`, `updateMe(formData)`, `changeMyPassword(body)`, `deleteMe()`.
6. Extend `core/service/users.service.ts` (admin): `createUser()`, `updateUser(id, body)`, `changeUserPassword(id, body)`.

### New & Updated Pages
- **`pages/profile/`**: Add tabs **Account Settings** (edit profile, avatar upload, change password, deactivate account) and **API Keys** (create with permissions/expiry, copy-once modal, revoke).
- **`pages/order-detail/`** (`/orders/:id`, `authGuard`): Single order view using `OrdersService.getOrder(id)` (reused or linked from `/orders` and `/dashboard/orders`).
- **`pages/reviews-management/`** (`/dashboard/reviews`, `adminGuard`): Admin/Manager review moderation table with search, rating filter, product link, and delete button. Add link to `AdminLayoutComponent` sidebar.
- **`pages/users-management/`**: Add Create/Edit User modal (role selector, active toggle), Reset Password modal, and search/pagination.
- **`pages/products-management/`**: Inject `BrandsService` & `SubcategoryService`; add Brand dropdown and Category-filtered SubCategory dropdown to product modal; hide Delete for `manager`.
- **`pages/coupons-management/`**: Inject `CouponsService`; add Edit modal; rewrite HTML/SCSS purely in Tailwind Light Editorial tokens (delete PrimeFlex & missing CSS variables).
- **`pages/orders-management/`**: Add expandable row / slide-over drawer showing `orderItems`, shipping address, phone, postal code, payment method, plus search/filter/pagination.
- **`pages/subcategories-management/`**: Add `description` & `image` upload to modal; hide Delete for `manager`.
- **`pages/categories-management/` & `pages/brands-management/`**: Hide Delete for `manager` (`isSuperAdmin()`).
- **`pages/details/`**: Add Edit/Delete buttons for own review, remove fake `4.8` / `Verified` fallbacks, fix guest login button contrast (`bg-brand text-white`), allow adding multiple color variants cleanly.
- **`shared/subcategory-form/`**: Replace `bg-ocean-800 text-white` with `bg-surface text-ink border-line`, fix `[initialUrl]="imagePreview || ''"`, handle `isCategory`.
- **`components/aut-footer/`**: Rewrite with clean ShopVerse Light Editorial footer (remove Lorem Ipsum & `Marwan Abubakr`).
- **Apply `| imageUrl` & `priceAfterDiscount`** across `home`, `card`, `brands`, `brand-products`, `category-detail`, `brands-management`.

### Backend Alignment (`web api/`)
- Add `isVerifiedPurchase` check in `reviewService.js` (query if `userId` has a paid/delivered `OrderItem` for `productId`).
- Fix `reviewValidator.js` so `PUT /reviews/:id` returns `403` (not `400`) on non-owner update and allows `admin|manager` only if intended (or restricts `PUT` to owner and `DELETE` to owner + `admin|manager`).
- Support `profileImg` upload on `PUT /api/v1/users/updateMe`.
