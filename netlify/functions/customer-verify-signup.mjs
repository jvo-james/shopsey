import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { auth, db, FieldValue } from '../lib/firebase.mjs';
import { json, fail, methodNotAllowed, parseBody, text } from '../lib/http.mjs';
import { sendEmail } from '../lib/mailer.mjs';
import { accountWelcomeEmail } from '../lib/email-templates.mjs';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const emailId = email => createHash('sha256').update(email).digest('hex');
const codeDigest = (email, code) => createHmac('sha256', process.env.CUSTOMER_SIGNUP_CODE_SECRET || process.env.FIREBASE_PRIVATE_KEY || process.env.FIREBASE_PROJECT_ID || 'shopsey-signup').update(`${email}:${code}`).digest('hex');
const safeEqual = (a, b) => {
  const left = Buffer.from(String(a)); const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
};

export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed(['POST']);
  try {
    if (!auth || !db) return json(503, { error: 'Customer accounts are not connected yet.' });
    const body = parseBody(event);
    const email = text(body.email, 254).toLowerCase();
    const code = text(body.code, 6);
    const password = String(body.password || '');
    const firstName = text(body.firstName, 80);
    const lastName = text(body.lastName, 80);
    if (!EMAIL_RE.test(email)) return json(400, { error: 'Enter a valid email address.' });
    if (!/^\d{6}$/.test(code)) return json(400, { error: 'Enter the six-digit verification code.' });
    if (password.length < 6) return json(400, { error: 'Your password must contain at least 6 characters.' });
    if (!firstName || !lastName) return json(400, { error: 'Enter your first and last name.' });

    const id = emailId(email);
    const codeRef = db.collection('customerSignupCodes').doc(id);
    let verificationError = null;
    await db.runTransaction(async transaction => {
      const snapshot = await transaction.get(codeRef);
      if (!snapshot.exists) { verificationError = 'Request a new verification code to continue.'; return; }
      const record = snapshot.data();
      if (record.status !== 'pending') { verificationError = 'This verification code has already been used. Request a new one.'; return; }
      if (!record.expiresAt?.toDate || record.expiresAt.toDate().getTime() < Date.now()) { verificationError = 'This verification code has expired. Request a new one.'; return; }
      if (Number(record.attempts || 0) >= 5) { verificationError = 'Too many incorrect attempts. Request a new verification code.'; return; }
      if (!safeEqual(record.codeHash, codeDigest(email, code))) {
        transaction.update(codeRef, { attempts: Number(record.attempts || 0) + 1 });
        verificationError = 'That code is not correct. Check the email and try again.';
        return;
      }
      transaction.update(codeRef, { status: 'verified', verifiedAt: FieldValue.serverTimestamp() });
    });
    if (verificationError) return json(400, { error: verificationError });

    let existing = null;
    try { existing = await auth.getUserByEmail(email); } catch (error) { if (error.code !== 'auth/user-not-found') throw error; }
    if (existing) {
      const adminDoc = await db.collection('admins').doc(existing.uid).get();
      await codeRef.delete().catch(() => {});
      if (adminDoc.exists) return json(409, { error: 'This email is reserved for SHOP SEY administration. Use a different email for your customer account.' });
      return json(409, { error: 'An account already exists with this email. Please sign in instead.' });
    }

    let customer;
    try {
      customer = await auth.createUser({
        email, password, emailVerified: true,
        displayName: `${firstName} ${lastName}`.trim(), disabled: false
      });
    } catch (error) {
      await codeRef.delete().catch(() => {});
      if (error.code === 'auth/email-already-exists') return json(409, { error: 'An account already exists with this email. Please sign in instead.' });
      throw error;
    }

    await db.collection('customers').doc(customer.uid).set({
      uid: customer.uid, email, emailVerified: true,
      profile: { firstName, lastName, phone: '' },
      firstName, lastName, phone: '', addresses: [], savedCart: [], wishlistIds: [],
      ordersCount: 0, totalSpent: 0,
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    const customToken = await auth.createCustomToken(customer.uid);
    await codeRef.delete().catch(() => {});
    const welcome = accountWelcomeEmail({ firstName });
    sendEmail({ to: email, ...welcome, eventKey: `account-welcome-${customer.uid}` })
      .catch(error => console.error('[customer-verify-signup] welcome email failed:', error.message));

    return json(200, { success: true, customToken, email, message: 'Your email is verified and your SHOP SEY account has been created.' });
  } catch (error) {
    console.error('[customer-verify-signup]', error);
    return fail(error, error.statusCode || 400);
  }
}
