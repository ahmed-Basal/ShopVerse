import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CouponsService, CouponModel } from '../../core/service/coupons.service';
import { NotifecationsService } from '../../core/service/notifecations.service';

@Component({
  selector: 'app-coupons-management',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './coupons-management.component.html',
  styleUrl: './coupons-management.component.scss',
})
export class CouponsManagementComponent implements OnInit {
  coupons: CouponModel[] = [];
  loading = false;
  showForm = false;
  isEditMode = false;
  editingCouponId = '';
  couponForm!: FormGroup;

  constructor(
    private _coupons: CouponsService,
    private _toast: NotifecationsService
  ) {
    this.initForm();
  }

  ngOnInit(): void {
    this.loadCoupons();
  }

  initForm(): void {
    this.couponForm = new FormGroup({
      name: new FormControl('', [Validators.required, Validators.minLength(3)]),
      discountType: new FormControl('percentage', [Validators.required]),
      discount: new FormControl(10, [Validators.required, Validators.min(1)]),
      expire: new FormControl('', [Validators.required]),
      maxUses: new FormControl(null),
      perUserLimit: new FormControl(1),
      minOrderAmount: new FormControl(null),
      maxDiscountAmount: new FormControl(null),
      isActive: new FormControl(true),
    });
  }

  loadCoupons(): void {
    this.loading = true;
    this._coupons.getAll(1, 100).subscribe({
      next: (res) => {
        this.coupons = res.data || [];
        this.loading = false;
      },
      error: () => {
        this._toast.showError('Error', 'Failed to load coupons.');
        this.loading = false;
      },
    });
  }

  openAddForm(): void {
    this.isEditMode = false;
    this.editingCouponId = '';
    this.couponForm.reset({
      name: '',
      discountType: 'percentage',
      discount: 10,
      expire: '',
      maxUses: null,
      perUserLimit: 1,
      minOrderAmount: null,
      maxDiscountAmount: null,
      isActive: true,
    });
    this.showForm = true;
  }

  openEditForm(c: CouponModel): void {
    this.isEditMode = true;
    this.editingCouponId = c.id || c._id || '';
    const dateStr = c.expire ? new Date(c.expire).toISOString().slice(0, 10) : '';
    this.couponForm.patchValue({
      name: c.name,
      discountType: c.discountType || 'percentage',
      discount: c.discount,
      expire: dateStr,
      maxUses: c.maxUses ?? null,
      perUserLimit: c.perUserLimit ?? 1,
      minOrderAmount: c.minOrderAmount ?? null,
      maxDiscountAmount: c.maxDiscountAmount ?? null,
      isActive: c.isActive !== false,
    });
    this.showForm = true;
  }

  closeForm(): void {
    this.showForm = false;
  }

  saveCoupon(): void {
    if (this.couponForm.invalid) {
      this.couponForm.markAllAsTouched();
      return;
    }
    const v = this.couponForm.value;
    const payload: any = {
      name: v.name.trim().toUpperCase(),
      discountType: v.discountType,
      discount: Number(v.discount),
      expire: new Date(v.expire).toISOString(),
      maxUses: v.maxUses ? Number(v.maxUses) : null,
      perUserLimit: v.perUserLimit ? Number(v.perUserLimit) : null,
      minOrderAmount: v.minOrderAmount ? Number(v.minOrderAmount) : null,
      maxDiscountAmount: v.maxDiscountAmount ? Number(v.maxDiscountAmount) : null,
      isActive: Boolean(v.isActive),
    };

    const req$ = this.isEditMode
      ? this._coupons.update(this.editingCouponId, payload)
      : this._coupons.create(payload);

    req$.subscribe({
      next: () => {
        this._toast.showSuccess('Success', this.isEditMode ? 'Coupon updated.' : 'Coupon created.');
        this.closeForm();
        this.loadCoupons();
      },
      error: (err) => this._toast.showError('Error', err?.error?.message || 'Failed to save coupon.'),
    });
  }

  deleteCoupon(id: string): void {
    if (!confirm('Delete this coupon?')) return;
    this._coupons.delete(id).subscribe({
      next: () => {
        this._toast.showSuccess('Deleted', 'Coupon deleted.');
        this.loadCoupons();
      },
      error: (err) => this._toast.showError('Error', err?.error?.message || 'Failed to delete coupon.'),
    });
  }

  isExpired(dateStr: string): boolean {
    return new Date(dateStr) < new Date();
  }
}
