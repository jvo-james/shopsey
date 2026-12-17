import { db, FieldValue, requireAdmin } from '../lib/firebase.mjs';
import { json, parseBody, required, text, fail, methodNotAllowed } from '../lib/http.mjs';
import { sendEmail } from '../lib/mailer.mjs';
import { orderStatusEmail } from '../lib/email-templates.mjs';
const statuses = ['Order received','Preparing','Ready','Ready for dispatch','Dispatched','Shipped from China','In transit to Ghana','Arrived in Ghana','Customs clearance','At local station','Out for delivery','Delivered','On hold','Cancelled'];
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
    const currentLocation = text(body.currentLocation || order.currentLocation || '', 120);
    const dateFrom = text(body.estimatedDeliveryFrom || order.estimatedDeliveryFrom || '', 10);
    const dateTo = text(body.estimatedDeliveryTo || order.estimatedDeliveryTo || '', 10);
    const validDate = value => !value || /^\d{4}-\d{2}-\d{2}$/.test(value);
    if (!validDate(dateFrom) || !validDate(dateTo)) throw new Error('Enter estimated delivery dates using the date fields.');
    if (dateFrom && dateTo && dateTo < dateFrom) throw new Error('The estimated delivery end date cannot be earlier than the start date.');
    const statusHistoryEntry = { status, note, location: currentLocation, estimatedDeliveryFrom: dateFrom, estimatedDeliveryTo: dateTo, at: new Date().toISOString() };
    await ref.update({ orderStatus: status, trackingStage: status, currentLocation, estimatedDeliveryFrom: dateFrom, estimatedDeliveryTo: dateTo, trackingUpdatedAt: FieldValue.serverTimestamp(), statusUpdatedAt: FieldValue.serverTimestamp(), statusHistory: FieldValue.arrayUnion(statusHistoryEntry) });
    const updated = { ...order, orderStatus: status, trackingStage: status, currentLocation, estimatedDeliveryFrom: dateFrom, estimatedDeliveryTo: dateTo };
    const template = orderStatusEmail(updated, status, note);
    await sendEmail({ to: order.customer?.email, ...template, eventKey: `status-${reference}-${Date.now()}` }).catch(error => console.error('Order status email failed:', error.message));
    return json(200, { success: true, status });
  } catch (error) { return fail(error, error.statusCode || 400); }
}
