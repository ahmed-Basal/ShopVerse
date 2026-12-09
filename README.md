<div align="center">

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="docs/assets/shopverse-logo-animated.gif" />
  <img src="docs/assets/shopverse-logo-static.png" alt="ShopVerse — Full-Stack E-Commerce Platform" width="460" height="110" />
</picture>

**A full-stack e-commerce storefront and role-based admin platform built with Angular 17, Tailwind CSS, Node.js/Express, PostgreSQL, and Prisma ORM.**

[![Angular 17](https://img.shields.io/badge/Angular-17-DD0031?style=flat-square&logo=angular&logoColor=white)](https://angular.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-0F6B50?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Node.js & Express](https://img.shields.io/badge/Node.js-Express-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![PostgreSQL & Prisma](https://img.shields.io/badge/PostgreSQL-Prisma_ORM-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.prisma.io/)
[![Playwright E2E](https://img.shields.io/badge/E2E_Tests-Playwright-2EAD33?style=flat-square&logo=playwright&logoColor=white)](https://playwright.dev/)

<br />

<img src="docs/screenshots/01-home.png" alt="ShopVerse Light Editorial Storefront Home" width="100%" />

</div>

---

## Overview

ShopVerse delivers a complete, ready-to-run commerce stack in a single repository:

- **Light Editorial Storefront (`frontend/`)** — Clean `#F6F5F1` canvas, deep forest emerald (`#0F6B50`) accents, and `Bricolage Grotesque` + `Manrope` typography across desktop, tablet, and mobile viewports. Includes live search, sorting, category/subcategory/brand browsing, product reviews, wishlists, saved addresses, coupon codes, and Stripe + Cash-on-Delivery checkout.
- **Role-Based Admin Dashboard (`/dashboard`)** — Full operational console covering overview metrics, products (with Multer/Sharp image uploads), categories, subcategories, brands, order fulfillment (paid/delivered state transitions), user & role management, and discount coupons.
- **PostgreSQL + Prisma REST API (`web api/`)** — Modular Express API with JWT authentication, password reset workflow, input validation, centralized error handling, nested database seeding, and automated Playwright end-to-end verification.

---

## Roles & Access Control (RBAC)

Access is enforced across both Angular route guards (`authGuard`, `adminGuard`, `superAdminGuard`) and Express API middleware (`protect`, `allowedTo`).

| Role | Seeded Demo Account | Storefront | Cart, Wishlist, Profile & Orders | Admin Dashboard (`/dashboard`) | API Privileges |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Guest** | — | Full read access (`/home`, `/products`, `/details/:id`, `/categories`, `/brands`) | Redirected to `/login` | Redirected to `/login` | Public `GET` catalog & auth endpoints |
| **`user`** (Customer) | `ahmed@gmail.com` / `userpassword123` | Full access | Full access (Cart, Wishlist, Addresses, Checkout, Orders, Reviews) | Blocked (redirected to `/home`) | Customer endpoints + own profile, orders & reviews |
| **`manager`** (Store Manager) | `manager@gmail.com` / `managerpassword123` | Full access | Full access | Access to **7 management views** (blocked from `/dashboard/users` via `superAdminGuard`) | Catalog, order & coupon management endpoints |
| **`admin`** (Administrator) | `admin@gmail.com` / `adminpassword123` | Full access | Full access | **Full access** to all 8 management views including `/dashboard/users` | Full CRUD across products, taxonomy, orders, users, coupons & API keys |

---

## Visual Tour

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

### 4. Admin Dashboard (`/dashboard`)

| Overview (`/dashboard/home`) | Products (`/dashboard/products`) |
| :---: | :---: |
| <img src="docs/screenshots/15-admin-overview.png" alt="Admin Overview" width="100%" /> | <img src="docs/screenshots/16-admin-products.png" alt="Admin Products" width="100%" /> |

| Categories (`/dashboard/categories`) | Subcategories (`/dashboard/subcategories`) |
| :---: | :---: |
| <img src="docs/screenshots/17-admin-categories.png" alt="Admin Categories" width="100%" /> | <img src="docs/screenshots/18-admin-subcategories.png" alt="Admin Subcategories" width="100%" /> |

| Brands (`/dashboard/brands`) | Orders (`/dashboard/orders`) |
| :---: | :---: |
| <img src="docs/screenshots/19-admin-brands.png" alt="Admin Brands" width="100%" /> | <img src="docs/screenshots/20-admin-orders.png" alt="Admin Orders" width="100%" /> |

| Users (`/dashboard/users` — `admin` only) | Coupons (`/dashboard/coupons`) |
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
│   ├── assets/                   # Animated & static Light Editorial README logo + motion spec
│   └── screenshots/              # Playwright-captured screenshots of every route & viewport
├── frontend/                     # Angular 17 + Tailwind CSS Client Application
│   ├── e2e/                      # Playwright E2E suite & automated screenshot capture script
│   ├── src/app/
│   │   ├── components/           # Global navbar, auth navbar, footer
│   │   ├── core/                 # Route guards (auth/admin/superAdmin), interceptors, services, models, pipes
│   │   ├── layouts/              # User layout, Admin layout, Auth layout
│   │   ├── pages/                # Storefront, Auth, Customer & Admin management pages
│   │   └── shared/               # Reusable UI components (Product Card, Checkout Modal, Image Uploader)
│   ├── tailwind.config.js        # Light Editorial design tokens & semantic color palette
│   └── package.json
├── web api/                      # Node.js / Express REST API Server
│   ├── config/                   # Prisma client, PostgreSQL & Redis config
│   ├── middlewares/              # JWT auth, validation & global error middleware
│   ├── prisma/                   # Prisma schema & migrations
│   ├── routes/                   # REST route definitions (/api/v1/*)
│   ├── services/                 # Business logic & Prisma data access
│   ├── uploads/                  # Stored product, category, brand & user media
│   ├── utils/                    # Nested seeder, validators, API helpers, email queue, metrics
│   └── server.js                 # Express server entry point
└── package.json                  # Root monorepo runner scripts
```

---

## Quick Start

### Prerequisites

- **Node.js** `v18+` and **npm** `v9+`
- **PostgreSQL** running locally or hosted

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

| Variable | Required | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | Yes | PostgreSQL connection string used by Prisma |
| `JWT_SECRET` / `JWT_SECRET_KEY` | Yes | Secret key used to sign and verify JWT tokens |
| `JWT_EXPIRE_TIME` | No | Token expiry duration (default: `90d`) |
| `PORT` | No | Express API port (default: `8000`) |
| `BASE_URL` | No | Base URL for serving uploaded images (default: `http://localhost:8000`) |
| `STRIPE_SECRET` / `STRIPE_WEBHOOK_SECRET` | No | Required only for live Stripe Checkout sessions & webhooks |

### 3. Initialize & Seed the Database

```bash
cd "web api"
npm run db:generate
npm run db:push
npm run db:seed
```

> Use `npm run db:reset` to wipe and re-seed demo users, categories, subcategories, brands, products, reviews, and coupons (`DISCOUNT10`).

### 4. Start Both Servers

From the repository root:

```bash
npm start
```

| Service | URL |
| :--- | :--- |
| **Customer Storefront** | `http://localhost:4200` |
| **Admin Dashboard** | `http://localhost:4200/dashboard` |
| **REST API** | `http://localhost:8000/api/v1` |

---

## Testing & Screenshot Automation

### Run End-to-End Tests (Playwright)

Covers guest browsing, auth flows, full customer journey (wishlist, reviews, cart, coupons, checkout, orders, profile/addresses), manager & admin RBAC, admin CRUD, and desktop/tablet/mobile responsive overflow checks:

```bash
cd frontend
npx playwright test --reporter=list
```

### Regenerate README Screenshots

With both servers running on `localhost:4200` and `localhost:8000`:

```bash
cd frontend
node e2e/capture-screenshots.mjs
```

---

## License

This project is licensed under the **ISC License**.
