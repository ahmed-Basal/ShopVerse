import { CommonModule } from '@angular/common';
import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, switchMap, of } from 'rxjs';
import { CartService } from '../../core/service/cart.service';
import { UserDataService } from '../../core/service/user-data.service';
import { AuthService } from '../../core/service/auth.service';
import { NotificationService } from '../../core/service/notification.service';
import { NotifecationsService } from '../../core/service/notifecations.service';
import { ProductsService } from '../../core/service/products.service';
import { ThemeService } from '../../core/service/theme.service';
import { I18nService } from '../../core/service/i18n.service';
import { NotificationModel } from '../../core/models/notification/notification.model';
import { ProductModel } from '../../core/models/products/product.model';
import { TranslatePipe } from '../../core/pipes/t.pipe';
import { AppCurrencyPipe } from '../../core/pipes/app-currency.pipe';
import { ImageUrlPipe } from '../../core/pipes/image-url.pipe';

@Component({
  selector: 'app-user-nav',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    RouterLinkActive,
    TranslatePipe,
    AppCurrencyPipe,
    ImageUrlPipe,
  ],
  templateUrl: './user-nav.component.html',
  styleUrls: [],
})
export class UserNavComponent implements OnInit, OnDestroy {
  username: string = '';
  userRole: string = '';
  isAdmin: boolean = false;
  cartCount: number = 0;
  isLoggedIn: boolean = false;
  isEmailVerified: boolean = true;
  resendingVerification: boolean = false;
  unreadNotificationsCount: number = 0;
  notificationsList: NotificationModel[] = [];
  showNotificationsDropdown: boolean = false;
  showUserMenu: boolean = false;
  mobileMenuOpen: boolean = false;

  // Global search with live autocomplete
  globalSearchQuery: string = '';
  searchResults: ProductModel[] = [];
  showSearchDropdown: boolean = false;
  private searchSubject = new Subject<string>();

  constructor(
    private _userData: UserDataService,
    private _cart: CartService,
    private _auth: AuthService,
    private _notification: NotificationService,
    private _toast: NotifecationsService,
    private _products: ProductsService,
    public theme: ThemeService,
    public i18n: I18nService,
    private router: Router
  ) {}

  @HostListener('document:click')
  onDocumentClick(): void {
    this.showUserMenu = false;
    this.showNotificationsDropdown = false;
    this.showSearchDropdown = false;
  }

  ngOnInit() {
    this.getUserName();
    this.getUserCartCount();

    this._auth.isLoggedIn$.subscribe((loggedIn) => {
      this.isLoggedIn = loggedIn;
      this.syncUserRole();
    });

    this._auth.currentUser$.subscribe((user) => {
      this.isEmailVerified = user ? user.isEmailVerified !== false : true;
    });

    this._notification.unreadCount$.subscribe((count) => {
      this.unreadNotificationsCount = count;
    });

    this._notification.notifications$.subscribe((list) => {
      this.notificationsList = list;
    });

    this.searchSubject
      .pipe(
        debounceTime(280),
        distinctUntilChanged(),
        switchMap((term) => {
          const clean = term.trim();
          if (clean.length < 2) return of({ products: [] });
          return this._products.getProducts({ keyword: clean, limit: 5 });
        })
      )
      .subscribe({
        next: (res: any) => {
          this.searchResults = res?.products || [];
          this.showSearchDropdown = this.globalSearchQuery.trim().length >= 2;
        },
        error: () => {
          this.searchResults = [];
        },
      });
  }

  ngOnDestroy(): void {
    this.searchSubject.complete();
  }

  onGlobalSearchInput(val: string): void {
    this.globalSearchQuery = val;
    if (val.trim().length < 2) {
      this.searchResults = [];
      this.showSearchDropdown = false;
      return;
    }
    this.searchSubject.next(val);
  }

  submitGlobalSearch(): void {
    const kw = this.globalSearchQuery.trim();
    this.showSearchDropdown = false;
    this.mobileMenuOpen = false;
    this.router.navigate(['/products'], { queryParams: kw ? { keyword: kw } : {} });
  }

  selectSearchResult(product: ProductModel): void {
    this.showSearchDropdown = false;
    this.globalSearchQuery = '';
    this.router.navigate(['/details', product.id || product._id]);
  }

  resendVerification(): void {
    this.resendingVerification = true;
    this._auth.resendVerificationEmail().subscribe({
      next: () => {
        this.resendingVerification = false;
        this._toast.showSuccess('Verification Sent', 'Please check your inbox for the verification link.');
      },
      error: (err) => {
        this.resendingVerification = false;
        this._toast.showError('Error', err?.error?.message || 'Could not resend verification email.');
      },
    });
  }

  syncUserRole(): void {
    if (typeof window !== 'undefined') {
      this.userRole = localStorage.getItem('userRole') || 'customer';
      this.isAdmin = this.userRole === 'admin' || this.userRole === 'manager';
    }
  }

  getUserName(): void {
    this._userData.userName.subscribe((next) => {
      this.username = next || (typeof window !== 'undefined' ? localStorage.getItem('username') || '' : '');
      this.syncUserRole();
    });
  }

  getUserCartCount(): void {
    this._cart.countOfCart.subscribe((next) => (this.cartCount = next));
  }

  toggleUserMenu(event?: Event): void {
    if (event) event.stopPropagation();
    this.showUserMenu = !this.showUserMenu;
    if (this.showUserMenu) {
      this.showNotificationsDropdown = false;
      this.showSearchDropdown = false;
    }
  }

  closeUserMenu(): void {
    this.showUserMenu = false;
  }

  toggleNotifications(event?: Event): void {
    if (event) event.stopPropagation();
    this.showNotificationsDropdown = !this.showNotificationsDropdown;
    if (this.showNotificationsDropdown) {
      this.showUserMenu = false;
      this.showSearchDropdown = false;
    }
  }

  openNotification(notif: NotificationModel): void {
    if (!notif.read) {
      this._notification.markAsRead(notif.id);
    }
    this.showNotificationsDropdown = false;
    if (notif.link) {
      this.router.navigateByUrl(notif.link);
    }
  }

  toggleMobileMenu(): void {
    this.mobileMenuOpen = !this.mobileMenuOpen;
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen = false;
  }

  markNotificationsRead(): void {
    this._notification.markAllAsRead();
  }

  logout(): void {
    this.showNotificationsDropdown = false;
    this.showUserMenu = false;
    this.mobileMenuOpen = false;
    this._auth.logout();
  }
}
