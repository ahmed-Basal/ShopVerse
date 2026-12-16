import { environment } from '../../../environments/environment';

export const baseUrl = environment.apiUrl;
export const IMAGES_BASE_URL = baseUrl;
export const STRIPE_PUBLISHABLE_KEY = environment.stripePublishableKey;

export const API_ENDPOINTS = {
  // Authentication & Password Reset Endpoints
  LOGIN: `${baseUrl}/api/v1/auth/login`,
  SIGNUP: `${baseUrl}/api/v1/auth/signup`,
  REFRESH: `${baseUrl}/api/v1/auth/refresh`,
  LOGOUT: `${baseUrl}/api/v1/auth/logout`,
  VERIFY_EMAIL: `${baseUrl}/api/v1/auth/verify-email`,
  RESEND_VERIFICATION: `${baseUrl}/api/v1/auth/resend-verification`,
  FORGOT_PASSWORD: `${baseUrl}/api/v1/auth/forgotPassword`,
  VERIFY_RESET_CODE: `${baseUrl}/api/v1/auth/verifyResetCode`,
  RESET_PASSWORD: `${baseUrl}/api/v1/auth/resetPassword`,

  // Catalog Endpoints
  PRODUCTS: `${baseUrl}/api/v1/products`,
  ADMIN_PRODUCTS: `${baseUrl}/api/v1/products`,
  CATEGORIES: `${baseUrl}/api/v1/categories`,
  ADMIN_CATEGORIES: `${baseUrl}/api/v1/categories`,
  SUBCATEGORIES: `${baseUrl}/api/v1/subcategories`,
  ADMIN_SUBCATEGORIES: `${baseUrl}/api/v1/subcategories`,
  BRANDS: `${baseUrl}/api/v1/brands`,
  REVIEWS: `${baseUrl}/api/v1/reviews`,

  // Account & Commerce Endpoints
  USERS: `${baseUrl}/api/v1/users`,
  CART: `${baseUrl}/api/v1/cart`,
  ORDERS: `${baseUrl}/api/v1/orders`,
  WISHLIST: `${baseUrl}/api/v1/wishlist`,
  ADDRESSES: `${baseUrl}/api/v1/addresses`,
  COUPONS: `${baseUrl}/api/v1/coupons`,
  API_KEYS: `${baseUrl}/api/v1/apikeys`,
  NOTIFICATIONS: `${baseUrl}/api/v1/notifications`,
  UPLOAD: `${baseUrl}/api/v1/upload`,

  // Dashboard & Ops Endpoints
  STATS: `${baseUrl}/api/v1/dashboard/stats`,
  ANALYTICS: `${baseUrl}/api/v1/dashboard/analytics`,
  EXPORT: `${baseUrl}/api/v1/dashboard/export`,
  AUDIT_LOGS: `${baseUrl}/api/v1/audit-logs`,

  // Multi-Tenant SaaS, Dual Stripe Billing & B2B Organizations
  TENANTS: `${baseUrl}/api/v1/tenants`,
  BILLING: `${baseUrl}/api/v1/billing`,
  ORGANIZATIONS: `${baseUrl}/api/v1/organizations`,
};
