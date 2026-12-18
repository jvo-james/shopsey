import { auth, db, FieldValue } from '../lib/firebase.mjs';
import { json, fail, methodNotAllowed, parseBody, text } from '../lib/http.mjs';

const cleanProfile = (value = {}) => ({
  firstName: text(value.firstName, 80),
  lastName: text(value.lastName, 80),
  phone: text(value.phone, 40)
});
const cleanAddress = (value = {}, index = 0) => ({
  id: text(value.id, 64) || `address-${index + 1}`,
  label: text(value.label, 40) || 'Home',
  firstName: text(value.firstName, 80),
  lastName: text(value.lastName, 80),
  phone: text(value.phone, 40),
  address: text(value.address, 240),
  city: text(value.city, 100),
  region: text(value.region, 80),
  country: 'Ghana',
  isDefault: Boolean(value.isDefault)
});
const cleanCart = value => (Array.isArray(value) ? value : []).slice(0, 100).map(line => ({
  id: text(line.id, 140),
  size: text(line.size || 'One size', 40),
  colour: text(line.colour || '', 60),
  quantity: Math.max(1, Math.min(20, Math.floor(Number(line.quantity || 1))))
})).filter(line => line.id);
const cleanWishlist = value => [...new Set((Array.isArray(value) ? value : []).map(id => text(id, 140)).filter(Boolean))].slice(0, 200);

async function identify(event) {
  if (!auth || !db) throw Object.assign(new Error('Customer accounts are not connected yet.'), { statusCode: 503 });
  const header = event.headers?.authorization || event.headers?.Authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) throw Object.assign(new Error('Sign in to access your SHOP SEY account.'), { statusCode: 401 });
  const user = await auth.verifyIdToken(token, true);
  const adminDoc = await db.collection('admins').doc(user.uid).get();
  if (adminDoc.exists) throw Object.assign(new Error('This email is reserved for SHOP SEY administration. Use a customer account to access customer features.'), { statusCode: 403 });
  return user;
}

export async function handler(event) {
  if (!['GET', 'POST'].includes(event.httpMethod)) return methodNotAllowed(['GET', 'POST']);
  try {
    const user = await identify(event);
    const ref = db.collection('customers').doc(user.uid);

    if (event.httpMethod === 'GET') {
      const snap = await ref.get();
      const customer = snap.exists ? snap.data() : {};
      const profile = customer.profile || {
        firstName: customer.firstName || '',
        lastName: customer.lastName || '',
        phone: customer.phone || ''
      };
      return json(200, {
        profile: cleanProfile(profile),
        addresses: Array.isArray(customer.addresses) ? customer.addresses.slice(0, 20).map(cleanAddress) : [],
        savedCart: cleanCart(customer.savedCart),
        wishlistIds: cleanWishlist(customer.wishlistIds),
        email: user.email || customer.email || '',
        role: String(customer.role || customer.accountRole || 'customer').toLowerCase()
      });
    }

    const body = parseBody(event);
    const update = {
      uid: user.uid,
      email: String(user.email || '').trim().toLowerCase(),
      updatedAt: FieldValue.serverTimestamp()
    };
    if (Object.hasOwn(body, 'profile')) {
      const profile = cleanProfile(body.profile);
      update.profile = profile;
      update.firstName = profile.firstName;
      update.lastName = profile.lastName;
      update.phone = profile.phone;
    }
    if (Object.hasOwn(body, 'addresses')) {
      const addresses = (Array.isArray(body.addresses) ? body.addresses : []).slice(0, 20).map(cleanAddress);
      const defaultIndex = addresses.findIndex(address => address.isDefault);
      if (defaultIndex >= 0) addresses.forEach((address, index) => { address.isDefault = index === defaultIndex; });
      update.addresses = addresses;
    }
    if (Object.hasOwn(body, 'savedCart')) update.savedCart = cleanCart(body.savedCart);
    if (Object.hasOwn(body, 'wishlistIds')) update.wishlistIds = cleanWishlist(body.wishlistIds);

    await ref.set(update, { merge: true });
    return json(200, {
      success: true,
      profile: update.profile,
      addresses: update.addresses,
      savedCart: update.savedCart,
      wishlistIds: update.wishlistIds
    });
  } catch (error) {
    const status = String(error.code || '').startsWith('auth/') ? 401 : error.statusCode || 400;
    return fail(error, status);
  }
}
