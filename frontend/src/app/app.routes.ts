import { Routes } from '@angular/router';
import { adminGuard } from './core/guards/admin.guard';
import { superAdminGuard } from './core/guards/super-admin.guard';
import { authGuard } from './core/guards/auth.guard';
import { myDetailsResolver } from './core/guards/my-details.resolver';
import { registerGuard } from './core/guards/register.guard';

export const routes: Routes = [
  // ── User Layout & Customer Pages ──
  {
    path: '',
    loadComponent: () =>
      import('./layouts/user-layout/user-layout.component').then(
        (c) => c.UserLayoutComponent
      ),
    children: [
      { path: '', redirectTo: 'home', pathMatch: 'full' },
      {
        path: 'home',
        title: 'ShopVerse — Modern E-Commerce Storefront',
        loadComponent: () =>
          import('./pages/home/home.component').then((c) => c.HomeComponent),
      },
      {
        path: 'cart',
        title: 'Shopping Cart — ShopVerse',
        loadComponent: () =>
          import('./pages/cart/cart.component').then((c) => c.CartComponent),
        canActivate: [authGuard],
      },
      {
        path: 'wishlist',
        title: 'My Wishlist — ShopVerse',
        loadComponent: () =>
          import('./pages/wishlist/wishlist.component').then((c) => c.WishlistComponent),
        canActivate: [authGuard],
      },
      {
        path: 'products',
        title: 'All Products — ShopVerse',
        loadComponent: () =>
          import('./pages/products/products.component').then(
            (c) => c.ProductsComponent
          ),
      },
      {
        path: 'details/:id',
        title: 'Product Details — ShopVerse',
        loadComponent: () =>
          import('./pages/details/details.component').then(
            (c) => c.DetailsComponent
          ),
        resolve: { details: myDetailsResolver },
      },
      {
        path: 'categories',
        title: 'Categories — ShopVerse',
        loadComponent: () =>
          import('./pages/category/category.component').then(
            (c) => c.CategoryComponent
          ),
      },
      {
        path: 'categories/:id',
        title: 'Category Catalog — ShopVerse',
        loadComponent: () =>
          import('./pages/category-detail/category-detail.component').then(
            (c) => c.CategoryDetailComponent
          ),
      },
      {
        path: 'brands',
        title: 'Brands — ShopVerse',
        loadComponent: () =>
          import('./pages/brands/brands.component').then(
            (c) => c.BrandsComponent
          ),
      },
      {
        path: 'brands/:id',
        title: 'Brand Catalog — ShopVerse',
        loadComponent: () =>
          import('./pages/brand-products/brand-products.component').then(
            (c) => c.BrandProductsComponent
          ),
      },
      {
        path: 'saas',
        title: 'SaaS Storefronts & Onboarding — ShopVerse',
        loadComponent: () =>
          import('./pages/saas-hub/saas-hub.component').then(
            (c) => c.SaasHubComponent
          ),
      },
      {
        path: 'specificCategory/:type',
        title: 'Category — ShopVerse',
        loadComponent: () =>
          import('./pages/specific-category/specific-category.component').then(
            (c) => c.SpecificCategoryComponent
          ),
      },
      {
        path: 'profile',
        title: 'My Profile — ShopVerse',
        loadComponent: () =>
          import('./pages/profile/profile.component').then(
            (c) => c.ProfileComponent
          ),
        canActivate: [authGuard],
      },
      {
        path: 'orders',
        title: 'My Orders — ShopVerse',
        loadComponent: () =>
          import('./pages/order-confirmation/order-confirmation.component').then(
            (c) => c.OrderConfirmationComponent
          ),
        canActivate: [authGuard],
      },
      {
        path: 'orders/:id',
        title: 'Order Receipt & Tracking — ShopVerse',
        loadComponent: () =>
          import('./pages/order-detail/order-detail.component').then(
            (c) => c.OrderDetailComponent
          ),
        canActivate: [authGuard],
      },
      {
        path: 'faq',
        title: 'FAQ — ShopVerse',
        data: { pageKey: 'faq' },
        loadComponent: () =>
          import('./pages/static-pages/static-page.component').then((c) => c.StaticPageComponent),
      },
      {
        path: 'shipping',
        title: 'Shipping Information — ShopVerse',
        data: { pageKey: 'shipping' },
        loadComponent: () =>
          import('./pages/static-pages/static-page.component').then((c) => c.StaticPageComponent),
      },
      {
        path: 'returns',
        title: 'Returns Policy — ShopVerse',
        data: { pageKey: 'returns' },
        loadComponent: () =>
          import('./pages/static-pages/static-page.component').then((c) => c.StaticPageComponent),
      },
      {
        path: 'privacy',
        title: 'Privacy Policy — ShopVerse',
        data: { pageKey: 'privacy' },
        loadComponent: () =>
          import('./pages/static-pages/static-page.component').then((c) => c.StaticPageComponent),
      },
      {
        path: '404',
        title: 'Page Not Found — ShopVerse',
        loadComponent: () =>
          import('./pages/not-found/not-found.component').then((c) => c.NotFoundComponent),
      },
    ],
  },

  // ── Authentication Layout & Child Pages ──
  {
    path: '',
    loadComponent: () =>
      import('./layouts/auth-layout/auth-layout.component').then(
        (c) => c.AuthLayoutComponent
      ),
    children: [
      {
        path: 'register',
        title: 'Create Account — ShopVerse',
        loadComponent: () =>
          import('./pages/register/register.component').then(
            (c) => c.RegisterComponent
          ),
        canDeactivate: [registerGuard],
      },
      {
        path: 'login',
        title: 'Sign In — ShopVerse',
        loadComponent: () =>
          import('./pages/login/login.component').then((c) => c.LoginComponent),
      },
      {
        path: 'verify-email/:token',
        title: 'Verify Email — ShopVerse',
        loadComponent: () =>
          import('./pages/verify-email/verify-email.component').then(
            (c) => c.VerifyEmailComponent
          ),
      },
      {
        path: 'forgot-password',
        title: 'Forgot Password — ShopVerse',
        loadComponent: () =>
          import('./pages/forgot-password/forgot-password.component').then(
            (c) => c.ForgotPasswordComponent
          ),
      },
      {
        path: 'verify-code',
        title: 'Verify Reset Code — ShopVerse',
        loadComponent: () =>
          import('./pages/verify-code/verify-code.component').then(
            (c) => c.VerifyCodeComponent
          ),
      },
      {
        path: 'reset-password',
        title: 'Reset Password — ShopVerse',
        loadComponent: () =>
          import('./pages/reset-password/reset-password.component').then(
            (c) => c.ResetPasswordComponent
          ),
      },
    ],
  },

  // ── Admin Dashboard Layout & Child Pages ──
  {
    path: 'dashboard',
    loadComponent: () =>
      import('./layouts/admin-layout/admin-layout.component').then(
        (c) => c.AdminLayoutComponent
      ),
    canActivate: [adminGuard],
    children: [
      { path: '', redirectTo: 'home', pathMatch: 'full' },
      {
        path: 'home',
        title: 'Admin Overview — ShopVerse',
        loadComponent: () =>
          import('./pages/dashboard-home/dashboard-home.component').then(
            (c) => c.DashboardHomeComponent
          ),
      },
      {
        path: 'products',
        title: 'Products Management — ShopVerse Admin',
        loadComponent: () =>
          import('./pages/products-management/products-management.component').then(
            (c) => c.ProductsManagementComponent
          ),
      },
      {
        path: 'categories',
        title: 'Categories Management — ShopVerse Admin',
        loadComponent: () =>
          import('./pages/categories-management/categories-management.component').then(
            (c) => c.CategoriesManagementComponent
          ),
      },
      {
        path: 'subcategories',
        title: 'Subcategories Management — ShopVerse Admin',
        loadComponent: () =>
          import('./pages/subcategories-management/subcategories-management.component').then(
            (c) => c.SubcategoriesManagementComponent
          ),
      },
      {
        path: 'brands',
        title: 'Brands Management — ShopVerse Admin',
        loadComponent: () =>
          import('./pages/brands-management/brands-management.component').then(
            (c) => c.BrandsManagementComponent
          ),
      },
      {
        path: 'orders',
        title: 'Orders Management — ShopVerse Admin',
        loadComponent: () =>
          import('./pages/orders-management/orders-management.component').then(
            (c) => c.OrdersManagementComponent
          ),
      },
      {
        path: 'reviews',
        title: 'Reviews Moderation — ShopVerse Admin',
        loadComponent: () =>
          import('./pages/reviews-management/reviews-management.component').then(
            (c) => c.ReviewsManagementComponent
          ),
      },
      {
        path: 'users',
        title: 'Users Management — ShopVerse Admin',
        canActivate: [superAdminGuard],
        loadComponent: () =>
          import('./pages/users-management/users-management.component').then(
            (c) => c.UsersManagementComponent
          ),
      },
      {
        path: 'coupons',
        title: 'Coupons Management — ShopVerse Admin',
        loadComponent: () =>
          import('./pages/coupons-management/coupons-management.component').then(
            (c) => c.CouponsManagementComponent
          ),
      },
      {
        path: 'billing',
        title: 'SaaS Billing & Plan Quotas — ShopVerse Admin',
        loadComponent: () =>
          import('./pages/billing-management/billing-management.component').then(
            (c) => c.BillingManagementComponent
          ),
      },
      {
        path: 'organizations',
        title: 'B2B Organizations — ShopVerse Admin',
        loadComponent: () =>
          import('./pages/organizations-management/organizations-management.component').then(
            (c) => c.OrganizationsManagementComponent
          ),
      },
      {
        path: 'audit-logs',
        title: 'Audit Logs — ShopVerse Admin',
        canActivate: [superAdminGuard],
        loadComponent: () =>
          import('./pages/audit-logs/audit-logs.component').then(
            (c) => c.AuditLogsComponent
          ),
      },
    ],
  },

  {
    path: '**',
    redirectTo: '404',
  },
];
