import { auth, db } from '../lib/firebase.mjs';
import { json, fail, methodNotAllowed } from '../lib/http.mjs';

export async function handler(event) {
  if (event.httpMethod !== 'GET') return methodNotAllowed(['GET']);
  try {
    if (!db || !auth) return json(503, { error: 'Wholesale access is not available right now.' });
    const authorization = event.headers?.authorization || event.headers?.Authorization || '';
    if (!authorization.startsWith('Bearer ')) throw Object.assign(new Error('Sign in with an approved wholesale account to view this collection.'), { statusCode: 401 });
    const user = await auth.verifyIdToken(authorization.slice(7), true);
    const [adminSnap, customerSnap] = await Promise.all([
      db.collection('admins').doc(user.uid).get(),
      db.collection('customers').doc(user.uid).get()
    ]);
    if (adminSnap.exists) throw Object.assign(new Error('Administrator accounts cannot shop in the wholesale collection.'), { statusCode: 403 });
    const customer = customerSnap.exists ? customerSnap.data() : {};
    const role = String(customer.role || customer.accountRole || 'customer').toLowerCase();
    if (role !== 'wholesale') throw Object.assign(new Error('Wholesale access is available to approved SHOP SEY wholesale customers. Please contact us if you need access.'), { statusCode: 403 });
    const snapshot = await db.collection('products').where('active', '==', true).get();
    const products = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })).filter(product =>
      (product.wholesaleEnabled === true || product.wholesaleOnly === true || String(product.category || '').toLowerCase().startsWith('wholesale')) && Number(product.wholesalePrice || 0) > 0
    ).map(product => ({
      id: product.id, wholesaleEnabled: true, name: product.name || '', category: product.category || '', description: product.description || '',
      images: Array.isArray(product.images) ? product.images : [], variants: Array.isArray(product.variants) ? product.variants.map(variant => ({ images: Array.isArray(variant.images) ? variant.images : [] })) : [],
      wholesalePrice: Number(product.wholesalePrice || 0), retailPrice: Number(product.price || 0),
      wholesaleMOQ: Math.max(1, Math.floor(Number(product.wholesaleMOQ || 1))),
      wholesaleStock: Math.max(0, Math.floor(Number(product.wholesaleStock || 0))),
      wholesaleReservedStock: Math.max(0, Math.floor(Number(product.wholesaleReservedStock || 0))),
      wholesalePackType: product.wholesalePackType === 'mixed-colours' ? 'mixed-colours' : 'single-colour',
      wholesalePackDescription: product.wholesalePackDescription || '',
      availability: product.availability || 'ready', createdAt: product.createdAt || null, active: product.active !== false
    }));
    return json(200, { products, access: 'wholesale', customer: { firstName: customer.firstName || customer.profile?.firstName || '' } });
  } catch (error) {
    const status = String(error.code || '').startsWith('auth/') ? 401 : error.statusCode || 400;
    return fail(error, status);
  }
}
