import { Directive, ElementRef, Input, afterNextRender, inject } from '@angular/core';

@Directive({
  selector: '[appCountUp]',
  standalone: true,
})
export class CountUpDirective {
  private el = inject<ElementRef<HTMLElement>>(ElementRef);

  @Input('appCountUp') target = 0;
  @Input() suffix = '';
  @Input() duration = 1900;

  constructor() {
    afterNextRender(() => {
      const node = this.el.nativeElement;
      node.textContent = `0${this.suffix}`;

      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              this.run(node);
              observer.unobserve(node);
            }
          }
        },
        { threshold: 0.5 }
      );

      observer.observe(node);
    });
  }

  private run(node: HTMLElement): void {
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min((now - start) / this.duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      node.textContent = `${Math.round(eased * this.target)}${this.suffix}`;
      if (progress < 1) {
        requestAnimationFrame(step);
      }
    };
    requestAnimationFrame(step);
  }
}
