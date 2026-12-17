import crypto from 'node:crypto';
import { db, FieldValue } from '../lib/firebase.mjs';
import { json, parseBody, required, fail, methodNotAllowed } from '../lib/http.mjs';
import { sendEmail } from '../lib/mailer.mjs';
import { newsletterWelcomeEmail } from '../lib/email-templates.mjs';
export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed(['POST']);
  try {
    if (!db) return json(503, { error: 'Newsletter sign-up is not connected yet.' });
    const body = parseBody(event);
    const email = required(body.email, 'Email address').toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
    const id = crypto.createHash('sha256').update(email).digest('hex');
    const ref = db.collection('subscribers').doc(id);
    const existing = await ref.get();
    await ref.set({ email, status: 'subscribed', updatedAt: FieldValue.serverTimestamp(), ...(existing.exists ? {} : { createdAt: FieldValue.serverTimestamp() }) }, { merge: true });
    if (!existing.exists) {
      const template = newsletterWelcomeEmail(email);
      await sendEmail({ to: email, ...template, eventKey: `newsletter-${id}` }).catch(error => console.error('Welcome email failed:', error.message));
    }
    return json(200, { success: true });
  } catch (error) { return fail(error, error.statusCode || 400); }
}
