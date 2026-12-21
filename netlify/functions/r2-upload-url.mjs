import crypto from 'node:crypto';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { requireAdmin } from '../lib/firebase.mjs';
import { json, fail, methodNotAllowed, parseBody } from '../lib/http.mjs';

const IMAGE_TYPES = new Map([
  ['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'],
  ['image/avif', 'avif'], ['image/gif', 'gif']
]);
const VIDEO_TYPES = new Map([
  ['video/mp4', 'mp4'], ['video/webm', 'webm'],
  ['video/quicktime', 'mov'], ['video/x-m4v', 'm4v']
]);
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const OBJECT_CACHE_CONTROL = 'public, max-age=31536000, immutable';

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
    const { fileName = '', contentType = '', size = 0, mediaKind = 'image' } = parseBody(event);
    const type = String(contentType).toLowerCase();
    const isVideo = mediaKind === 'video' || mediaKind === 'store-video';
    const isStoreVideo = mediaKind === 'store-video';
    const isSiteImage = mediaKind === 'site-image';
    const extension = (isVideo ? VIDEO_TYPES : IMAGE_TYPES).get(type);
    const bytes = Number(size);
    if (!extension) return json(400, { error: isVideo ? 'Use an MP4, WebM or MOV video.' : 'Use a JPG, PNG, WebP, AVIF or GIF image.' });
    const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (!Number.isFinite(bytes) || bytes <= 0 || bytes > maxBytes) {
      return json(400, { error: isVideo ? 'Videos must be larger than zero and no more than 100 MB.' : 'Images must be larger than zero and no more than 12 MB.' });
    }
    const bucket = process.env.R2_BUCKET_NAME;
    const publicBase = (process.env.R2_PUBLIC_BASE_URL || '').replace(/\/$/, '');
    if (!bucket || !publicBase) {
      return json(503, { error: 'Set R2_BUCKET_NAME and R2_PUBLIC_BASE_URL in Netlify before uploading images.' });
    }
    const prefix = isStoreVideo ? 'store/videos' : isVideo ? 'products/videos' : isSiteImage ? 'site/images' : 'products/images';
    const key = `${prefix}/${Date.now()}-${crypto.randomUUID()}.${extension}`;
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: type,
      CacheControl: OBJECT_CACHE_CONTROL
    });
    const uploadUrl = await getSignedUrl(r2Client(), command, { expiresIn: 300 });
    return json(200, {
      uploadUrl,
      uploadHeaders: { 'Content-Type': type, 'Cache-Control': OBJECT_CACHE_CONTROL },
      publicUrl: `${publicBase}/${key}`,
      key,
      originalName: String(fileName).slice(0, 160),
      mediaKind: isStoreVideo ? 'store-video' : isVideo ? 'video' : isSiteImage ? 'site-image' : 'image',
      maxBytes
    });
  } catch (error) {
    return fail(error, error.statusCode || 400);
  }
}
