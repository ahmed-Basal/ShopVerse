import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type LangCode = 'en' | 'ar';

const DICTIONARY: Record<LangCode, Record<string, string>> = {
  en: {
    'nav.home': 'Home',
    'nav.products': 'Products',
    'nav.categories': 'Categories',
    'nav.brands': 'Brands',
    'nav.searchPlaceholder': 'Search products...',
    'nav.login': 'Sign In',
    'nav.register': 'Sign Up',
    'nav.profile': 'My Profile',
    'nav.orders': 'My Orders',
    'nav.wishlist': 'Wishlist',
    'nav.dashboard': 'Admin Console',
    'nav.logout': 'Sign Out',
    'nav.notifications': 'Notifications',
    'nav.markAllRead': 'Mark all read',
    'nav.noNotifications': 'No notifications yet',
    'banner.verifyEmail': 'Your email address is not verified yet.',
    'banner.resend': 'Resend verification email',
    'footer.quickLinks': 'Quick Links',
    'footer.support': 'Support',
    'footer.contact': 'Contact',
    'footer.faq': 'FAQ',
    'footer.shipping': 'Shipping Info',
    'footer.returns': 'Returns Policy',
    'footer.privacy': 'Privacy Policy',
    'products.filters': 'Filters',
    'products.clearFilters': 'Clear All',
    'products.category': 'Category',
    'products.brand': 'Brand',
    'products.priceRange': 'Price Range',
    'products.minRating': 'Minimum Rating',
    'products.inStockOnly': 'In Stock Only',
    'products.addToCart': 'Add to Cart',
    'products.outOfStock': 'Out of Stock',
    'orders.cancel': 'Cancel Order',
    'orders.printInvoice': 'Print Receipt',
    'orders.viewDetails': 'View Details',
  },
  ar: {
    'nav.home': 'الرئيسية',
    'nav.products': 'المنتجات',
    'nav.categories': 'الأقسام',
    'nav.brands': 'الماركات',
    'nav.searchPlaceholder': 'ابحث عن المنتجات...',
    'nav.login': 'تسجيل الدخول',
    'nav.register': 'حساب جديد',
    'nav.profile': 'حسابي',
    'nav.orders': 'طلباتي',
    'nav.wishlist': 'المفضلة',
    'nav.dashboard': 'لوحة التحكم',
    'nav.logout': 'تسجيل الخروج',
    'nav.notifications': 'الإشعارات',
    'nav.markAllRead': 'تحديد الكل كمقروء',
    'nav.noNotifications': 'لا توجد إشعارات بعد',
    'banner.verifyEmail': 'لم يتم تأكيد بريدك الإلكتروني بعد.',
    'banner.resend': 'إعادة إرسال رابط التأكيد',
    'footer.quickLinks': 'روابط سريعة',
    'footer.support': 'الدعم والمساعدة',
    'footer.contact': 'تواصل معنا',
    'footer.faq': 'الأسئلة الشائعة',
    'footer.shipping': 'معلومات الشحن',
    'footer.returns': 'سياسة الاسترجاع',
    'footer.privacy': 'سياسة الخصوصية',
    'products.filters': 'تصفية النتائج',
    'products.clearFilters': 'مسح الكل',
    'products.category': 'القسم',
    'products.brand': 'الماركة',
    'products.priceRange': 'نطاق السعر',
    'products.minRating': 'الحد الأدنى للتقييم',
    'products.inStockOnly': 'المتوفر فقط',
    'products.addToCart': 'أضف للسلة',
    'products.outOfStock': 'غير متوفر',
    'orders.cancel': 'إلغاء الطلب',
    'orders.printInvoice': 'طباعة الفاتورة',
    'orders.viewDetails': 'عرض التفاصيل',
  },
};

@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly STORAGE_KEY = 'shopverse_lang';
  lang$ = new BehaviorSubject<LangCode>('en');

  init(): void {
    if (typeof window === 'undefined') return;
    const saved = localStorage.getItem(this.STORAGE_KEY) as LangCode | null;
    this.setLang(saved === 'ar' ? 'ar' : 'en');
  }

  toggle(): void {
    this.setLang(this.lang$.value === 'en' ? 'ar' : 'en');
  }

  setLang(lang: LangCode): void {
    this.lang$.next(lang);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
      document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    }
    if (typeof window !== 'undefined') {
      localStorage.setItem(this.STORAGE_KEY, lang);
    }
  }

  t(key: string): string {
    return DICTIONARY[this.lang$.value]?.[key] || DICTIONARY.en[key] || key;
  }

  isRtl(): boolean {
    return this.lang$.value === 'ar';
  }
}
