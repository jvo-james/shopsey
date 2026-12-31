import { db } from '../lib/firebase.mjs';
import { json, fail, methodNotAllowed } from '../lib/http.mjs';

function iso(value) {
  return value && typeof value.toDate === 'function' ? value.toDate().toISOString() : value || null;
}

export async function handler(event) {
  if (event.httpMethod !== 'GET') return methodNotAllowed(['GET']);
  try {
    if (!db) throw Object.assign(new Error('The video service is not available right now.'), { statusCode: 503 });
    const snapshot = await db.collection('storeVideos').where('active', '==', true).get();
    const videos = snapshot.docs.map(document => {
      const item = document.data() || {};
      return {
        id: document.id,
        title: String(item.title || ''),
        description: String(item.description || ''),
        category: String(item.category || ''),
        productId: String(item.productId || ''),
        productName: String(item.productName || ''),
        videoUrl: String(item.videoUrl || ''),
        active: true,
        featured: item.featured === true,
        sortOrder: Number(item.sortOrder || 0),
        createdAt: iso(item.createdAt),
        updatedAt: iso(item.updatedAt)
      };
    }).filter(video => video.videoUrl);
    videos.sort((a, b) => Number(b.featured) - Number(a.featured)
      || a.sortOrder - b.sortOrder
      || new Date(b.createdAt || b.updatedAt || 0).getTime() - new Date(a.createdAt || a.updatedAt || 0).getTime());
    return json(200, { success: true, videos }, { 'cache-control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600', 'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=300, stale-while-revalidate=3600' });
  } catch (error) {
    return fail(error, error.statusCode || 500);
  }
}
