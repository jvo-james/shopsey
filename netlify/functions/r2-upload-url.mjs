import crypto from 'node:crypto';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { requireAdmin } from '../lib/firebase.mjs';
import { json, fail, methodNotAllowed, parseBody } from '../lib/http.mjs';

const ALLOWED_TYPES = new Map([
  ['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'],
  ['image/avif', 'avif'], ['image/gif', 'gif'],
  ['video/mp4', 'mp4'], ['video/webm', 'webm'], ['video/quicktime', 'mov']
]);
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

function r2Client() {
  const { R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
  if (!R2_ENDPOINT || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
    throw Object.assign(new Error('Cloudflare R2 is not configured on Netlify yet.'), { statusCode: 503 });
  }
  return new S3Client({
    region: 'auto',
    endpoint: R2_ENDPOINT,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY }
  });
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed(['POST']);
  try {
    await requireAdmin(event);
    const { fileName = '', contentType = '', size = 0 } = parseBody(event);
    const extension = ALLOWED_TYPES.get(String(contentType).toLowerCase());
    const bytes = Number(size);
    if (!extension) return json(400, { error: 'Use JPG, PNG, WebP, AVIF or GIF images, or MP4, WebM or MOV videos.' });
    const isVideo = String(contentType).toLowerCase().startsWith('video/');
    const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (!Number.isFinite(bytes) || bytes <= 0 || bytes > maxBytes) {
      return json(400, { error: isVideo ? 'Videos must be larger than zero and no more than 100 MB.' : 'Images must be larger than zero and no more than 12 MB.' });
    }
    const bucket = process.env.R2_BUCKET_NAME;
    const publicBase = (process.env.R2_PUBLIC_BASE_URL || '').replace(/\/$/, '');
    if (!bucket || !publicBase) {
      return json(503, { error: 'Set R2_BUCKET_NAME and R2_PUBLIC_BASE_URL in Netlify before uploading images.' });
    }
    const key = `${isVideo ? 'product-videos' : 'products'}/${Date.now()}-${crypto.randomUUID()}.${extension}`;
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
      CacheControl: 'public, max-age=31536000, immutable'
    });
    const uploadUrl = await getSignedUrl(r2Client(), command, { expiresIn: 300 });
    return json(200, {
      uploadUrl,
      publicUrl: `${publicBase}/${key}`,
      key,
      originalName: String(fileName).slice(0, 160)
    });
  } catch (error) {
    return fail(error, error.statusCode || 400);
  }
}
