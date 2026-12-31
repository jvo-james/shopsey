import { db } from '../lib/firebase.mjs';
import { isUnchangedDemoProduct } from '../lib/demo-catalogue.mjs';
import { json, fail, methodNotAllowed } from '../lib/http.mjs';

export async function handler(event) {
  if (event.httpMethod !== 'GET') return methodNotAllowed(['GET']);
  try {
    if (!db) return json(503, { error: 'The product catalogue is temporarily unavailable.' });
    const snapshot = await db.collection('products').where('active', '==', true).get();
    const products = snapshot.docs.map(doc => {
      const raw = doc.data();
      if (isUnchangedDemoProduct(doc.id, raw)) return null;
      const wholesaleOnly = raw.wholesaleOnly === true || String(raw.category || '').toLowerCase().startsWith('wholesale');
      if (wholesaleOnly) return null;
      const { wholesaleEnabled, wholesalePrice, wholesaleMOQ, wholesaleStock, wholesaleReservedStock, wholesalePackType, wholesalePackDescription, ...retailProduct } = raw;
      return { id: doc.id, ...retailProduct };
    }).filter(Boolean);
    return json(200, { products, access: 'retail' }, { 'cache-control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400', 'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=600, stale-while-revalidate=86400' });
  } catch (error) {
    const status = String(error.code || '').startsWith('auth/') ? 401 : error.statusCode || 503;
    return fail(error, status);
  }
}
