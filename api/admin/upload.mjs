// POST /api/admin/upload — lets a signed-in admin upload straight from the browser to
// Vercel Blob. Files never pass through this function (videos would exceed its size
// limit); it only hands out a short-lived, size- and type-limited upload token.
import { handleUpload } from '@vercel/blob/client';
import { fail, handle, json, readJson, sameOrigin } from '../_lib/http.mjs';
import { requireUser } from '../_lib/auth.mjs';

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm'];

export const POST = handle(async (request) => {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return fail(503, 'Uploads are not set up yet (no Vercel Blob store connected).');
  const body = await readJson(request, 20_000);
  // Token requests come from the admin's browser; the completion callback comes from
  // Vercel and is verified by handleUpload itself.
  if (body?.type === 'blob.generate-client-token') {
    if (!sameOrigin(request)) return fail(403, 'Not allowed.');
    const { response } = await requireUser(request);
    if (response) return response;
  }
  const result = await handleUpload({
    request,
    body,
    onBeforeGenerateToken: async (pathname) => {
      if (!/^uploads\/[a-z-]+\/[\w.-]+$/.test(pathname)) throw Object.assign(new Error('Bad file name.'), { status: 400 });
      return { allowedContentTypes: TYPES, maximumSizeInBytes: 200 * 1024 * 1024, addRandomSuffix: true };
    },
    onUploadCompleted: async () => {},
  });
  return json(result);
});
