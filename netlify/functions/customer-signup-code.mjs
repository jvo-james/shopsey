import { randomInt, createHash, createHmac } from 'node:crypto';
import { Timestamp } from 'firebase-admin/firestore';
import { auth, db } from '../lib/firebase.mjs';
import { json, fail, methodNotAllowed, parseBody, text } from '../lib/http.mjs';
import { sendEmail } from '../lib/mailer.mjs';
import { customerSignupCodeEmail } from '../lib/email-templates.mjs';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_TTL = 10 * 60 * 1000;
const RESEND_COOLDOWN = 60 * 1000;
const DAILY_LIMIT = 5;
const emailId = email => createHash('sha256').update(email).digest('hex');
const codeDigest = (email, code) => createHmac('sha256', process.env.CUSTOMER_SIGNUP_CODE_SECRET || process.env.FIREBASE_PRIVATE_KEY || process.env.FIREBASE_PROJECT_ID || 'shopsey-signup').update(`${email}:${code}`).digest('hex');

export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed(['POST']);
  try {
    if (!auth || !db) return json(503, { error: 'Customer accounts are not connected yet.' });
    if (!process.env.RESEND_API_KEY || !process.env.SHOPSEY_FROM_EMAIL) return json(503, { error: 'Customer verification email is not configured yet. Please contact SHOP SEY.' });
    const body = parseBody(event);
    const email = text(body.email, 254).toLowerCase();
    const firstName = text(body.firstName, 80);
    if (!EMAIL_RE.test(email)) return json(400, { error: 'Enter a valid email address.' });
    if (!firstName) return json(400, { error: 'Enter your first name.' });

    try {
      const existing = await auth.getUserByEmail(email);
      const admin = await db.collection('admins').doc(existing.uid).get();
      if (admin.exists) return json(409, { error: 'This email is reserved for SHOP SEY administration. Use a different email for your customer account.' });
      return json(409, { error: 'An account already exists with this email. Please sign in instead.' });
    } catch (error) {
      if (error.code !== 'auth/user-not-found') throw error;
    }

    const now = Date.now();
    const code = String(randomInt(100000, 1000000));
    const id = emailId(email);
    const ref = db.collection('customerSignupCodes').doc(id);
    let blocked = null;
    await db.runTransaction(async transaction => {
      const snapshot = await transaction.get(ref);
      const previous = snapshot.exists ? snapshot.data() : {};
      const lastSent = Number(previous.lastSentAtMs || 0);
      if (lastSent && now - lastSent < RESEND_COOLDOWN) {
        blocked = { status: 429, message: 'Please wait one minute before requesting another code.' };
        return;
      }
      const sameDayWindow = Number(previous.windowStartedAtMs || 0) && now - Number(previous.windowStartedAtMs) < 24 * 60 * 60 * 1000;
      const sends = sameDayWindow ? Number(previous.dailySends || 0) : 0;
      if (sends >= DAILY_LIMIT) {
        blocked = { status: 429, message: 'You have requested several codes today. Please try again tomorrow or contact SHOP SEY.' };
        return;
      }
      transaction.set(ref, {
        email, codeHash: codeDigest(email, code), attempts: 0, status: 'pending',
        createdAt: Timestamp.fromMillis(now), lastSentAtMs: now,
        expiresAt: Timestamp.fromMillis(now + CODE_TTL), windowStartedAtMs: sameDayWindow ? Number(previous.windowStartedAtMs) : now,
        dailySends: sends + 1
      });
    });
    if (blocked) return json(blocked.status, { error: blocked.message });

    try {
      const template = customerSignupCodeEmail({ firstName, code });
      const sent = await sendEmail({ to: email, ...template, eventKey: `customer-signup-code-${id}-${now}` });
      if (sent?.skipped) throw new Error('Resend did not send the verification email. Check the Resend environment variables.');
    } catch (error) {
      await ref.delete().catch(() => {});
      throw error;
    }

    return json(200, { success: true, message: 'A six-digit verification code has been sent to your email. It expires in 10 minutes.' });
  } catch (error) {
    console.error('[customer-signup-code]', error);
    return fail(error, error.statusCode || 400);
  }
}
