import { db, FieldValue } from '../lib/firebase.mjs';
import { json, parseBody, required, text, fail, methodNotAllowed } from '../lib/http.mjs';
import { sendEmail } from '../lib/mailer.mjs';
import { contactCustomerEmail, contactAdminEmail } from '../lib/email-templates.mjs';
export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed(['POST']);
  try {
    if (!db) return json(503, { error: 'The contact form is not connected yet. Please use WhatsApp.' });
    const body = parseBody(event);
    if (text(body.website, 120)) return json(200, { success: true }); // honeypot
    const message = {
      name: required(body.name, 'Your name'),
      email: required(body.email, 'Email address').toLowerCase(),
      phone: text(body.phone, 40), orderNumber: text(body.orderNumber, 40),
      subject: required(body.subject, 'Subject'), message: required(body.message, 'Message'),
      status: 'new', createdAt: FieldValue.serverTimestamp()
    };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(message.email)) throw new Error('Enter a valid email address.');
    if (message.message.length < 8) throw new Error('Please add a little more detail to your message.');
    const doc = await db.collection('messages').add(message);
    const customerTemplate = contactCustomerEmail(message);
    const adminTemplate = contactAdminEmail(message);
    await Promise.allSettled([
      sendEmail({ to: message.email, ...customerTemplate, eventKey: `contact-customer-${doc.id}` }),
      sendEmail({ to: process.env.SHOPSEY_ADMIN_EMAIL, ...adminTemplate, eventKey: `contact-admin-${doc.id}` })
    ]);
    return json(200, { success: true, messageId: doc.id });
  } catch (error) { return fail(error, error.statusCode || 400); }
}
