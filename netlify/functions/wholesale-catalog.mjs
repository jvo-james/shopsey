import { db } from '../lib/firebase.mjs';
import { isUnchangedDemoProduct } from '../lib/demo-catalogue.mjs';
import { json, fail, methodNotAllowed } from '../lib/http.mjs';

// Wholesale prices are intentionally public. Only the wholesale fields needed by
// the storefront are returned; retail inventory and private customer data stay private.
export async function handler(event) {
  if (event.httpMethod !== 'GET') return methodNotAllowed(['GET']);
  try {
    if (!db) return json(503, { error: 'The wholesale collection is unavailable right now.' });
    const snapshot = await db.collection('products').where('active', '==', true).get();
    const products = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })).filter(product =>
      !isUnchangedDemoProduct(product.id, product) &&
      (product.wholesaleEnabled === true || product.wholesaleOnly === true || String(product.category || '').toLowerCase().startsWith('wholesale')) &&
      Number(product.wholesalePrice || 0) > 0
    ).map(product => ({
      id: product.id,
      wholesaleEnabled: true,
      wholesaleOnly: product.wholesaleOnly === true,
      name: product.name || '',
      category: product.category || '',
      description: product.description || '',
      images: Array.isArray(product.images) ? product.images : [],
      variants: Array.isArray(product.variants) ? product.variants.map(variant => ({
        name: variant.name || '', displayName: variant.displayName || '',
        images: Array.isArray(variant.images) ? variant.images : [],
        thumbnailIndex: Number(variant.thumbnailIndex || 0), storefront: variant.storefront === true
      })) : [],
      wholesalePrice: Number(product.wholesalePrice || 0),
      retailPrice: Number(product.price || 0),
      wholesaleMOQ: Math.max(1, Math.floor(Number(product.wholesaleMOQ || 1))),
      wholesaleStock: Math.max(0, Math.floor(Number(product.wholesaleStock || 0))),
      wholesaleReservedStock: Math.max(0, Math.floor(Number(product.wholesaleReservedStock || 0))),
      wholesalePackType: product.wholesalePackType === 'mixed-colours' ? 'mixed-colours' : 'single-colour',
      wholesalePackDescription: product.wholesalePackDescription || '',
      availability: product.availability || 'ready',
      createdAt: product.createdAt || null,
      active: product.active !== false
    }));
    return json(200, { products, access: 'wholesale' }, { 'cache-control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400', 'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=600, stale-while-revalidate=86400', 'Netlify-Vary': 'query' });
  } catch (error) {
    return fail(error, error.statusCode || 500);
  }
}
