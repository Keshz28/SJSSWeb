import { Component, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LARGE_FILE_WARN_BYTES, UploadService } from '../../services/upload.service';

export type MediaKind = 'image' | 'video' | 'any';

/** No bytes moved for this long means the upload is not going to happen. */
const STALL_TIMEOUT_MS = 25_000;
/** How long to wait before admitting that nothing is happening yet. */
const SLOW_HINT_MS = 7_000;

/**
 * Drop-in replacement for the plain "paste a file path" text boxes.
 *
 * Uploads the chosen file to Firebase Storage and writes the resulting public
 * URL back through `[(value)]`, so the admin never has to touch the codebase.
 * The URL box is kept visible and editable: existing `/assets/...` paths still
 * work, and a URL from anywhere else can be pasted in.
 */
@Component({
  selector: 'app-media-input',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './media-input.html',
  styleUrl: './media-input.css',
})
export class MediaInputComponent {
  private uploads = inject(UploadService);

  readonly value = model<string>('');

  /** Storage sub-folder, e.g. "projects" — keeps the bucket browsable. */
  readonly folder = input('misc');
  readonly kind = input<MediaKind>('image');
  readonly placeholder = input('/assets/Images/photo.jpg');
  /** Slimmer layout for repeated rows such as gallery items. */
  readonly compact = input(false);

  /** Fires with what was actually uploaded, so a sibling type selector can follow. */
  readonly uploaded = output<'image' | 'video'>();

  readonly uploading = signal(false);
  readonly progress = signal(0);
  readonly error = signal('');
  readonly dragging = signal(false);
  /** Shown when an upload has produced no progress for a suspiciously long time. */
  readonly slowHint = signal(false);

  private controller?: AbortController;
  private watchdog?: ReturnType<typeof setInterval>;
  private lastTickAt = 0;

  get accept(): string {
    switch (this.kind()) {
      case 'image': return 'image/*';
      case 'video': return 'video/*';
      default:      return 'image/*,video/*';
    }
  }

  get isVideo(): boolean {
    return /\.(mp4|webm|mov|m4v)(\?|$)/i.test(this.value());
  }

  onFilePicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.send(file);
    // Allows re-picking the same file after a failure.
    input.value = '';
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  onDragLeave(): void {
    this.dragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) this.send(file);
  }

  /**
   * An image on the clipboard uploads; anything else is left to paste as text,
   * so an existing `/assets/...` path can still be pasted into the box.
   */
  onPaste(event: ClipboardEvent): void {
    const file = event.clipboardData?.files?.[0];
    if (!file) return;
    event.preventDefault();
    this.send(file);
  }

  clear(): void {
    this.value.set('');
    this.error.set('');
  }

  /**
   * The button lives inside the drop-zone `<label>`, so the click must be
   * stopped from reaching it and reopening the file picker.
   */
  cancelUpload(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.controller?.abort();
  }

  /**
   * Progress and completion arrive from the Firebase SDK rather than a DOM
   * event, so every piece of state touched here is a signal — this app runs
   * zoneless and would otherwise never repaint.
   */
  private async send(file: File): Promise<void> {
    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');

    if (this.kind() === 'image' && !isImage) {
      this.error.set('That is not an image file.');
      return;
    }
    if (this.kind() === 'video' && !isVideo) {
      this.error.set('That is not a video file.');
      return;
    }

    if (file.size > LARGE_FILE_WARN_BYTES) {
      this.error.set(`That file is ${formatSize(file.size)} — this may take a while on a slow connection.`);
    } else {
      this.error.set('');
    }

    this.uploading.set(true);
    this.progress.set(0);
    this.slowHint.set(false);
    this.controller = new AbortController();
    this.startWatchdog();

    try {
      const url = await this.uploads.upload(file, this.folder(), {
        signal: this.controller.signal,
        onProgress: (percent) => {
          this.lastTickAt = Date.now();
          this.progress.set(percent);
          if (percent > 0) this.slowHint.set(false);
        },
      });
      this.value.set(url);
      this.uploaded.emit(isVideo ? 'video' : 'image');
      this.error.set('');
    } catch (e) {
      this.error.set(uploadErrorMessage(e, this.stalled));
    } finally {
      this.stopWatchdog();
      this.uploading.set(false);
      this.slowHint.set(false);
    }
  }

  /** True when the upload was aborted by the watchdog rather than by the admin. */
  private stalled = false;

  private startWatchdog(): void {
    this.stalled = false;
    this.lastTickAt = Date.now();

    this.watchdog = setInterval(() => {
      const idleFor = Date.now() - this.lastTickAt;

      if (idleFor > STALL_TIMEOUT_MS) {
        this.stalled = true;
        this.controller?.abort();
      } else if (idleFor > SLOW_HINT_MS && this.progress() === 0) {
        this.slowHint.set(true);
      }
    }, 2000);
  }

  private stopWatchdog(): void {
    clearInterval(this.watchdog);
    this.watchdog = undefined;
  }
}

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.round(bytes / 1024)} KB`;
}

/** Turns the SDK's error codes into something an admin can act on. */
function uploadErrorMessage(error: unknown, stalled: boolean): string {
  const code = (error as { code?: string })?.code ?? '';

  if (code === 'storage/canceled') {
    return stalled
      ? 'Upload stalled — no data was transferred. The most likely cause is that Cloud Storage has not been enabled yet in the Firebase console (Build → Storage → Get started).'
      : 'Upload cancelled.';
  }
  if (code === 'storage/unauthorized') {
    return 'Upload refused. Check you are still signed in, and that storage.rules has been published in the Firebase console.';
  }
  if (code === 'storage/unknown' || code === 'storage/retry-limit-exceeded') {
    return 'Upload failed. Check that Cloud Storage is enabled in the Firebase console (Build → Storage → Get started) and that your connection is working.';
  }
  if (code === 'storage/quota-exceeded') {
    return 'The storage quota is full. Free up space in the Firebase console.';
  }

  return (error as Error)?.message || 'Upload failed. Please try again.';
}
