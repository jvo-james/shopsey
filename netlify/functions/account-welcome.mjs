import { auth, db, FieldValue } from '../lib/firebase.mjs';
import { json, fail, methodNotAllowed } from '../lib/http.mjs';
import { sendEmail } from '../lib/mailer.mjs';
import { accountWelcomeEmail } from '../lib/email-templates.mjs';

export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed(['POST']);
  try {
    if (!auth || !db) return json(503, { error: 'Customer accounts are not connected yet.' });
    const header = event.headers?.authorization || event.headers?.Authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return json(401, { error: 'Sign in to continue.' });
    const user = await auth.verifyIdToken(token, true);
    const adminDoc = await db.collection('admins').doc(user.uid).get();
    if (adminDoc.exists) return json(403, { error: 'Administrator accounts cannot create customer profiles.' });
    const email = String(user.email || '').trim().toLowerCase();
    if (!email) return json(400, { error: 'Your account needs an email address.' });
    const ref = db.collection('customers').doc(user.uid);
    const existing = await ref.get();
    await ref.set({
      uid: user.uid, email, updatedAt: FieldValue.serverTimestamp(),
      ...(existing.exists ? {} : { ordersCount: 0, totalSpent: 0, createdAt: FieldValue.serverTimestamp() })
    }, { merge: true });
    if (!existing.exists) {
      const template = accountWelcomeEmail({ firstName: user.name || '' });
      await sendEmail({ to: email, ...template, eventKey: `account-welcome-${user.uid}` }).catch(error => console.error('Account welcome email failed:', error.message));
    }
    return json(200, { success: true });
  } catch (error) {
    const status = String(error.code || '').startsWith('auth/') ? 401 : error.statusCode || 400;
    return fail(error, status);
  }
}
