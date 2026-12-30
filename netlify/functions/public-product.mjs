import { db } from '../lib/firebase.mjs';
import { isUnchangedDemoProduct } from '../lib/demo-catalogue.mjs';
import { json, fail, methodNotAllowed } from '../lib/http.mjs';

// Fetch one public retail product without downloading the full catalogue.
// Keep the same visibility rules and field exclusions as public-catalog.mjs.
export async function handler(event) {
  if (event.httpMethod !== 'GET') return methodNotAllowed(['GET']);

  try {
    if (!db) return json(503, { error: 'The product is temporarily unavailable.' });

    const id = String(event.queryStringParameters?.id || '').trim();
    if (!id || id.length > 256 || /[\\/]/.test(id)) {
      return json(400, { error: 'A valid product ID is required.' });
    }

    const snapshot = await db.collection('products').doc(id).get();
    if (!snapshot.exists) return json(404, { error: 'This product is no longer available.' });

    const raw = snapshot.data() || {};
    if (raw.active !== true || isUnchangedDemoProduct(snapshot.id, raw)) {
      return json(404, { error: 'This product is no longer available.' });
    }

    const wholesaleOnly = raw.wholesaleOnly === true ||
      String(raw.category || '').toLowerCase().startsWith('wholesale');
    if (wholesaleOnly) return json(404, { error: 'This product is no longer available.' });

    const {
      wholesaleEnabled, wholesalePrice, wholesaleMOQ, wholesaleStock,
      wholesaleReservedStock, wholesalePackType, wholesalePackDescription,
      ...publicProduct
    } = raw;

    return json(200, { product: { id: snapshot.id, ...publicProduct } }, { 'cache-control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400', 'Netlify-CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=86400' });
  } catch (error) {
    return fail(error, error.statusCode || 500);
  }
}
