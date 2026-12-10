import {
  Component,
  ElementRef,
  HostListener,
  ViewChild,
  input,
  signal,
} from '@angular/core';
import { ImgFallbackDirective } from '../img-fallback.directive';

/**
 * Draggable before/after comparison.
 *
 * Replaces two images sat side by side, which asked the viewer to do the
 * comparison themselves. Dragging the divider over a single frame is what
 * actually communicates a renovation result.
 *
 * Operable by pointer, touch and keyboard (arrows, Home/End).
 */
@Component({
  selector: 'app-before-after',
  standalone: true,
  imports: [ImgFallbackDirective],
  templateUrl: './before-after.html',
  styleUrl: './before-after.css',
})
export class BeforeAfterComponent {
  @ViewChild('frame') frameRef?: ElementRef<HTMLElement>;

  readonly beforeSrc = input.required<string>();
  readonly afterSrc = input.required<string>();
  readonly caption = input('');
  readonly beforeAlt = input('Before renovation');
  readonly afterAlt = input('After renovation');

  /** Divider position as a percentage from the left edge. */
  readonly position = signal(50);

  private dragging = false;

  startDrag(event: PointerEvent): void {
    this.dragging = true;
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    this.moveTo(event.clientX);
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.dragging) return;
    event.preventDefault();
    this.moveTo(event.clientX);
  }

  @HostListener('window:pointerup')
  endDrag(): void {
    this.dragging = false;
  }

  /** Clicking anywhere on the frame jumps the divider there. */
  onFrameClick(event: MouseEvent): void {
    this.moveTo(event.clientX);
  }

  onKeydown(event: KeyboardEvent): void {
    const step = event.shiftKey ? 10 : 2;
    let next: number | null = null;

    switch (event.key) {
      case 'ArrowLeft':  next = this.position() - step; break;
      case 'ArrowRight': next = this.position() + step; break;
      case 'Home':       next = 0; break;
      case 'End':        next = 100; break;
      default: return;
    }

    event.preventDefault();
    this.position.set(clamp(next));
  }

  private moveTo(clientX: number): void {
    const frame = this.frameRef?.nativeElement;
    if (!frame) return;

    const rect = frame.getBoundingClientRect();
    if (rect.width === 0) return;

    this.position.set(clamp(((clientX - rect.left) / rect.width) * 100));
  }
}

function clamp(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}
