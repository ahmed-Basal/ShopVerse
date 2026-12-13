# Data Model Specification: ShopVerse PostgreSQL / Prisma Schema

- **Source of Truth**: [`web api/prisma/schema.prisma`](../../../web%20api/prisma/schema.prisma)
- **Database Engine**: PostgreSQL (Prisma `5.22.0`, CUID primary keys)
- **Active Models**: 13 models, 2 enums (`Role`, `PaymentMethod`)

---

## 1. Current Entity Relationship Diagram (As-Built)

```mermaid
erDiagram
    User ||--o{ Address : has
    User ||--o| Cart : owns
    User ||--o{ Order : places
    User ||--o{ Review : writes
    User ||--o{ WishlistItem : saves
    User ||--o{ ApiKey : creates

    Category ||--o{ SubCategory : contains
    Category ||--o{ Product : classifies
    SubCategory ||--o{ Product : classifies
    Brand ||--o{ Product : manufactures

    Product ||--o{ Review : receives
    Product ||--o{ CartItem : referenced_in
    Product ||--o{ OrderItem : referenced_in
    Product ||--o{ WishlistItem : saved_in

    Cart ||--o{ CartItem : contains
    Order ||--o{ OrderItem : contains
    ApiKey ||--o{ ApiPermission : grants

    User {
        string id PK
        string name
        string email UK
        string phone
        string profileImg
        string password
        Role role
        boolean active
    }

    Product {
        string id PK
        string title
        string slug
        int quantity
        int sold
        float price
        float priceAfterDiscount
        string[] colors
        float ratingsAverage
        int ratingsQuantity
    }

    Order {
        string id PK
        string userId FK
        float taxPrice
        float shippingPrice
        float totalOrderPrice
        PaymentMethod paymentMethodType
        boolean isPaid
        boolean isDelivered
    }

    Coupon {
        string id PK
        string name UK
        datetime expire
        float discount
    }
```

---

## 2. Current Model Inventory

| Model | Table | Key Constraints & Relations |
|---|---|---|
| `User` | `users` | `email @unique`, `role` (`user\|manager\|admin`), `active` (default `true`), password reset fields |
| `Address` | `addresses` | `userId -> User (Cascade)`, `alias`, `details`, `phone`, `city`, `postalCode` |
| `Category` | `categories` | `name @unique`, `slug`, `image` |
| `SubCategory` | `subcategories` | `name @unique`, `categoryId -> Category (Cascade)`, `description`, `image` |
| `Brand` | `brands` | `name @unique`, `slug`, `image` |
| `Product` | `products` | `categoryId/subCategoryId/brandId (SetNull)`, `colors String[]`, `images String[]`, `quantity`, `sold`, `price`, `priceAfterDiscount` |
| `Review` | `reviews` | `@@unique([userId, productId])`, `ratings Float`, `title String?` |
| `Coupon` | `coupons` | `name @unique`, `expire DateTime`, `discount Float` |
| `Cart` | `carts` | `userId @unique`, `totalCartPrice`, `totalPriceAfterDiscount` |
| `CartItem` | `cart_items` | `cartId -> Cart (Cascade)`, `productId -> Product (Cascade)`, `quantity`, `color`, `price` |
| `Order` | `orders` | `userId -> User (Cascade)` *(defect)*, `paymentMethodType` (`card\|cash`), `isPaid`, `isDelivered`, flat shipping columns |
| `OrderItem` | `order_items` | `orderId -> Order (Cascade)`, `productId -> Product (Cascade)` *(defect)*, `quantity`, `color`, `price` |
| `WishlistItem` | `wishlist_items` | `@@unique([userId, productId])` |
| `ApiKey` | `api_keys` | `key @unique` *(plaintext defect)*, `userId -> User`, `isActive`, `expiresAt` |
| `ApiPermission` | `api_permissions` | `apiKeyId -> ApiKey (Cascade)`, `route`, `methods String[]` |

---

## 3. Identified Schema Defects & Target Evolution

### 3.1 Critical Defects to Fix
1. **Destructive Financial Cascades** (`Order.user`, `OrderItem.product` use `onDelete: Cascade`): Deleting a user or product wipes historical financial records. **Target**: Change to `onDelete: Restrict` / `SetNull` and snapshot `productTitle`, `productImage`, `unitPrice` on `OrderItem`.
2. **Zero Secondary Indexes**: No `@@index` exists on foreign keys (`categoryId`, `subCategoryId`, `brandId`, `userId`, `productId`, `orderId`, `cartId`) or hot query fields (`price`, `createdAt`, `isPaid`, `status`).
3. **Plaintext API Keys**: `ApiKey.key` stores raw secret strings. **Target**: Replace with `keyHash @unique` + `keyPrefix` (first 8 chars for display).
4. **Float Money Fields**: Monetary fields (`price`, `totalOrderPrice`, etc.) use IEEE-754 `Float`. **Target**: Migrate to `Decimal @db.Decimal(10, 2)` or integer minor units (`Int` cents/piastres) to prevent floating-point drift.

### 3.2 Missing Models & Fields Required by Roadmap Specs

| Target Spec | Schema Additions |
|---|---|
| **Spec `001` (Security & Auth)** | `User.isEmailVerified`, `User.emailVerifyToken`, `User.emailVerifyExpires`, `User.passwordResetAttempts`, `User.lockedUntil`; `RefreshToken` model (`id`, `tokenHash @unique`, `userId`, `familyId`, `expiresAt`, `revokedAt`, `userAgent`, `ip`); `ApiKey.keyHash` + `ApiKey.keyPrefix` + `ApiKey.lastUsedAt` |
| **Spec `002` (Commerce & Orders)** | `OrderStatus` enum (`pending`, `confirmed`, `processing`, `shipped`, `delivered`, `cancelled`, `refunded`); `Order.status`, `Order.orderNumber @unique`, `Order.stripeSessionId @unique`, `Order.paymentIntentId`, `Order.couponId`, `Order.discountAmount`, `Order.currency`, `Order.trackingNumber`, `Order.carrier`, `Order.cancelledAt`, `Order.cancelReason`, `Order.refundedAt`; `OrderItem.productTitle`, `OrderItem.productImage`; `Cart.couponId`; `Coupon.discountType` (`percentage\|fixed`), `Coupon.maxUses`, `Coupon.usedCount`, `Coupon.perUserLimit`, `Coupon.minOrderAmount`, `Coupon.maxDiscountAmount`, `Coupon.isActive`; `CouponRedemption` model (`couponId`, `userId`, `orderId`) |
| **Spec `003` (Backend-Frontend Parity)** | `Address.isDefault Boolean @default(false)` (replaces `localStorage`-only default address) |
| **Spec `004` (Storefront UX)** | `ProductVariant` model (`id`, `productId`, `sku @unique`, `color`, `size`, `storage`, `price`, `quantity`, `image`); `Notification` model (`id`, `userId`, `type`, `title`, `message`, `link`, `isRead`, `createdAt`); `Review.isVerifiedPurchase Boolean @default(false)` |
| **Spec `005` (Ops & Audit)** | `AuditLog` model (`id`, `actorId`, `action`, `entityType`, `entityId`, `metadata Json`, `createdAt`) for admin operations traceability |
