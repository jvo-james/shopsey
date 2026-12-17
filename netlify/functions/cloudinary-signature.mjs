import crypto from 'node:crypto';
import { requireAdmin } from '../lib/firebase.mjs';
import { json, fail, methodNotAllowed } from '../lib/http.mjs';
export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed(['POST']);
  try {
    await requireAdmin(event);
    const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: secret } = process.env;
    if (!cloudName || !apiKey || !secret) return json(503, { error: 'Cloudinary is not configured on Netlify yet.' });
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = 'shopsey/products';
    const signature = crypto.createHash('sha1').update(`folder=${folder}&timestamp=${timestamp}${secret}`).digest('hex');
    return json(200, { cloudName, apiKey, timestamp, folder, signature });
  } catch (error) { return fail(error, error.statusCode || 400); }
}
