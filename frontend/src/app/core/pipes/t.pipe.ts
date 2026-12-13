import { Pipe, PipeTransform } from '@angular/core';
import { I18nService } from '../service/i18n.service';

@Pipe({
  name: 't',
  standalone: true,
  pure: false,
})
export class TranslatePipe implements PipeTransform {
  constructor(private _i18n: I18nService) {}

  transform(key: string): string {
    return this._i18n.t(key);
  }
}
