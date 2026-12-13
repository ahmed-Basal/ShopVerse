import { Component, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastModule } from 'primeng/toast';
import { ThemeService } from './core/service/theme.service';
import { I18nService } from './core/service/i18n.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, ToastModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent implements OnInit {
  title = 'ShopVerse';

  constructor(
    private _theme: ThemeService,
    private _i18n: I18nService
  ) {}

  ngOnInit(): void {
    this._theme.init();
    this._i18n.init();
  }
}
