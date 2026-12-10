import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
// Loaded on demand, like the Firestore SDK — the public site must not pay for
// the storage bundle just to look at a photo.
import type { FirebaseStorage } from 'firebase/storage';
import { firebaseConfig } from './firebase.config';

export type ProgressFn = (percent: number) => void;

/** Longest edge kept when a photo is downscaled before upload. */
const MAX_IMAGE_EDGE = 1920;
const JPEG_QUALITY = 0.82;

/** Anything larger is almost certainly an unprocessed phone video. */
export const LARGE_FILE_WARN_BYTES = 50 * 1024 * 1024;

/**
 * The SDK retries a failing upload for ten minutes by default, which makes a
 * bucket that does not exist look exactly like a slow connection. Failing in
 * twenty seconds turns a mystery into an error message.
 */
const MAX_RETRY_MS = 20_000;

/**
 * Uploads admin media to Firebase Storage and hands back a public URL that
 * goes straight into Firestore.
 *
 * This is what makes the admin panel self-service: before it existed, every
 * image field was a path into `src/assets`, so adding a photo meant a code
 * change and a redeploy. Uploaded files need neither.
 */
@Injectable({ providedIn: 'root' })
export class UploadService {
  private platformId = inject(PLATFORM_ID);
  private _storage: FirebaseStorage | null = null;

  get isConfigured(): boolean {
    return isPlatformBrowser(this.platformId) && !firebaseConfig.apiKey.startsWith('PASTE_');
  }

  private async storageApi() {
    const [appMod, storageMod] = await Promise.all([
      import('firebase/app'),
      import('firebase/storage'),
    ]);

    if (!this._storage) {
      const app = appMod.getApps().length > 0 ? appMod.getApps()[0] : appMod.initializeApp(firebaseConfig);
      this._storage = storageMod.getStorage(app);
      this._storage.maxUploadRetryTime = MAX_RETRY_MS;
      this._storage.maxOperationRetryTime = MAX_RETRY_MS;
    }

    return {
      storage: this._storage,
      ref: storageMod.ref,
      uploadBytesResumable: storageMod.uploadBytesResumable,
      getDownloadURL: storageMod.getDownloadURL,
    };
  }

  /**
   * Uploads a file and resolves with its public download URL.
   *
   * Images are downscaled and recompressed first — originals straight off a
   * phone are several megabytes each, which would make the public gallery
   * unusable on mobile data.
   */
  async upload(
    file: File,
    folder: string,
    options: { onProgress?: ProgressFn; signal?: AbortSignal } = {}
  ): Promise<string> {
    if (!this.isConfigured) {
      throw new Error('Firebase is not configured, so uploads are unavailable.');
    }

    const { onProgress, signal } = options;
    if (signal?.aborted) throw new Error('Upload cancelled.');

    const payload = file.type.startsWith('image/') ? await shrinkImage(file) : file;
    const { storage, ref, uploadBytesResumable, getDownloadURL } = await this.storageApi();
    const path = `uploads/${folder}/${Date.now()}-${safeName(file.name, payload.type)}`;
    const task = uploadBytesResumable(ref(storage, path), payload, { contentType: payload.type });

    return new Promise<string>((resolve, reject) => {
      const cancel = () => task.cancel();
      signal?.addEventListener('abort', cancel, { once: true });
      const done = () => signal?.removeEventListener('abort', cancel);

      task.on(
        'state_changed',
        (snapshot) => {
          const percent = snapshot.totalBytes > 0
            ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
            : 0;
          onProgress?.(percent);
        },
        (error) => { done(); reject(error); },
        () => {
          getDownloadURL(task.snapshot.ref).then(
            (url) => { done(); resolve(url); },
            (error) => { done(); reject(error); }
          );
        }
      );
    });
  }
}

/** Filename safe for a storage path, with the extension matching what we send. */
function safeName(original: string, mimeType: string): string {
  const base = original.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9-_]+/g, '-').slice(0, 60) || 'file';
  const extension = mimeType === 'image/jpeg' ? 'jpg'
    : mimeType === 'image/png' ? 'png'
    : original.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  return `${base}.${extension}`;
}

/**
 * Downscales an image to `MAX_IMAGE_EDGE` and recompresses it.
 *
 * Returns the original file untouched when it cannot be improved, or when the
 * browser cannot decode it at all — Safari-only formats such as HEIC come off
 * an iPhone and would otherwise fail outright.
 */
async function shrinkImage(file: File): Promise<Blob> {
  // Transparency matters for logos and certificate scans, so PNG stays PNG.
  const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }

  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));

  // Nothing to gain from re-encoding an image that is already small.
  if (scale === 1 && file.size < 600 * 1024) {
    bitmap.close();
    return file;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);

  const context = canvas.getContext('2d');
  if (!context) {
    bitmap.close();
    return file;
  }

  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, outputType, JPEG_QUALITY)
  );

  // Re-encoding can inflate an already-optimised file; keep whichever is smaller.
  return blob && blob.size < file.size ? blob : file;
}
