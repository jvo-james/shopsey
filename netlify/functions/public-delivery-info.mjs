import { db } from '../lib/firebase.mjs';
import { json } from '../lib/http.mjs';

export async function handler(event) {
  if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed.' }, { Allow: 'GET' });
  if (!db) return json(200, { delivery: null });
  try {
    const snapshot = await db.collection('settings').doc('delivery').get();
    const publicCacheHeaders = {
      'cache-control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400',
      'Netlify-CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=86400'
    };
    if (!snapshot.exists) return json(200, { delivery: null }, publicCacheHeaders);
    const data = snapshot.data() || {};
    const fee = value => value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
    return json(200, { delivery: {
      dispatchFee: fee(data.dispatchFee),
      outsideAccraFee: fee(data.outsideAccraFee),
      busFee: fee(data.busFee),
      dispatchDays: String(data.dispatchDays || '').slice(0, 240),
      deliveryInfo: String(data.deliveryInfo || '').slice(0, 2400),
      exchangeInfo: String(data.exchangeInfo || '').slice(0, 2400)
    } }, publicCacheHeaders);
  } catch (error) {
    console.error('Public delivery information could not be loaded:', error);
    return json(200, { delivery: null });
  }
}
