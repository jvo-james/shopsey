import { db, FieldValue } from '../lib/firebase.mjs';
import { paystackVerify, finalizeSuccessfulPayment, releaseOrderReservations } from '../lib/order-service.mjs';
import { sendEmail } from '../lib/mailer.mjs';
import { paymentFailedEmail } from '../lib/email-templates.mjs';

export async function handler() {
  if (!db) return { statusCode: 503, body: 'Firebase is not configured.' };
  const now = Date.now();
  const expired = await db.collection('pendingOrders').where('reservationExpiresAt', '<=', now).limit(100).get();
  let checked = 0;
  let released = 0;
  let finalized = 0;

  for (const doc of expired.docs) {
    const pending = doc.data();
    if (pending.status !== 'pending' || pending.stockReservationsReleased) continue;
    checked++;
    try {
      const verified = await paystackVerify(doc.id);
      if (verified.status === 'success') {
        await finalizeSuccessfulPayment(doc.id, verified);
        finalized++;
        continue;
      }
      await releaseOrderReservations(doc.id, 'expired');
      await db.collection('transactions').doc(doc.id).set({ status: 'expired', updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      if (pending.customer?.email) {
        await sendEmail({ to: pending.customer.email, ...paymentFailedEmail(pending), eventKey: `payment-expired-${doc.id}` }).catch(() => {});
      }
      released++;
    } catch (error) {
      // Leave the reservation in place when Paystack cannot be reached. The next scheduled
      // run will retry rather than releasing stock while payment status is uncertain.
      console.error(`Could not expire reservation ${doc.id}:`, error.message);
    }
  }
  return { statusCode: 200, body: JSON.stringify({ checked, released, finalized }) };
}
