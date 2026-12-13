import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AddressService } from '../../core/service/address.service';
import { AddressModel } from '../../core/models/address/address.model';
import { WishlistService } from '../../core/service/wishlist.service';
import { OrdersService } from '../../core/service/orders.service';
import { AuthService } from '../../core/service/auth.service';
import { ApiKeysService, ApiKeyModel } from '../../core/service/api-keys.service';
import { NotifecationsService } from '../../core/service/notifecations.service';
import { RawProductModel } from '../../core/models/products/raw-product.model';
import { OrderModel } from '../../core/models/orders/order.model';
import { ImageUrlPipe } from '../../core/pipes/image-url.pipe';
import { AppCurrencyPipe } from '../../core/pipes/app-currency.pipe';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink, ImageUrlPipe, AppCurrencyPipe],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss'
})
export class ProfileComponent implements OnInit {
  activeTab: 'favorites' | 'addresses' | 'orders' | 'account' | 'apikeys' = 'favorites';

  // User profile & Account settings
  currentUser: any = null;
  profileForm!: FormGroup;
  passwordForm!: FormGroup;
  selectedAvatarFile: File | null = null;
  avatarPreview: string | null = null;
  savingProfile = false;
  savingPassword = false;
  deactivating = false;

  // Favorites
  wishlistItems: RawProductModel[] = [];
  wishlistLoading = false;

  // Addresses CRUD (DB-backed isDefault)
  addresses: AddressModel[] = [];
  addressLoading = false;
  showAddressForm = false;
  addressForm!: FormGroup;
  editingAddressId: string | null = null;

  // Orders History
  orders: OrderModel[] = [];
  ordersLoading = false;

  // Developer API Keys
  apiKeys: ApiKeyModel[] = [];
  apiKeysLoading = false;
  apiKeyName = '';
  apiKeyRoute = '/api/v1/products';
  apiKeyMethods: string[] = ['GET'];
  apiKeyExpiresAt = '';
  newlyCreatedKey: string | null = null;

  constructor(
    private _wishlist: WishlistService,
    private _address: AddressService,
    private _orders: OrdersService,
    private _auth: AuthService,
    private _apiKeys: ApiKeysService,
    private _toast: NotifecationsService
  ) {}

  ngOnInit(): void {
    this.initForms();
    this.loadProfile();
    this.switchTab('favorites');
  }

  initForms(): void {
    this.profileForm = new FormGroup({
      name: new FormControl('', [Validators.required, Validators.minLength(2)]),
      email: new FormControl('', [Validators.required, Validators.email]),
      phone: new FormControl('', [Validators.pattern(/^(\+?[0-9\s-]{8,18})?$/)]),
    });

    this.passwordForm = new FormGroup({
      currentPassword: new FormControl('', [Validators.required]),
      password: new FormControl('', [Validators.required, Validators.minLength(6), Validators.maxLength(64)]),
      passwordConfirm: new FormControl('', [Validators.required]),
    });

    this.addressForm = new FormGroup({
      alias: new FormControl('', [Validators.required]),
      city: new FormControl('', [Validators.required]),
      details: new FormControl('', [Validators.required]),
      phone: new FormControl('', [
        Validators.required,
        Validators.pattern(/^\+?[0-9\s-]{8,18}$/),
      ]),
      postalCode: new FormControl(''),
      isDefault: new FormControl(false),
    });
  }

  loadProfile(): void {
    this._auth.refreshUserRole().subscribe({
      next: (res) => {
        const user = res?.data;
        if (user) {
          this.currentUser = user;
          this.avatarPreview = user.profileImg || null;
          this.profileForm.patchValue({
            name: user.name || '',
            email: user.email || '',
            phone: user.phone || '',
          });
        }
      },
      error: () => {},
    });
  }

  switchTab(tab: 'favorites' | 'addresses' | 'orders' | 'account' | 'apikeys'): void {
    this.activeTab = tab;
    if (tab === 'favorites') this.loadWishlist();
    else if (tab === 'addresses') this.loadAddresses();
    else if (tab === 'orders') this.loadOrders();
    else if (tab === 'account') this.loadProfile();
    else if (tab === 'apikeys') this.loadApiKeys();
  }

  // --- Account Settings (updateMe, changeMyPassword, deleteMe) ---
  onAvatarChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      this.selectedAvatarFile = input.files[0];
      const reader = new FileReader();
      reader.onload = () => (this.avatarPreview = reader.result as string);
      reader.readAsDataURL(this.selectedAvatarFile);
    }
  }

  saveProfile(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    this.savingProfile = true;
    const formData = new FormData();
    formData.append('name', this.profileForm.value.name);
    formData.append('email', this.profileForm.value.email);
    if (this.profileForm.value.phone) formData.append('phone', this.profileForm.value.phone);
    if (this.selectedAvatarFile) formData.append('profileImg', this.selectedAvatarFile);

    this._auth.updateMyProfile(formData).subscribe({
      next: (res) => {
        this.savingProfile = false;
        this.selectedAvatarFile = null;
        if (res?.data) this.currentUser = res.data;
        this._toast.showSuccess('Profile Updated', 'Your account details have been saved.');
      },
      error: (err) => {
        this.savingProfile = false;
        this._toast.showError('Error', err?.error?.message || 'Failed to update profile.');
      },
    });
  }

  changePassword(): void {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    const { currentPassword, password, passwordConfirm } = this.passwordForm.value;
    if (password !== passwordConfirm) {
      this._toast.showError('Mismatch', 'New password and confirmation do not match.');
      return;
    }
    this.savingPassword = true;
    this._auth.changeMyPassword({ currentPassword, password, passwordConfirm }).subscribe({
      next: () => {
        this.savingPassword = false;
        this.passwordForm.reset();
        this._toast.showSuccess('Password Changed', 'Your password has been updated securely.');
      },
      error: (err) => {
        this.savingPassword = false;
        this._toast.showError('Error', err?.error?.message || 'Could not update password.');
      },
    });
  }

  deactivateAccount(): void {
    if (!confirm('Are you sure you want to deactivate your account? You will be signed out immediately.')) {
      return;
    }
    this.deactivating = true;
    this._auth.deactivateMyAccount().subscribe({
      next: () => {
        this.deactivating = false;
        this._toast.showSuccess('Account Deactivated', 'Your account has been deactivated.');
        this._auth.logout();
      },
      error: (err) => {
        this.deactivating = false;
        this._toast.showError('Error', err?.error?.message || 'Could not deactivate account.');
      },
    });
  }

  // --- API Keys ---
  loadApiKeys(): void {
    this.apiKeysLoading = true;
    this._apiKeys.list().subscribe({
      next: (res) => {
        this.apiKeys = res?.data || [];
        this.apiKeysLoading = false;
      },
      error: () => {
        this.apiKeysLoading = false;
      },
    });
  }

  toggleMethod(method: string): void {
    if (this.apiKeyMethods.includes(method)) {
      this.apiKeyMethods = this.apiKeyMethods.filter((m) => m !== method);
    } else {
      this.apiKeyMethods = [...this.apiKeyMethods, method];
    }
  }

  createApiKey(): void {
    if (!this.apiKeyName.trim() || this.apiKeyMethods.length === 0) {
      this._toast.showWarn('Required', 'Enter a key name (min 3 chars) and select at least one HTTP method.');
      return;
    }
    this._apiKeys
      .create({
        name: this.apiKeyName.trim(),
        expiresAt: this.apiKeyExpiresAt ? new Date(this.apiKeyExpiresAt).toISOString() : undefined,
        permissions: [{ route: this.apiKeyRoute.trim() || '*', methods: this.apiKeyMethods }],
      })
      .subscribe({
        next: (res) => {
          this.newlyCreatedKey = res.data?.key || null;
          this.apiKeyName = '';
          this.apiKeyExpiresAt = '';
          this._toast.showSuccess('API Key Created', 'Copy your secret key now — it is shown only once.');
          this.loadApiKeys();
        },
        error: (err) => {
          this._toast.showError('Error', err?.error?.message || 'Failed to create API key.');
        },
      });
  }

  copyApiKey(): void {
    if (this.newlyCreatedKey && typeof navigator !== 'undefined') {
      navigator.clipboard?.writeText(this.newlyCreatedKey);
      this._toast.showSuccess('Copied', 'API key copied to clipboard.');
    }
  }

  revokeApiKey(id: string): void {
    if (!confirm('Revoke this API key? Any integration using it will lose access immediately.')) return;
    this._apiKeys.revoke(id).subscribe({
      next: () => {
        this._toast.showSuccess('Revoked', 'API key revoked.');
        this.loadApiKeys();
      },
      error: (err) => this._toast.showError('Error', err?.error?.message || 'Failed to revoke API key.'),
    });
  }

  // --- Wishlist ---
  loadWishlist(): void {
    this.wishlistLoading = true;
    this._wishlist.getWishlist().subscribe({
      next: (res) => {
        this.wishlistItems = res.data || [];
        this.wishlistLoading = false;
      },
      error: (err) => {
        this._toast.showError('Error', err.error?.message || 'Failed to load wishlist.');
        this.wishlistLoading = false;
      }
    });
  }

  removeFromWishlist(productId: string): void {
    this._wishlist.removeFromWishlist(productId).subscribe({
      next: () => {
        this._toast.showSuccess('Success', 'Removed from favorites.');
        this.loadWishlist();
      },
      error: (err) => this._toast.showError('Error', err.error?.message || 'Failed to remove from wishlist.')
    });
  }

  // --- Addresses ---
  loadAddresses(): void {
    this.addressLoading = true;
    this._address.getAddresses().subscribe({
      next: (res) => {
        this.addresses = res.data || [];
        this.addressLoading = false;
      },
      error: (err) => {
        this._toast.showError('Error', err.error?.message || 'Failed to load addresses.');
        this.addressLoading = false;
      }
    });
  }

  openAddAddress(): void {
    this.editingAddressId = null;
    this.addressForm.reset({ isDefault: false });
    this.showAddressForm = true;
  }

  openEditAddress(address: any): void {
    this.editingAddressId = address._id || address.id || null;
    this.addressForm.patchValue({
      alias: address.alias || '',
      city: address.city || '',
      details: address.details || '',
      phone: address.phone || '',
      postalCode: address.postalCode || '',
      isDefault: Boolean(address.isDefault),
    });
    this.showAddressForm = true;
  }

  closeAddressForm(): void {
    this.showAddressForm = false;
    this.addressForm.reset();
    this.editingAddressId = null;
  }

  saveAddress(): void {
    if (this.addressForm.invalid) {
      this.addressForm.markAllAsTouched();
      return;
    }

    const payload = this.addressForm.value;
    const req$ = this.editingAddressId
      ? this._address.updateAddress(this.editingAddressId, payload)
      : this._address.addAddress(payload);

    req$.subscribe({
      next: () => {
        this._toast.showSuccess('Success', this.editingAddressId ? 'Address updated.' : 'Address added.');
        this.closeAddressForm();
        this.loadAddresses();
      },
      error: (err) => this._toast.showError('Error', err.error?.message || 'Failed to save address.'),
    });
  }

  removeAddress(addressId: string): void {
    if (!confirm('Are you sure you want to delete this address?')) return;
    this._address.removeAddress(addressId).subscribe({
      next: () => {
        this._toast.showSuccess('Success', 'Address deleted.');
        this.loadAddresses();
      },
      error: (err) => this._toast.showError('Error', err.error?.message || 'Failed to delete address.'),
    });
  }

  setDefaultAddress(addr: any): void {
    const id = addr._id || addr.id;
    this._address
      .updateAddress(id, {
        alias: addr.alias,
        details: addr.details,
        city: addr.city,
        phone: addr.phone,
        postalCode: addr.postalCode,
        isDefault: true,
      } as any)
      .subscribe({
        next: () => {
          this._toast.showSuccess('Success', 'Default shipping address updated.');
          this.loadAddresses();
        },
        error: (err) => this._toast.showError('Error', err.error?.message || 'Could not set default address.'),
      });
  }

  // --- Orders ---
  loadOrders(): void {
    this.ordersLoading = true;
    this._orders.getOrders().subscribe({
      next: (res) => {
        this.orders = res.data || [];
        this.ordersLoading = false;
      },
      error: (err) => {
        this._toast.showError('Error', err.error?.message || 'Failed to load order history.');
        this.ordersLoading = false;
      }
    });
  }
}
