import { CommonModule } from '@angular/common';
import { Component, HostListener } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/service/auth.service';
import { UserDataService } from '../../core/service/user-data.service';
import { NotificationService } from '../../core/service/notification.service';
import { ThemeService } from '../../core/service/theme.service';
import { I18nService } from '../../core/service/i18n.service';
import { NotificationModel } from '../../core/models/notification/notification.model';

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, CommonModule],
  templateUrl: './admin-layout.component.html',
  styleUrl: './admin-layout.component.scss',
})
export class AdminLayoutComponent {
  username: string = '';
  userRole: string = 'admin';
  isSuperAdmin: boolean = false;
  sidebarOpen: boolean = typeof window !== 'undefined' ? window.innerWidth >= 768 : true;
  unreadNotificationsCount: number = 0;
  notificationsList: NotificationModel[] = [];
  showNotifs: boolean = false;

  constructor(
    private _userData: UserDataService,
    private _auth: AuthService,
    private _notification: NotificationService,
    public theme: ThemeService,
    public i18n: I18nService,
    private router: Router
  ) {
    this._userData.userName.subscribe((name) => (this.username = name));
    this._auth.userRole$.subscribe((role) => {
      this.userRole = role || 'admin';
      this.isSuperAdmin = role === 'admin';
    });
    this._notification.unreadCount$.subscribe((c) => (this.unreadNotificationsCount = c));
    this._notification.notifications$.subscribe((list) => (this.notificationsList = list));
  }

  @HostListener('document:click')
  closeDropdowns(): void {
    this.showNotifs = false;
  }

  toggleNotifs(event: Event): void {
    event.stopPropagation();
    this.showNotifs = !this.showNotifs;
  }

  openNotif(notif: NotificationModel): void {
    if (!notif.read) this._notification.markAsRead(notif.id);
    this.showNotifs = false;
    if (notif.link) this.router.navigateByUrl(notif.link);
  }

  markAllRead(): void {
    this._notification.markAllAsRead();
  }

  toggleSidebar(): void {
    this.sidebarOpen = !this.sidebarOpen;
  }

  logout(): void {
    this._auth.logout();
  }
}
