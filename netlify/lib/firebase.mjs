import { getApps, initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

const projectId = process.env.FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
if (!getApps().length && projectId && clientEmail && privateKey) {
  initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });
}
export const db = getApps().length ? getFirestore() : null;
export const auth = getApps().length ? getAuth() : null;
export { FieldValue };

export async function requireAdmin(event) {
  if (!db || !auth) throw Object.assign(new Error('Firebase Admin is not configured on Netlify.'), { statusCode: 503 });
  const header = event.headers?.authorization || event.headers?.Authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) throw Object.assign(new Error('Please sign in as an administrator.'), { statusCode: 401 });
  let decoded;
  try { decoded = await auth.verifyIdToken(token, true); }
  catch { throw Object.assign(new Error('Your admin session has expired. Sign in again.'), { statusCode: 401 }); }
  const adminDoc = await db.collection('admins').doc(decoded.uid).get();
  if (!adminDoc.exists || adminDoc.data()?.active === false || adminDoc.data()?.role !== 'admin') throw Object.assign(new Error('This account does not have SHOP SEY administrator access.'), { statusCode: 403 });
  return decoded;
}
