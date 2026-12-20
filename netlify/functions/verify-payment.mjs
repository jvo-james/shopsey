import { json, fail, methodNotAllowed } from '../lib/http.mjs';
import { paystackVerify, finalizeSuccessfulPayment } from '../lib/order-service.mjs';
export async function handler(event) {
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'POST') return methodNotAllowed(['GET','POST']);
  try {
    const reference = event.queryStringParameters?.reference || (event.body ? JSON.parse(event.body).reference : '');
    if (!reference) return json(400, { error: 'Payment reference is missing.' });
    const verified = await paystackVerify(reference);
    const order = await finalizeSuccessfulPayment(reference, verified);
    return json(200, { confirmed: true, order: {
      orderNumber: order.orderNumber, reference: order.reference, paymentStatus: order.paymentStatus,
      orderStatus: order.orderStatus, orderType: order.orderType || 'retail', amountPaid: order.amountPaid, subtotal: order.subtotal, deliveryFee: Number(order.deliveryFee || 0), processingFee: Number(order.processingFee || 0),
      customer: order.customer, items: order.items,
      createdAt: order.createdAt?.toDate ? order.createdAt.toDate().toISOString() : new Date().toISOString()
    } });
  } catch (error) { return fail(error, 400); }
}
