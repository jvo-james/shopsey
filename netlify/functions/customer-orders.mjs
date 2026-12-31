import { auth, db } from '../lib/firebase.mjs';
import { json, fail, methodNotAllowed } from '../lib/http.mjs';

export async function handler(event) {
  if (event.httpMethod !== 'GET') return methodNotAllowed(['GET']);
  try {
    if (!auth || !db) return json(503, { error: 'Customer accounts are not connected yet.' });
    const header = event.headers?.authorization || event.headers?.Authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return json(401, { error: 'Please sign in to view your order history.' });
    const user = await auth.verifyIdToken(token, true);
    const adminDoc = await db.collection('admins').doc(user.uid).get();
    if (adminDoc.exists) return json(403, { error: 'Administrator accounts cannot access customer order history. Use a customer account.' });
    const snapshot = await db.collection('orders').where('customerUid', '==', user.uid).orderBy('createdAt', 'desc').limit(100).get();
    const orders = snapshot.docs.map(doc => {
      const order = doc.data();
      return {
        orderNumber: order.orderNumber,
        reference: order.reference,
        orderStatus: order.orderStatus,
        orderType: order.orderType || 'retail',
        paymentStatus: order.paymentStatus,
        amountPaid: Number(order.amountPaid || 0),
        createdAt: order.createdAt?.toDate ? order.createdAt.toDate().toISOString() : null,
        deliveryMethod: order.customer?.deliveryMethod || '',
        country: order.customer?.country || 'Ghana',
        city: order.customer?.city || '',
        items: (order.items || []).map(item => ({
          name: item.name, image: item.image, size: item.size, colour: item.colour, colourLabel: item.colourLabel || item.displayName || item.colour,
          wholesale: Boolean(item.wholesale), wholesalePackDescription: item.wholesalePackDescription || '',
          quantity: Number(item.quantity || 1), price: Number(item.price || 0)
        }))
      };
    }).sort((a,b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return json(200, { orders });
  } catch (error) {
    return fail(error, error.code === 'auth/id-token-expired' || error.code === 'auth/argument-error' ? 401 : 400);
  }
}
