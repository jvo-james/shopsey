import { randomUUID } from 'node:crypto';
import { db, FieldValue, requireAdmin } from '../lib/firebase.mjs';
import { json, fail, methodNotAllowed, parseBody } from '../lib/http.mjs';

const safeId = value => /^[A-Za-z0-9_-]{16,80}$/.test(String(value || ''));
const dateValue = value => value?.toDate?.()?.toISOString?.() || null;

export async function handler(event) {
  try {
    await requireAdmin(event);
    if (!db) throw Object.assign(new Error('Pending orders are temporarily unavailable.'), { statusCode: 503 });
    if (event.httpMethod === 'GET') {
      // A bounded, newest-first query keeps admin reads predictable.
      const snap = await db.collection('pendingOrders').orderBy('createdAt', 'desc').limit(100).get();
      const rows = snap.docs.map(doc => {
        const data = doc.data();
        return {
          reference: doc.id,
          customer: data.customer || {},
          items: Array.isArray(data.items) ? data.items.map(item => ({ id:item.id, name:item.name || '', quantity:Number(item.quantity || 1), size:item.size || '', colour:item.colour || '', image:item.image || '', price:Number(item.price || 0) })) : [],
          amountDue: Number(data.amountDue || 0),
          paymentStatus: data.paymentStatus || data.status || 'pending',
          status: data.status || 'pending',
          orderType: data.orderType || 'retail',
          createdAt: dateValue(data.createdAt),
          abandonedCartId: data.abandonedCartId || ''
        };
      });
      return json(200, { pendingOrders: rows });
    }
    if (event.httpMethod !== 'POST') return methodNotAllowed(['GET','POST']);
    const body = parseBody(event);
    const reference = String(body.reference || '').trim();
    if (!/^SEYPAY-[A-Za-z0-9_-]{12,100}$/.test(reference)) throw new Error('This pending order reference is invalid.');
    const pendingRef = db.collection('pendingOrders').doc(reference);
    const pendingSnap = await pendingRef.get();
    if (!pendingSnap.exists) throw Object.assign(new Error('This pending order could not be found.'), { statusCode:404 });
    const pending = pendingSnap.data();
    const transactionSnap = await db.collection('transactions').doc(reference).get();
    const transactionStatus = String(transactionSnap.data()?.status || '').toLowerCase();
    const paymentStatus = String(pending.paymentStatus || pending.status || '').toLowerCase();
    if (paymentStatus === 'paid' || ['success','successful','paid'].includes(transactionStatus)) {
      throw Object.assign(new Error('This payment is already marked successful. Do not restore it as an unpaid cart.'), { statusCode:409 });
    }
    if (!Array.isArray(pending.items) || !pending.items.length) throw new Error('This pending order has no saved item details to restore.');
    let cartId = safeId(pending.abandonedCartId) ? pending.abandonedCartId : '';
    if (cartId) {
      const existing = await db.collection('abandonedCarts').doc(cartId).get();
      if (!existing.exists) cartId = '';
    }
    if (!cartId) {
      cartId = randomUUID().replace(/-/g, '');
      const cart = {
        items: pending.items.map(item => ({ id:String(item.id || ''), name:String(item.name || ''), quantity:Math.max(1, Math.min(99, Number(item.quantity || 1))), size:String(item.size || 'One size'), colour:String(item.colour || ''), image:String(item.image || ''), price:Number(item.price || 0) })),
        customer: pending.customer || {},
        status: 'active',
        source: 'pending-order-recovery',
        originalPaymentReference: reference,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      };
      await db.collection('abandonedCarts').doc(cartId).create(cart);
      await pendingRef.set({ abandonedCartId:cartId, adminCartRestoredAt:FieldValue.serverTimestamp() }, { merge:true });
    }
    const baseUrl = String(process.env.SITE_URL || process.env.URL || '').replace(/\/$/, '');
    if (!baseUrl) throw Object.assign(new Error('SITE_URL is not configured in Netlify.'), { statusCode:503 });
    return json(200, { cartId, recoveryUrl:`${baseUrl}/checkout.html?restoreCart=${encodeURIComponent(cartId)}`, reused:Boolean(pending.abandonedCartId) });
  } catch (error) {
    return fail(error, error.statusCode || 400);
  }
}
