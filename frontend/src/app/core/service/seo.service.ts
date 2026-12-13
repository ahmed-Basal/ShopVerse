import { Injectable } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';

@Injectable({ providedIn: 'root' })
export class SeoService {
  constructor(private _title: Title, private _meta: Meta) {}

  update(title: string, description?: string, imageUrl?: string): void {
    const fullTitle = title.includes('ShopVerse') ? title : `${title} — ShopVerse`;
    this._title.setTitle(fullTitle);
    if (description) {
      this._meta.updateTag({ name: 'description', content: description });
      this._meta.updateTag({ property: 'og:description', content: description });
    }
    this._meta.updateTag({ property: 'og:title', content: fullTitle });
    if (imageUrl) {
      this._meta.updateTag({ property: 'og:image', content: imageUrl });
    }
  }
}
