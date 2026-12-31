import { db } from '../lib/firebase.mjs';
import { json, methodNotAllowed } from '../lib/http.mjs';

const ALLOWED_ASSETS = new Set([
  'brandSocialCard',
  'brandFavicon',
  'welcomeModalPhoto',
  'homeHero',
  'categoryDressesBackground',
  'categoryTopsBackground',
  'categorySetsBackground',
  'categoryAccessoriesBackground',
  'homeDeliveryBackground',
  'homeEditorial',
  'contactHero',
  'shippingHero',
  'homeBag',
  'categoryKitchenBackground',
  'navDeals',
  'navClothing',
  'navAccessories',
  'navLifestyle',
  'departmentClothing',
  'departmentShoes',
  'departmentHome',
  'departmentWholesale',
  'dealCard3For50',
  'dealCard4For100',
  'dealCard3For100',
  'dealCard3For120',
  'dealCard5For100',
  'dealCard2For150',
  'dealCard2For180',
  'dealCard2For250',
  'dealCard2For100',
  'dealCard2For120',
  'fallbackFashion'
]);

function safeImageSource(value) {
  if (typeof value !== 'string') return '';
  const source = value.trim();
  if (!source || source.length > 2000 || /[\r\n<>"`]/.test(source)) return '';
  if (/^https:\/\//i.test(source)) return source;
  if (/^\/(?!\/)[A-Za-z0-9_./-]+(?:\?[A-Za-z0-9_=&%-]*)?$/.test(source) && !source.includes('..')) return source;
  if (/^images\/[A-Za-z0-9_./-]+$/.test(source) && !source.includes('..')) return source;
  return '';
}

export async function handler(event) {
  if (event.httpMethod !== 'GET') return methodNotAllowed(['GET']);
  if (!db) return json(503, { assets: {}, error: 'Image settings are not available.' });
  try {
    const snapshot = await db.collection('settings').doc('siteImages').get();
    const raw = snapshot.exists ? snapshot.data()?.assets : {};
    const assets = {};
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      for (const [key, value] of Object.entries(raw)) {
        if (ALLOWED_ASSETS.has(key)) {
          const safe = safeImageSource(value);
          if (safe) assets[key] = safe;
        }
      }
    }
    return json(200, { assets }, {
      'cache-control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400',
      'Netlify-CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=86400'
    });
  } catch (error) {
    console.error('[SHOP SEY] Could not load public site images:', error);
    return json(500, { assets: {}, error: 'Could not load store images.' });
  }
}
