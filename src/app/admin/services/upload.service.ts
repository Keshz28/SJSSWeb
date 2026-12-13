import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export type ProgressFn = (percent: number) => void;

/** Longest edge kept when a photo is downscaled before upload. */
const MAX_IMAGE_EDGE = 1920;
const JPEG_QUALITY = 0.82;

/** Anything larger is almost certainly an unprocessed phone video. */
export const LARGE_FILE_WARN_BYTES = 50 * 1024 * 1024;

/**
 * Uploads admin media to Vercel Blob and hands back a public URL that goes
 * straight into the content.
 *
 * The file goes directly from the browser to Blob storage; /api/admin/upload only
 * checks the admin's session and issues a short-lived upload token, so large
 * videos never pass through (or exceed the size limit of) a server function.
 */
@Injectable({ providedIn: 'root' })
export class UploadService {
  private platformId = inject(PLATFORM_ID);

  get isConfigured(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  /**
   * Uploads a file and resolves with its public URL.
   *
   * Images are downscaled and recompressed first: originals straight off a
   * phone are several megabytes each, which would make the public gallery
   * unusable on mobile data.
   */
  async upload(
    file: File,
    folder: string,
    options: { onProgress?: ProgressFn; signal?: AbortSignal } = {}
  ): Promise<string> {
    if (!this.isConfigured) throw new Error('Uploads are only available in the browser.');

    const { onProgress, signal } = options;
    if (signal?.aborted) throw new Error('Upload cancelled.');

    const payload = file.type.startsWith('image/') ? await shrinkImage(file) : file;
    // Loaded on demand so the public site never downloads the upload client.
    const { upload } = await import('@vercel/blob/client');
    const safeFolder = folder.toLowerCase().replace(/[^a-z-]+/g, '-') || 'misc';
    const blob = await uploadOrExplain(() => upload(`uploads/${safeFolder}/${safeName(file.name, payload.type)}`, payload, {
      access: 'public',
      handleUploadUrl: '/api/admin/upload',
      contentType: payload.type,
      multipart: payload.size > 20 * 1024 * 1024,
      abortSignal: signal,
      onUploadProgress: ({ percentage }) => onProgress?.(Math.round(percentage)),
    }));
    return blob.url;
  }
}

/** Swaps the upload library's technical errors for ones staff can act on. */
async function uploadOrExplain<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    const message = (e as Error)?.message ?? '';
    if (/client token/i.test(message))
      throw new Error('The upload could not start. Your sign-in may have expired (refresh the page), or uploads are not set up yet.');
    if (/content type|not allowed/i.test(message))
      throw new Error('This kind of file cannot be uploaded. Use a JPG, PNG, WebP or GIF photo, or an MP4, MOV or WebM video.');
    if (/too large|maximum size/i.test(message))
      throw new Error('This file is too large (the limit is 200 MB). Shorten or compress the video first.');
    throw e;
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
