import { db, FieldValue } from '../lib/firebase.mjs';
import { paystackVerify, finalizeSuccessfulPayment, releaseOrderReservations } from '../lib/order-service.mjs';
import { sendEmail } from '../lib/mailer.mjs';
import { paymentFailedEmail } from '../lib/email-templates.mjs';

export async function handler() {
  if (!db) return { statusCode: 503, body: 'Firebase is not configured.' };
  const now = Date.now();
  const expired = await db.collection('pendingOrders').where('reservationExpiresAt', '<=', now).limit(10).get();
  let checked = 0;
  let released = 0;
  let finalized = 0;

  await Promise.all(expired.docs.map(async doc => {
    const pending = doc.data();
    if (pending.status !== 'pending' || pending.stockReservationsReleased) {
      // Clear legacy terminal records so they cannot occupy the first page forever.
      await doc.ref.set({ reservationExpiresAt: null }, { merge: true }).catch(() => {});
      return;
    }
    checked++;
    try {
      const verified = await paystackVerify(doc.id);
      if (verified.status === 'success') {
        await finalizeSuccessfulPayment(doc.id, verified);
        finalized++;
        return;
      }
      const terminal = ['failed', 'abandoned', 'reversed'].includes(String(verified.status || '').toLowerCase());
      if (!terminal) {
        // Pending/unknown is not proof of failure. Keep stock reserved and defer
        // the next check so one uncertain payment cannot starve the batch.
        await doc.ref.set({ reservationExpiresAt: Date.now() + 24 * 60 * 60 * 1000 }, { merge: true });
        return;
      }
      await releaseOrderReservations(doc.id, 'expired');
      await db.collection('transactions').doc(doc.id).set({ status: 'expired', updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      if (pending.customer?.email) {
        await sendEmail({ to: pending.customer.email, ...paymentFailedEmail(pending), eventKey: `payment-expired-${doc.id}` }).catch(() => {});
      }
      released++;
    } catch (error) {
      // Leave stock reserved when Paystack is unreachable; retry in a later run.
      await doc.ref.set({ reservationExpiresAt: Date.now() + 24 * 60 * 60 * 1000 }, { merge: true }).catch(() => {});
      console.error(`Could not expire reservation ${doc.id}:`, error.message);
    }
  }));
  return { statusCode: 200, body: JSON.stringify({ checked, released, finalized }) };
}
