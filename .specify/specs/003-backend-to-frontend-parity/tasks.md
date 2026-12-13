# Task Breakdown: Backend-to-Frontend Feature Parity & UI Bug Fixes

- **Feature ID**: `003-backend-to-frontend-parity`
- **Plan Reference**: `./plan.md`

---

## Phase 1 â€” Customer Self-Service & Review Parity
- [x] **T001** Add **Account Settings** tab to `ProfileComponent` wiring `getMe`, `updateMe` (with avatar upload), `changeMyPassword`, and `deleteMe`, and relax phone validation regex (`frontend/src/app/pages/profile/`, `web api/routes/userRoute.js`)
- [x] **T002** Create `ApiKeysService` and add **API Keys** management UI (create with permissions/expiry, show-once copy dialog, revoke) (`frontend/src/app/core/service/api-keys.service.ts`, `frontend/src/app/pages/profile/`)
- [x] **T003** Add `updateReview` and `deleteReview` to `ReviewsService` and implement Edit/Delete own review controls on `DetailsComponent` (`frontend/src/app/core/service/reviews.service.ts`, `frontend/src/app/pages/details/`)
- [x] **T004** Compute real `isVerifiedPurchase` on backend reviews, return `403` on unauthorized review edit, and remove fake `4.8` rating & hardcoded `Verified` badges from `DetailsComponent` (`web api/services/reviewService.js`, `web api/utils/validators/reviewValidator.js`, `frontend/src/app/pages/details/details.component.html`)
- [x] **T005** Create single **Order Detail** page (`/orders/:id`) wired to `OrdersService.getOrder(id)` (`frontend/src/app/pages/order-detail/`, `frontend/src/app/app.routes.ts`)

## Phase 2 â€” Admin Console Parity
- [x] **T006** Upgrade `UsersManagementComponent` with Create User, Edit User (role/active), Admin Reset Password modals, and search/pagination (`frontend/src/app/pages/users-management/`)
- [x] **T007** Add Brand & Category-dependent SubCategory dropdowns to `ProductsManagementComponent` Create/Edit modal + search/pagination (`frontend/src/app/pages/products-management/`)
- [x] **T008** Create `CouponsService`, add Edit Coupon modal to `CouponsManagementComponent`, and rewrite template/SCSS in Tailwind Light Editorial (removing PrimeFlex & missing CSS vars) (`frontend/src/app/core/service/coupons.service.ts`, `frontend/src/app/pages/coupons-management/`)
- [x] **T009** Add Order Detail drawer/modal (items, shipping address, phone, postal code, payment method) + search/filter/pagination to `OrdersManagementComponent` (`frontend/src/app/pages/orders-management/`)
- [x] **T010** Create **Reviews Moderation** admin page (`/dashboard/reviews`) and add sidebar nav entry in `AdminLayoutComponent` (`frontend/src/app/pages/reviews-management/`, `frontend/src/app/layouts/admin-layout/`)
- [x] **T011** Add `description` & `image` fields to `SubcategoriesManagementComponent` modal (`frontend/src/app/pages/subcategories-management/`)
- [x] **T012** Render `categoriesCount` KPI card in `DashboardHomeComponent` (`frontend/src/app/pages/dashboard-home/`)
- [x] **T013** Hide `admin`-only Delete buttons from `manager` role across Products, Categories, Subcategories, and Brands management pages (`frontend/src/app/pages/*-management/`)

## Phase 3 â€” UI Contrast, Media, Pricing & Cleanup Bug Fixes
- [x] **T014** [P] Apply `| imageUrl` pipe (with fallback placeholder) in `home`, `brands`, `brand-products`, `category-detail`, and `brands-management` templates (`frontend/src/app/pages/...`)
- [x] **T015** [P] Fix white-on-white contrast bugs in `SubcategoryFormComponent` (also fix `[initialUrl]="imagePreview || ''"`) and `DetailsComponent` guest login CTA (`frontend/src/app/shared/subcategory-form/`, `frontend/src/app/pages/details/`)
- [x] **T016** [P] Render `priceAfterDiscount` alongside struck-through `price` on `CardComponent`, `HomeComponent`, `CategoryDetailComponent`, and `BrandProductsComponent` (`frontend/src/app/shared/card/`, `frontend/src/app/pages/...`)
- [x] **T017** [P] Refactor `WishlistService` to maintain reactive `wishlistIds$` (eliminating redundant `GET /wishlist` calls per `CardComponent`), fix `WishlistComponent.moveToCart` + `id || _id` safety, and allow multi-color cart adds from `DetailsComponent` (`frontend/src/app/core/service/wishlist.service.ts`, `frontend/src/app/shared/card/`, `frontend/src/app/pages/wishlist/`, `frontend/src/app/pages/details/`)
- [x] **T018** [P] Replace Lorem Ipsum / leftover author content in `AutFooterComponent` with clean ShopVerse Light Editorial markup, and remove dead `DemoProductsComponent`, `EmptyComponent`, duplicate `core/models/products/components/`, and unused pipes (`frontend/src/app/components/aut-footer/`, `frontend/src/app/...`)

## Phase 4 â€” Verification
- [x] **T019** Run `ng build` + expand Playwright E2E suite to verify Profile Edit, Change Password, Review Edit/Delete, Admin User Edit, Admin Coupon Edit, and Manager RBAC UI (`frontend/e2e/full-site.spec.ts`)
