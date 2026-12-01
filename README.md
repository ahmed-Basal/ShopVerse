<div align="center">

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/shopverse-logo-static.png" />
  <img src="docs/assets/shopverse-logo-animated.gif" alt="ShopVerse — Full-Stack E-Commerce Platform" width="460" />
</picture>

**A full-stack e-commerce storefront and admin management platform built with Angular 17, Tailwind CSS, Node.js/Express, PostgreSQL, and Prisma ORM.**

[![Angular](https://img.shields.io/badge/Angular-17-DD0031?style=flat-square&logo=angular&logoColor=white)](https://angular.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Prisma_ORM-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.prisma.io/)
[![Playwright](https://img.shields.io/badge/E2E_Tests-Playwright-2EAD33?style=flat-square&logo=playwright&logoColor=white)](https://playwright.dev/)

<br />

<img src="docs/screenshots/01-home.png" alt="ShopVerse Storefront Home" width="100%" />

</div>

---

## Why ShopVerse

ShopVerse gives you a complete, ready-to-run commerce stack in a single repository: a dark-themed **Customer Storefront** (`frontend/`) and a **Role-Based Admin Dashboard** (`/dashboard`) backed by a **PostgreSQL + Prisma REST API** (`web api/`), complete with Stripe + Cash-on-Delivery checkout, Multer/Sharp image uploads, and end-to-end **Playwright** test coverage.

---

## Roles & Access Control (RBAC)

ShopVerse enforces role-based access control across both Angular route guards (`authGuard`, `adminGuard`) and Express API middleware (`protect`, `allowedTo`).

| Role | Seeded Demo Account | Storefront Access | Cart, Wishlist, Profile & Orders | Admin Dashboard (`/dashboard`) | API Privileges |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Guest** (Unauthenticated) | — | Full read access (`/home`, `/products`, `/details/:id`, `/categories`, `/brands`) | Redirected to `/login` | Redirected to `/login` | Public `GET` catalog & auth endpoints only |
| **`user`** (Customer) | `ahmed@gmail.com` / `userpassword123` | Full access | Full access (Cart, Wishlist, Addresses, Checkout, Orders, Reviews) | Blocked (redirected to `/home`) | Customer endpoints + own profile/orders/reviews |
| **`manager`** (Store Manager) | `manager@gmail.com` / `managerpassword123` | Full access | Full access | Depends on route permissions (`adminGuard` checks `admin` role in frontend) | Catalog & order management endpoints (`admin`, `manager`) |
| **`admin`** (Administrator) | `admin@gmail.com` / `adminpassword123` | Full access | Full access | **Full access** to all 8 management views (`/dashboard/*`) | Full CRUD across products, taxonomy, orders, users, coupons & API keys |

---

## Visual Tour (Every Screen)

### 1. Customer Storefront (Public)

| Home (`/home`) | All Products (`/products`) |
| :---: | :---: |
| <img src="docs/screenshots/01-home.png" alt="Home Page" width="100%" /> | <img src="docs/screenshots/02-products.png" alt="Products Catalog" width="100%" /> |

| Product Details (`/details/:id`) | Categories (`/categories`) |
| :---: | :---: |
| <img src="docs/screenshots/03-product-details.png" alt="Product Details" width="100%" /> | <img src="docs/screenshots/04-categories.png" alt="Categories" width="100%" /> |

| Category Detail (`/categories/:id`) | Brands (`/brands`) | Brand Products (`/brands/:id`) |
| :---: | :---: | :---: |
| <img src="docs/screenshots/05-category-detail.png" alt="Category Detail" width="100%" /> | <img src="docs/screenshots/06-brands.png" alt="Brands" width="100%" /> | <img src="docs/screenshots/07-brand-products.png" alt="Brand Products" width="100%" /> |

---

### 2. Authentication Flows

| Sign In (`/login`) | Sign Up (`/register`) | Forgot Password (`/forgot-password`) |
| :---: | :---: | :---: |
| <img src="docs/screenshots/08-login.png" alt="Sign In" width="100%" /> | <img src="docs/screenshots/09-register.png" alt="Sign Up" width="100%" /> | <img src="docs/screenshots/10-forgot-password.png" alt="Forgot Password" width="100%" /> |

---

### 3. Authenticated Customer Experience (`user`)

| Shopping Cart (`/cart`) | Wishlist (`/wishlist`) |
| :---: | :---: |
| <img src="docs/screenshots/11-cart.png" alt="Shopping Cart" width="100%" /> | <img src="docs/screenshots/12-wishlist.png" alt="Wishlist" width="100%" /> |

| Profile & Addresses (`/profile`) | Orders (`/orders`) |
| :---: | :---: |
| <img src="docs/screenshots/13-profile.png" alt="Profile" width="100%" /> | <img src="docs/screenshots/14-orders.png" alt="Orders" width="100%" /> |

---

### 4. Admin Dashboard (`/dashboard` — `admin` role)

| Overview (`/dashboard/home`) | Products Management (`/dashboard/products`) |
| :---: | :---: |
| <img src="docs/screenshots/15-admin-overview.png" alt="Admin Overview" width="100%" /> | <img src="docs/screenshots/16-admin-products.png" alt="Admin Products" width="100%" /> |

| Categories (`/dashboard/categories`) | Subcategories (`/dashboard/subcategories`) |
| :---: | :---: |
| <img src="docs/screenshots/17-admin-categories.png" alt="Admin Categories" width="100%" /> | <img src="docs/screenshots/18-admin-subcategories.png" alt="Admin Subcategories" width="100%" /> |

| Brands (`/dashboard/brands`) | Orders (`/dashboard/orders`) |
| :---: | :---: |
| <img src="docs/screenshots/19-admin-brands.png" alt="Admin Brands" width="100%" /> | <img src="docs/screenshots/20-admin-orders.png" alt="Admin Orders" width="100%" /> |

| Users (`/dashboard/users`) | Coupons (`/dashboard/coupons`) |
| :---: | :---: |
| <img src="docs/screenshots/21-admin-users.png" alt="Admin Users" width="100%" /> | <img src="docs/screenshots/22-admin-coupons.png" alt="Admin Coupons" width="100%" /> |

---

### 5. Mobile Responsive (`375x812`)

| Mobile Storefront (`/home`) | Mobile Admin Dashboard (`/dashboard/home`) |
| :---: | :---: |
| <img src="docs/screenshots/23-mobile-home.png" alt="Mobile Storefront" width="280" /> | <img src="docs/screenshots/24-mobile-admin.png" alt="Mobile Admin Dashboard" width="280" /> |

---

## Project Structure

```text
ShopVerse-master/
├── docs/
│   ├── assets/                   # Animated & static README logo assets + motion spec
│   └── screenshots/              # Playwright-captured screenshots of every route & role
├── frontend/                     # Angular 17 Client Application
│   ├── e2e/                      # Playwright E2E test suite & screenshot scripts
│   ├── src/app/
│   │   ├── components/           # Global navbar, footer, cart badge
│   │   ├── core/                 # Auth guards, HTTP interceptors, services, models, pipes
│   │   ├── layouts/              # User layout, Admin layout, Auth layout
│   │   ├── pages/                # Feature pages (Home, Products, Cart, Dashboard, etc.)
│   │   └── shared/               # Reusable UI components (Cards, Modals, Uploaders)
│   └── package.json
├── web api/                      # Express REST API Server
│   ├── config/                   # Prisma client, database & Redis config
│   ├── middlewares/              # JWT auth guard, error handler, upload middleware
│   ├── prisma/                   # Prisma schema & migrations
│   ├── routes/                   # Express route definitions
│   ├── services/                 # Business logic & database operations
│   ├── uploads/                  # Uploaded product, category, brand & user images
│   ├── utils/                    # Seeders, validators, API helpers, emailQueue, metrics
│   └── server.js                 # Application entry point
└── package.json                  # Root runner scripts
```

---

## Quick Start

### Prerequisites
- **Node.js** `v18+`
- **npm** `v9+`
- **PostgreSQL** running locally or in the cloud

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Variables
Create `web api/.env`:
```env
PORT=8000
NODE_ENV=development
BASE_URL=http://localhost:8000

DATABASE_URL="postgresql://postgres:yourpassword@localhost:5432/ecommerce?schema=public"

JWT_SECRET=your_super_secret_jwt_key
JWT_SECRET_KEY=your_super_secret_jwt_key
JWT_EXPIRE_TIME=90d
```

### 3. Setup the Database (Prisma)
```bash
cd "web api"
npm run db:generate
npm run db:push
npm run db:seed
```

### 4. Start Both Servers
From the repository root:
```bash
npm start
```
- **Storefront:** `http://localhost:4200`
- **Admin Dashboard:** `http://localhost:4200/dashboard`
- **REST API:** `http://localhost:8000/api/v1`

---

## End-to-End Testing (Playwright)

Run the full E2E test suite covering Guest routes, Standard User flows, Admin Dashboard tabs, API status monitoring, and Desktop/Mobile responsive checks:

```bash
cd frontend
npx playwright test --reporter=list
```

---

## License

This project is licensed under the **ISC License**.
