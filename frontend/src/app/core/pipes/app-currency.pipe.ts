import { Pipe, PipeTransform } from '@angular/core';
import { environment } from '../../../environments/environment';

@Pipe({
  name: 'appCurrency',
  standalone: true,
})
export class AppCurrencyPipe implements PipeTransform {
  transform(value: number | string | null | undefined, showDecimals: boolean = true): string {
    const num = Number(value ?? 0);
    if (Number.isNaN(num)) return `${environment.currencySymbol}0.00`;
    const formatted = showDecimals
      ? num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : num.toLocaleString('en-US', { maximumFractionDigits: 0 });
    return `${environment.currencySymbol}${formatted}`;
  }
}
