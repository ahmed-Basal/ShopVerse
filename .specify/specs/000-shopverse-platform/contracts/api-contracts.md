# API Contracts Inventory: ShopVerse REST & SSE API

- **Base URL**: `/api/v1` (plus root `POST /webhook-checkout`)
- **Total Active Routes**: 61 endpoints across 16 route modules
- **Auth Mechanisms**: `Authorization: Bearer <JWT>` (`protect`) · `x-api-key: <key>` (`protectApiKey`) · Combined (`protectOrApiKey`)

---

## 1. Complete Endpoint Matrix (As-Built)

### Webhooks (`web api/server.js`)
| Method | Endpoint | Auth / Role | Validator | Frontend Wired? | Known Issues |
|---|---|---|---|---|---|
| `POST` | `/webhook-checkout` | Stripe raw body | None | Backend-only | Signature bypassable in dev/missing secret; `createCardOrder` not awaited (crash risk); no idempotency |

### Auth (`web api/routes/authRoute.js`)
| Method | Endpoint | Auth / Role | Validator | Frontend Wired? | Known Issues |
|---|---|---|---|---|---|
| `POST` | `/api/v1/auth/signup` | Public | `signupValidator` | Yes (`/register`) | Ignores `slug`; no email verification |
| `POST` | `/api/v1/auth/login` | Public | `loginValidator` | Yes (`/login`) | Does not check `user.active` |
| `POST` | `/api/v1/auth/forgotPassword` | Public | **None** | Yes (`/forgot-password`) | `Math.random()` OTP; leaks `devResetCode` when `NODE_ENV !== production` |
| `POST` | `/api/v1/auth/verifyResetCode` | Public | **None** | Yes (`/verify-code`) | No email scoping, no rate limit, no max attempts |
| `PUT` | `/api/v1/auth/resetPassword` | Public | **None** | Yes (`/reset-password`) | Does not set `passwordChangedAt`, does not re-check expiry, no password length check |

### Users (`web api/routes/userRoute.js`)
| Method | Endpoint | Auth / Role | Validator | Frontend Wired? | Known Issues |
|---|---|---|---|---|---|
| `GET` | `/api/v1/users/getMe` | `protectOrApiKey` | None | Partial (role check only) | Profile details not rendered on `/profile` |
| `PUT` | `/api/v1/users/changeMyPassword` | `protectOrApiKey` | **None** | **NO UI** | `currentPassword` check is optional (bypassable) |
| `PUT` | `/api/v1/users/updateMe` | `protectOrApiKey` | `updateLoggedUserValidator` | **NO UI** | Missing profile edit form |
| `DELETE` | `/api/v1/users/deleteMe` | `protectOrApiKey` | None | **NO UI** | Sets `active: false`, but `login`/`protect` ignore `active` |
| `PUT` | `/api/v1/users/changePassword/:id` | `admin` | `changeUserPasswordValidator` | **NO UI** | Validator erroneously requires target user's `currentPassword` |
| `GET` | `/api/v1/users` | `admin` | None | Yes (`/dashboard/users`) | Unbounded pagination |
| `POST` | `/api/v1/users` | `admin` | `createUserValidator` | **NO UI** | Ignores uploaded `profileImg` and `slug` |
| `GET` | `/api/v1/users/:id` | `admin` | `getUserValidator` | **NO UI** | — |
| `PUT` | `/api/v1/users/:id` | `admin` | `updateUserValidator` | **NO UI** | — |
| `DELETE` | `/api/v1/users/:id` | `admin` | `deleteUserValidator` | Yes (`/dashboard/users`) | Cascades and deletes historical orders! |

### API Keys (`web api/routes/apiKeyRoute.js`)
| Method | Endpoint | Auth / Role | Validator | Frontend Wired? | Known Issues |
|---|---|---|---|---|---|
| `POST` | `/api/v1/apikeys` | `protect` | `createApiKeyValidator` | **NO UI** | Stored plaintext in DB; broken route-template matching when mounted on `router.use` |
| `GET` | `/api/v1/apikeys` | `protect` | None | **NO UI** | Returns full plaintext keys |
| `DELETE` | `/api/v1/apikeys/:id` | `protect` (owner) | `deleteApiKeyValidator` | **NO UI** | — |

### Categories, SubCategories & Brands (`categoryRoute.js`, `subCategoryRoute.js`, `brandRoute.js`)
| Method | Endpoint | Auth / Role | Validator | Frontend Wired? | Known Issues |
|---|---|---|---|---|---|
| `GET` | `/api/v1/categories` | Public | None | Yes | Unbounded pagination |
| `POST` | `/api/v1/categories` | `admin\|manager` | `createCategoryValidator` | Yes | Image written to disk before validator runs |
| `GET` | `/api/v1/categories/:id` | Public | `getCategoryValidator` | Yes | — |
| `PUT` | `/api/v1/categories/:id` | `admin\|manager` | `updateCategoryValidator` | Yes | Old image never deleted |
| `DELETE` | `/api/v1/categories/:id` | `admin` | `deleteCategoryValidator` | Yes (bug: shown to manager) | Old image never deleted |
| `GET/POST` | `/api/v1/subcategories` (+ nested) | Public / `admin\|manager` | `createSubCategoryValidator` | Yes | Image written before validation |
| `GET/PUT/DELETE` | `/api/v1/subcategories/:id` | Public / `admin\|manager` / `admin` | `*SubCategoryValidator` | Yes (bug: Delete shown to manager) | Subcategories page omits description/image |
| `GET/POST` | `/api/v1/brands` | Public / `admin\|manager` | `createBrandValidator` | Yes | Missing `\| imageUrl` pipe in 3 templates |
| `GET/PUT/DELETE` | `/api/v1/brands/:id` | Public / `admin\|manager` / `admin` | `*BrandValidator` | Yes (bug: Delete shown to manager) | Old image never deleted |

### Products & Reviews (`productRoute.js`, `reviewRoute.js`)
| Method | Endpoint | Auth / Role | Validator | Frontend Wired? | Known Issues |
|---|---|---|---|---|---|
| `GET` | `/api/v1/products` | Public | None | Yes (filters unused on `/products`) | Unbounded pagination |
| `POST` | `/api/v1/products` | `admin\|manager` | `createProductValidator` | Partial (no brand/subcategory UI) | Uploads written before validation |
| `GET` | `/api/v1/products/:id` | Public | `getProductValidator` | Yes | — |
| `PUT` | `/api/v1/products/:id` | `admin\|manager` | `updateProductValidator` | Partial (no brand/subcategory UI) | Old images never deleted |
| `DELETE` | `/api/v1/products/:id` | `admin` | `deleteProductValidator` | Yes (bug: Delete shown to manager) | Cascades and deletes historical `OrderItem`s! |
| `POST` | `/api/v1/products/:id/apply-coupon` | `user\|admin\|manager` | **None** | Yes | Non-persistent preview only |
| `GET/POST` | `/api/v1/reviews` (+ nested) | Public / Auth | `createReviewValidator` | Partial (no Admin list) | No verified-purchase check |
| `GET/PUT/DELETE` | `/api/v1/reviews/:id` | Public / Auth / Owner\|Admin\|Mgr | `*ReviewValidator` | **NO UI** | `PUT` returns 400 for non-owner; no customer edit/delete or admin moderation UI |

### Wishlist, Addresses, Coupons & Cart (`wishlistRoute.js`, `addressRoute.js`, `couponRoute.js`, `cartRoute.js`)
| Method | Endpoint | Auth / Role | Validator | Frontend Wired? | Known Issues |
|---|---|---|---|---|---|
| `GET/POST` | `/api/v1/wishlist` | Auth | **None** | Yes | — |
| `DELETE` | `/api/v1/wishlist/:productId` | Auth | **None** | Yes | — |
| `GET/POST` | `/api/v1/addresses` | Auth | **None** | Yes (`/profile`) | Not wired into Checkout modal |
| `PUT/DELETE` | `/api/v1/addresses/:addressId` | Auth | **None** | Yes (`/profile`) | No `isDefault` field in DB |
| `GET/POST` | `/api/v1/coupons` | `admin\|manager` | Manual only | Yes (`/dashboard/coupons`) | Missing usage limits, min spend, active flag |
| `GET/PUT/DELETE` | `/api/v1/coupons/:id` | `admin\|manager` | **None** | Partial (`PUT` has **NO UI**) | `updateCoupon` has zero validation & ignores `0` |
| `GET/POST/DELETE` | `/api/v1/cart` | Auth | **None** | Yes (`/cart`) | No stock check; stale prices |
| `PUT` | `/api/v1/cart/applyCoupon` | Auth | **None** | Yes (`/cart`) | Coupon not re-validated at checkout |
| `PUT/DELETE` | `/api/v1/cart/:itemId` | Auth | **None** | Yes (`/cart`) | Ambiguous `itemId \|\| productId` lookup for multi-color items |

### Orders, Notifications, Uploads & Dashboard (`orderRoute.js`, `notificationRoute.js`, `uploadRoute.js`, `dashboardRoute.js`)
| Method | Endpoint | Auth / Role | Validator | Frontend Wired? | Known Issues |
|---|---|---|---|---|---|
| `GET` / `POST` | `/api/v1/orders/checkout-session/:cartId` | Auth | **None** | Yes (`POST`) | `GET` shouldn't exist; hardcoded localhost redirects; drops `postalCode`; 100% discount bug; EGP vs `$` |
| `POST` | `/api/v1/orders/:cartId` | Auth | **None** | Yes | No transaction, no stock check, hardcoded 0 tax/shipping |
| `GET` | `/api/v1/orders` | Auth | **None** | Yes | Unbounded pagination |
| `GET` | `/api/v1/orders/:id` | `protectOrApiKey` | **None** | **NO UI** | **CRITICAL IDOR**: Any user can read any order |
| `PUT` | `/api/v1/orders/:id/pay` | `admin\|manager` | **None** | Yes | No status machine |
| `PUT` | `/api/v1/orders/:id/deliver` | `admin\|manager` | **None** | Yes | Frontend blocks delivering COD order before marking paid |
| `GET` | `/api/v1/notifications/stream` | `protect` (`?token=`) | None | Partial (hardcoded URL) | Single-node memory only; only emits `order_confirmed` on card orders |
| `POST` | `/api/v1/upload` | `protectOrApiKey` | **None** | **NO UI** | **No role check**; echoes arbitrary URLs |
| `GET` | `/api/v1/dashboard/stats` | `admin\|manager` | None | Yes | `categoriesCount` unused; no time-series/chart data |
