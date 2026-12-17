import { db, FieldValue, requireAdmin } from '../lib/firebase.mjs';
import { json, parseBody, required, text, fail, methodNotAllowed } from '../lib/http.mjs';
import { sendEmail } from '../lib/mailer.mjs';
import { orderStatusEmail } from '../lib/email-templates.mjs';
const statuses = ['Order received','Preparing','Ready','Dispatched','Out for delivery','Delivered','On hold','Cancelled'];
export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed(['POST']);
  try {
    await requireAdmin(event);
    const body = parseBody(event);
    const reference = required(body.reference, 'Order reference');
    const status = required(body.status, 'Order status');
    if (!statuses.includes(status)) throw new Error('Choose a valid order status.');
    const ref = db.collection('orders').doc(reference);
    const snap = await ref.get();
    if (!snap.exists) return json(404, { error: 'Order not found.' });
    const order = { id: snap.id, ...snap.data() };
    const note = text(body.note, 1000);
    await ref.update({ orderStatus: status, statusUpdatedAt: FieldValue.serverTimestamp(), statusHistory: FieldValue.arrayUnion({ status, note, at: new Date().toISOString() }) });
    const updated = { ...order, orderStatus: status };
    const template = orderStatusEmail(updated, status, note);
    await sendEmail({ to: order.customer?.email, ...template, eventKey: `status-${reference}-${Date.now()}` }).catch(error => console.error('Order status email failed:', error.message));
    return json(200, { success: true, status });
  } catch (error) { return fail(error, error.statusCode || 400); }
}
