import { db, FieldValue, requireAdmin } from '../lib/firebase.mjs';
import { json, fail, methodNotAllowed, parseBody, text } from '../lib/http.mjs';

function cleanRecord(input = {}) {
  const title = text(input.title, 90);
  const description = text(input.description, 500);
  const videoUrl = text(input.videoUrl, 2048);
  const videoKey = text(input.videoKey, 512);
  if (!title) throw new Error('Enter a title for this video.');
  if (!description) throw new Error('Enter a description for this video.');
  if (!videoUrl) throw new Error('Upload a video before saving.');
  let parsedUrl;
  try { parsedUrl = new URL(videoUrl); } catch { throw new Error('The video URL is not valid. Upload the video again.'); }
  if (!['https:', 'http:'].includes(parsedUrl.protocol)) throw new Error('The video URL must use HTTPS.');
  if (videoKey && (!videoKey.startsWith('store/videos/') || videoKey.includes('..') || videoKey.includes('\\'))) {
    throw new Error('The video file reference is not valid. Upload the video again.');
  }
  return {
    title,
    description,
    category: text(input.category || 'New arrivals', 60),
    productId: text(input.productId, 160),
    productName: text(input.productName, 180),
    productImage: text(input.productImage, 2048),
    videoUrl,
    videoKey,
    fileName: text(input.fileName, 255),
    active: input.active === true,
    featured: input.featured === true,
    sortOrder: Math.max(0, Math.min(100000, Number.isFinite(Number(input.sortOrder)) ? Math.floor(Number(input.sortOrder)) : 0)),
    updatedAt: FieldValue.serverTimestamp()
  };
}

function serialise(value) {
  if (value && typeof value.toDate === 'function') return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(serialise);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, serialise(item)]));
  }
  return value;
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed(['POST']);
  try {
    await requireAdmin(event);
    const body = parseBody(event);
    const action = text(body.action, 20);
    const collection = db.collection('storeVideos');

    if (action === 'list') {
      const snapshot = await collection.get();
      const videos = snapshot.docs.map(item => ({ id: item.id, ...serialise(item.data()) }));
      videos.sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0)
        || new Date(b.createdAt || b.updatedAt || 0).getTime() - new Date(a.createdAt || a.updatedAt || 0).getTime());
      return json(200, { success: true, videos });
    }

    if (action === 'save') {
      const id = text(body.id, 160);
      const reference = id ? collection.doc(id) : collection.doc();
      const existing = await reference.get();
      const record = cleanRecord(body.record || {});
      if (!existing.exists) record.createdAt = FieldValue.serverTimestamp();
      await reference.set(record, { merge: true });
      return json(200, { success: true, id: reference.id });
    }

    if (action === 'toggle') {
      const id = text(body.id, 160);
      if (!id) throw new Error('The video record could not be identified.');
      const active = body.active === true;
      await collection.doc(id).update({ active, updatedAt: FieldValue.serverTimestamp() });
      return json(200, { success: true, active });
    }

    if (action === 'delete') {
      const id = text(body.id, 160);
      if (!id) throw new Error('The video record could not be identified.');
      const reference = collection.doc(id);
      const snapshot = await reference.get();
      if (!snapshot.exists) return json(404, { error: 'This video has already been deleted.' });
      const videoKey = text(snapshot.data()?.videoKey, 512);
      await reference.delete();
      return json(200, { success: true, videoKey });
    }

    throw new Error('Choose a valid video management action.');
  } catch (error) {
    return fail(error, error.statusCode || 400);
  }
}
