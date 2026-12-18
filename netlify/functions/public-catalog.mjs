import { auth, db } from '../lib/firebase.mjs';
import { json, fail, methodNotAllowed } from '../lib/http.mjs';

export async function handler(event) {
  if (event.httpMethod !== 'GET') return methodNotAllowed(['GET']);
  try {
    if (!db) return json(503, { error: 'The product catalogue is temporarily unavailable.' });
    const authorization = event.headers?.authorization || event.headers?.Authorization || '';
    let isWholesale = false;
    if (authorization.startsWith('Bearer ')) {
      if (!auth) throw Object.assign(new Error('Customer sign-in is not available yet.'), { statusCode: 503 });
      const user = await auth.verifyIdToken(authorization.slice(7), true);
      const [adminSnap, customerSnap] = await Promise.all([
        db.collection('admins').doc(user.uid).get(),
        db.collection('customers').doc(user.uid).get()
      ]);
      if (adminSnap.exists) throw Object.assign(new Error('Administrator sessions cannot access customer shopping pages.'), { statusCode: 403 });
      const customer = customerSnap.exists ? customerSnap.data() : {};
      const role = String(customer.role || customer.accountRole || 'customer').toLowerCase();
      isWholesale = role === 'wholesale';
    }
    const snapshot = await db.collection('products').where('active', '==', true).get();
    const products = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })).filter(product => {
      const wholesaleOnly = product.wholesaleOnly === true || String(product.category || '').toLowerCase().startsWith('wholesale');
      return isWholesale || !wholesaleOnly;
    });
    return json(200, { products, access: isWholesale ? 'wholesale' : 'retail' });
  } catch (error) {
    const status = String(error.code || '').startsWith('auth/') ? 401 : error.statusCode || 400;
    return fail(error, status);
  }
}
