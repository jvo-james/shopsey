import { db, FieldValue } from '../lib/firebase.mjs';
import { json } from '../lib/http.mjs';
import { verifyPaystackWebhook, paystackVerify, finalizeSuccessfulPayment, releaseOrderReservations } from '../lib/order-service.mjs';
import { sendEmail } from '../lib/mailer.mjs';
import { paymentFailedEmail, refundEmail, refundFailedEmail } from '../lib/email-templates.mjs';

async function processEvent(payload) {
  const data = payload.data || {};
  const reference = data.reference || data.transaction_reference || data.transaction?.reference;

  if (payload.event === 'charge.success' && reference) {
    const verified = await paystackVerify(reference);
    await finalizeSuccessfulPayment(reference, verified);
    return;
  }

  if (payload.event === 'charge.failed' && reference) {
    const pendingRef = db.collection('pendingOrders').doc(reference);
    const pendingSnap = await pendingRef.get();
    // Ignore a late failure notification if this reference has already been finalized as paid.
    if (pendingSnap.exists && pendingSnap.data()?.status !== 'paid') {
      const pending = pendingSnap.data();
      await releaseOrderReservations(reference, 'failed');
      await pendingRef.set({ failureMessage: data.gateway_response || 'Payment failed', updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      await db.collection('transactions').doc(reference).set({
        reference, status: 'failed', amount: Number(data.amount || 0) / 100,
        currency: data.currency || 'GHS', customerEmail: data.customer?.email || pending.customer?.email || '',
        createdAt: FieldValue.serverTimestamp(), gatewayResponse: data.gateway_response || ''
      }, { merge: true });
      if (pending.customer?.email) {
        await sendEmail({ to: pending.customer.email, ...paymentFailedEmail(pending), eventKey: `payment-failed-${reference}` }).catch(() => {});
      }
    }
    return;
  }

  if (payload.event?.startsWith('refund.') && reference) {
    const refundStatus = payload.event.replace('refund.', '');
    const orderQuery = await db.collection('orders').where('reference', '==', reference).limit(1).get();
    const transactionRef = db.collection('transactions').doc(reference);
    await transactionRef.set({
      refundStatus,
      ...(refundStatus === 'processed' ? { status: 'refunded', refundAmount: Number(data.amount || 0) / 100, refundedAt: FieldValue.serverTimestamp() } : {}),
      ...(refundStatus === 'failed' ? { refundFailureReason: String(data.message || data.reason || 'Refund could not be processed').slice(0, 400) } : {}),
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    if (!orderQuery.empty) {
      const doc = orderQuery.docs[0];
      const order = { id: doc.id, ...doc.data() };
      await doc.ref.set({
        refundStatus,
        ...(refundStatus === 'processed' ? { refundAmount: Number(data.amount || 0) / 100, refundedAt: FieldValue.serverTimestamp() } : {}),
        updatedAt: FieldValue.serverTimestamp()
      }, { merge: true });
      if (refundStatus === 'processed') {
        const amount = Number(data.amount || 0) / 100;
        const template = refundEmail(order, amount);
        await sendEmail({ to: order.customer?.email, ...template, eventKey: `refund-${reference}-${data.id || 'processed'}` }).catch(() => {});
      } else if (refundStatus === 'failed') {
        const template = refundFailedEmail(order, data.message || data.reason || 'The payment provider has asked the merchant to review this refund.');
        await sendEmail({ to: order.customer?.email, ...template, eventKey: `refund-failed-${reference}-${data.id || 'failed'}` }).catch(() => {});
        await sendEmail({ to: process.env.SHOPSEY_ADMIN_EMAIL, ...template, subject: `Refund needs attention · ${order.orderNumber}`, eventKey: `refund-failed-admin-${reference}-${data.id || 'failed'}` }).catch(() => {});
      }
    }
    return;
  }

  // Paystack endpoint pings and event types not used by SHOP SEY are acknowledged safely.
}

export async function handler(event, context) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed.' }, { Allow: 'POST' });
  if (!db) return json(503, { error: 'Firebase is not configured.' });
  if (!verifyPaystackWebhook(event)) return json(401, { error: 'Invalid Paystack webhook signature.' });

  let payload;
  try {
    const rawBody = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : (event.body || '');
    payload = JSON.parse(rawBody || '{}');
  } catch {
    return json(400, { error: 'Webhook body is not valid JSON.' });
  }

  // Netlify's waitUntil lets Paystack receive a quick 200 while verified processing continues.
  if (typeof context?.waitUntil === 'function') {
    context.waitUntil(processEvent(payload).catch(error => console.error('Paystack webhook processing failed:', error)));
    return json(200, { received: true });
  }
  try {
    await processEvent(payload);
    return json(200, { received: true });
  } catch (error) {
    console.error('Paystack webhook processing failed:', error);
    return json(500, { error: 'Webhook processing failed. Paystack may retry this event.' });
  }
}
