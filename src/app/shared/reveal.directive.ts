import { Directive, ElementRef, Input, afterNextRender, inject } from '@angular/core';

type RevealVariant = 'up' | 'down' | 'left' | 'right' | 'scale';

@Directive({
  selector: '[appReveal]',
  standalone: true,
})
export class RevealDirective {
  private el = inject<ElementRef<HTMLElement>>(ElementRef);

  @Input('appReveal') variant: RevealVariant | '' = 'up';
  @Input() revealDelay = 0;

  constructor() {
    afterNextRender(() => {
      const node = this.el.nativeElement;
      node.classList.add('reveal');
      node.classList.add(`reveal-${this.variant || 'up'}`);
      if (this.revealDelay) {
        node.style.transitionDelay = `${this.revealDelay}ms`;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              node.classList.add('is-visible');
              observer.unobserve(node);
            }
          }
        },
        { threshold: 0.15, rootMargin: '0px 0px -60px 0px' }
      );

      observer.observe(node);
    });
  }
}
