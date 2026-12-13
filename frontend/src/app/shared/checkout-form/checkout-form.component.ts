import { Component, EventEmitter, OnInit, Output } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { AddressService } from '../../core/service/address.service';

@Component({
  selector: 'app-checkout-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './checkout-form.component.html',
  styleUrl: './checkout-form.component.scss'
})
export class CheckoutFormComponent implements OnInit {
  @Output() checkoutSubmit = new EventEmitter<{ shippingAddress: any; paymentMethod: string }>();
  @Output() close = new EventEmitter<void>();

  form!: FormGroup;
  savedAddresses: any[] = [];
  selectedAddressId: string | null = null;

  constructor(private _addressService: AddressService) {}

  ngOnInit(): void {
    this.form = new FormGroup({
      city: new FormControl('', [Validators.required]),
      details: new FormControl('', [Validators.required]),
      phone: new FormControl('', [
        Validators.required,
        Validators.pattern(/^\+?[0-9\s-]{8,18}$/)
      ]),
      postalCode: new FormControl(''),
      paymentMethod: new FormControl('cash', [Validators.required])
    });

    this._addressService.getAddresses().subscribe({
      next: (res: any) => {
        this.savedAddresses = res?.data || [];
        const def = this.savedAddresses.find((a) => a.isDefault) || this.savedAddresses[0];
        if (def) {
          this.selectSavedAddress(def);
        }
      },
      error: () => {},
    });
  }

  selectSavedAddress(addr: any): void {
    this.selectedAddressId = addr.id || addr._id;
    this.form.patchValue({
      city: addr.city || '',
      details: addr.details || '',
      phone: addr.phone || '',
      postalCode: addr.postalCode || '',
    });
  }

  useNewAddress(): void {
    this.selectedAddressId = null;
    this.form.patchValue({ city: '', details: '', phone: '', postalCode: '' });
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { city, details, phone, postalCode, paymentMethod } = this.form.value;
    this.checkoutSubmit.emit({
      shippingAddress: { city, details, phone, postalCode: postalCode || undefined },
      paymentMethod
    });
  }

  cancel(): void {
    this.close.emit();
  }
}
