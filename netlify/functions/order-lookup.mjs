import crypto from 'node:crypto';
import { db, FieldValue } from '../lib/firebase.mjs';
import { json, parseBody, required, fail, methodNotAllowed } from '../lib/http.mjs';

async function checkLookupRateLimit(event) {
  const headers = event.headers || {};
  const ip = headers['x-nf-client-connection-ip'] || headers['client-ip'] || event.clientContext?.identity?.url || 'unknown';
  const key = crypto.createHash('sha256').update(String(ip)).digest('hex');
  const ref = db.collection('lookupRateLimits').doc(key);
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  return db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    const current = snapshot.exists ? snapshot.data() : {};
    const sameWindow = Number(current.windowStartedAt || 0) > now - windowMs;
    const attempts = sameWindow ? Number(current.attempts || 0) : 0;
    if (attempts >= 10) return false;
    transaction.set(ref, {
      windowStartedAt: sameWindow ? current.windowStartedAt : now,
      attempts: attempts + 1,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    return true;
  });
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed(['POST']);
  try {
    if (!db) return json(503, { error: 'Order tracking is not connected yet.' });
    if (!await checkLookupRateLimit(event)) return json(429, { error: 'Too many lookup attempts. Please wait 15 minutes and try again.' });
    const body = parseBody(event);
    const orderNumber = required(body.orderNumber, 'Order number').toUpperCase();
    const email = required(body.email, 'Email address').toLowerCase();
    const matches = await db.collection('orders').where('orderNumber', '==', orderNumber).limit(1).get();
    if (matches.empty) return json(404, { error: 'We could not find an order with those details.' });
    const data = matches.docs[0].data();
    if (String(data.customer?.email || '').toLowerCase() !== email) return json(404, { error: 'We could not find an order with those details.' });
    return json(200, { order: {
      orderNumber: data.orderNumber, orderStatus: data.orderStatus, paymentStatus: data.paymentStatus, orderType: data.orderType || 'retail',
      items: (data.items || []).map(item => ({ name: item.name, image: item.image, size: item.size, colour: item.colour, colourLabel: item.colourLabel || item.displayName || item.colour, wholesale: Boolean(item.wholesale), quantity: item.quantity })),
      deliveryMethod: data.customer?.deliveryMethod || '', deliveryDestination: data.customer?.deliveryDestination || '', city: data.customer?.city || '', country: data.customer?.country || 'Ghana',
      currentLocation: data.currentLocation || '', trackingStage: data.trackingStage || data.orderStatus || 'Order received',
      estimatedDeliveryFrom: data.estimatedDeliveryFrom || '', estimatedDeliveryTo: data.estimatedDeliveryTo || '',
      statusHistory: data.statusHistory || [], createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : null
    } });
  } catch (error) { return fail(error, 400); }
}
