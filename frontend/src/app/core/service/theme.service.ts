import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type ThemeMode = 'light' | 'dark';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly STORAGE_KEY = 'shopverse_theme';
  theme$ = new BehaviorSubject<ThemeMode>('light');

  init(): void {
    if (typeof window === 'undefined') return;
    const saved = localStorage.getItem(this.STORAGE_KEY) as ThemeMode | null;
    const mode: ThemeMode = saved === 'dark' ? 'dark' : 'light';
    this.apply(mode);
  }

  toggle(): void {
    const next: ThemeMode = this.theme$.value === 'dark' ? 'light' : 'dark';
    this.apply(next);
  }

  apply(mode: ThemeMode): void {
    this.theme$.next(mode);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', mode === 'dark');
    }
    if (typeof window !== 'undefined') {
      localStorage.setItem(this.STORAGE_KEY, mode);
    }
  }

  isDark(): boolean {
    return this.theme$.value === 'dark';
  }
}
