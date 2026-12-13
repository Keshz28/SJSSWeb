import { Pipe, PipeTransform, inject } from '@angular/core';
import { LangService } from './lang.service';

/**
 * {{ 'Free site visit' | t }}  ·  {{ '{n} site videos' | t: { n: count } }}
 * Impure so it re-runs when the language signal changes; the lookup is a single map read.
 */
@Pipe({ name: 't', standalone: true, pure: false })
export class TPipe implements PipeTransform {
  private lang = inject(LangService);
  transform(en: string | null | undefined, params?: Record<string, string | number>): string {
    return this.lang.t(en, params);
  }
}
