import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { DashboardService } from '../../core/service/dashboard.service';
import { NotifecationsService } from '../../core/service/notifecations.service';
import { UserModel } from '../../core/models/auth/user.model';

@Component({
  selector: 'app-users-management',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './users-management.component.html',
  styleUrl: './users-management.component.scss',
})
export class UsersManagementComponent implements OnInit {
  users: UserModel[] = [];
  loading = false;
  searchTerm = '';
  roleFilter = '';

  // Create / Edit User Modal
  showModal = false;
  isEditMode = false;
  editingUserId = '';
  userForm!: FormGroup;

  // Reset Password Modal
  showPasswordModal = false;
  passwordTargetUser: any = null;
  newPassword = '';

  constructor(
    private _dashboardService: DashboardService,
    private _notifecationsService: NotifecationsService
  ) {
    this.initForm();
  }

  ngOnInit(): void {
    this.loadUsers();
  }

  initForm(): void {
    this.userForm = new FormGroup({
      name: new FormControl('', [Validators.required, Validators.minLength(3)]),
      email: new FormControl('', [Validators.required, Validators.email]),
      phone: new FormControl(''),
      role: new FormControl('user', [Validators.required]),
      active: new FormControl(true),
      password: new FormControl(''),
    });
  }

  loadUsers(): void {
    this.loading = true;
    this._dashboardService
      .getUsers(1, 100, this.searchTerm.trim() || undefined, this.roleFilter || undefined)
      .subscribe({
        next: (res) => {
          this.users = res.data || [];
          this.loading = false;
        },
        error: () => {
          this._notifecationsService.showError('Error', 'Failed to load users list');
          this.loading = false;
        },
      });
  }

  openCreateModal(): void {
    this.isEditMode = false;
    this.editingUserId = '';
    this.userForm.reset({ role: 'user', active: true, name: '', email: '', phone: '', password: '' });
    this.userForm.get('password')?.setValidators([Validators.required, Validators.minLength(6)]);
    this.userForm.get('password')?.updateValueAndValidity();
    this.showModal = true;
  }

  openEditModal(user: any): void {
    this.isEditMode = true;
    this.editingUserId = user.id || user._id;
    this.userForm.get('password')?.clearValidators();
    this.userForm.get('password')?.updateValueAndValidity();
    this.userForm.patchValue({
      name: user.name || '',
      email: user.email || '',
      phone: user.phone || '',
      role: user.role || 'user',
      active: user.active !== false,
      password: '',
    });
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
  }

  saveUser(): void {
    if (this.userForm.invalid) {
      this.userForm.markAllAsTouched();
      return;
    }
    const val = this.userForm.value;
    if (this.isEditMode) {
      const payload = {
        name: val.name,
        email: val.email,
        phone: val.phone || undefined,
        role: val.role,
        active: Boolean(val.active),
      };
      this._dashboardService.updateUser(this.editingUserId, payload).subscribe({
        next: () => {
          this._notifecationsService.showSuccess('Updated', 'User updated successfully.');
          this.closeModal();
          this.loadUsers();
        },
        error: (err) => this._notifecationsService.showError('Error', err?.error?.message || 'Failed to update user'),
      });
    } else {
      const payload = {
        name: val.name,
        email: val.email,
        phone: val.phone || undefined,
        role: val.role,
        password: val.password,
        passwordConfirm: val.password,
      };
      this._dashboardService.createUser(payload).subscribe({
        next: () => {
          this._notifecationsService.showSuccess('Created', 'User created successfully.');
          this.closeModal();
          this.loadUsers();
        },
        error: (err) => this._notifecationsService.showError('Error', err?.error?.message || 'Failed to create user'),
      });
    }
  }

  openResetPassword(user: any): void {
    this.passwordTargetUser = user;
    this.newPassword = '';
    this.showPasswordModal = true;
  }

  submitResetPassword(): void {
    if (!this.passwordTargetUser || this.newPassword.length < 6) {
      this._notifecationsService.showWarn('Invalid', 'Password must be at least 6 characters.');
      return;
    }
    const id = this.passwordTargetUser.id || this.passwordTargetUser._id;
    this._dashboardService.changeUserPassword(id, { password: this.newPassword }).subscribe({
      next: () => {
        this._notifecationsService.showSuccess('Password Reset', `Password updated for ${this.passwordTargetUser.email}.`);
        this.showPasswordModal = false;
        this.passwordTargetUser = null;
      },
      error: (err) => this._notifecationsService.showError('Error', err?.error?.message || 'Password reset failed.'),
    });
  }

  deleteUser(id: string): void {
    if (!id) return;
    if (confirm('Are you sure you want to permanently delete this user?')) {
      this.loading = true;
      this._dashboardService.deleteUser(id).subscribe({
        next: () => {
          this._notifecationsService.showSuccess('Deleted', 'User deleted successfully');
          this.loadUsers();
        },
        error: (err) => {
          this._notifecationsService.showError('Error', err.error?.message || 'Failed to delete user');
          this.loading = false;
        },
      });
    }
  }
}
