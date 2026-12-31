import crypto from 'node:crypto';
import { db, FieldValue } from './firebase.mjs';
import { sendEmail } from './mailer.mjs';
import { customerOrderEmail, adminOrderEmail, lowStockEmail } from './email-templates.mjs';
import { adjustInventory, adjustWholesaleInventory } from './inventory.mjs';

export async function paystackVerify(reference) {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) throw new Error('Paystack secret key is not configured on Netlify.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  let response;
  try {
    response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secret}`, Accept: 'application/json' }, signal: controller.signal
    });
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('Paystack verification is taking longer than expected. The payment has not been marked failed; please refresh this page shortly.');
    throw error;
  } finally { clearTimeout(timer); }
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.status) throw new Error(result.message || 'Paystack could not verify this payment.');
  return result.data;
}

export function verifyPaystackWebhook(event) {
  const raw = event.rawBody || event.body || '';
  const rawBuffer = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw), event.isBase64Encoded ? 'base64' : 'utf8');
  const headers = event.headers || {};
  const paystackSignature = headers['paystack-signature'] || headers['Paystack-Signature'];
  const webhookSecret = process.env.PAYSTACK_WEBHOOK_SECRET;
  if (paystackSignature && webhookSecret) {
    const parts = String(paystackSignature).split(',').map(part => part.trim());
    const timestamp = parts.find(part => part.startsWith('t='))?.slice(2);
    const versions = parts.filter(part => part.startsWith('v1=')).map(part => part.slice(3));
    const time = Number(timestamp);
    if (!Number.isFinite(time) || Math.abs(Date.now() / 1000 - time) > 300) return false;
    const expected = crypto.createHmac('sha512', webhookSecret).update(Buffer.concat([Buffer.from(`${timestamp}.`), rawBuffer])).digest('hex');
    return versions.some(version => {
      const separator = version.indexOf(':');
      const signature = separator >= 0 ? version.slice(separator + 1) : version;
      if (!/^[a-f0-9]{128}$/i.test(signature)) return false;
      const actual = Buffer.from(signature, 'hex');
      const wanted = Buffer.from(expected, 'hex');
      return actual.length === wanted.length && crypto.timingSafeEqual(actual, wanted);
    });
  }
  const legacySignature = headers['x-paystack-signature'] || headers['X-Paystack-Signature'];
  if (legacySignature && process.env.PAYSTACK_SECRET_KEY) {
    const expected = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY).update(rawBuffer).digest();
    if (!/^[a-f0-9]{128}$/i.test(String(legacySignature))) return false;
    const actual = Buffer.from(String(legacySignature), 'hex');
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  }
  return false;
}

export async function releaseOrderReservations(reference, status = 'failed') {
  if (!db) return false;
  const pendingRef = db.collection('pendingOrders').doc(reference);
  let released = false;
  await db.runTransaction(async tx => {
    const pendingSnap = await tx.get(pendingRef);
    if (!pendingSnap.exists) return;
    const pending = pendingSnap.data();
    if (pending.status === 'paid' || pending.stockReservationsReleased) return;
    const linesByProduct = new Map();
    for (const item of pending.items || []) {
      if (pending.orderType !== 'wholesale' && (item.availability || 'ready') !== 'ready') continue;
      if (!linesByProduct.has(item.id)) linesByProduct.set(item.id, []);
      linesByProduct.get(item.id).push(item);
    }
    const productRefs = [...linesByProduct.keys()].map(id => db.collection('products').doc(id));
    const productSnaps = await Promise.all(productRefs.map(ref => tx.get(ref)));
    const discountRef = pending.discountCode ? db.collection('discounts').doc(pending.discountCode) : null;
    const discountSnap = discountRef ? await tx.get(discountRef) : null;
    productSnaps.forEach(snap => {
      if (!snap.exists) return;
      const update = pending.orderType === 'wholesale'
        ? adjustWholesaleInventory(snap.data(), linesByProduct.get(snap.id) || [], 'release')
        : adjustInventory(snap.data(), linesByProduct.get(snap.id) || [], 'release');
      tx.update(snap.ref, { ...update, updatedAt: FieldValue.serverTimestamp() });
    });
    if (pending.discountReserved && discountSnap?.exists && !pending.discountReservationReleased) {
      tx.update(discountRef, { reservedUses: Math.max(0, Number(discountSnap.data().reservedUses || 0) - 1), updatedAt: FieldValue.serverTimestamp() });
    }
    tx.set(pendingRef, {
      status, stockReservationsReleased: true, discountReservationReleased: true,
      reservationReleasedAt: FieldValue.serverTimestamp(), reservationExpiresAt: null, updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    released = true;
  });
  return released;
}

export async function finalizeSuccessfulPayment(reference, verified) {
  if (!verified || verified.status !== 'success') throw new Error('This Paystack transaction is not marked as successful.');
  const pendingRef = db.collection('pendingOrders').doc(reference);
  const orderRef = db.collection('orders').doc(reference);
  const transactionRef = db.collection('transactions').doc(reference);
  let finalOrder;
  let createdNow = false;
  const lowStock = [];
  await db.runTransaction(async tx => {
    const [existing, pendingSnap] = await Promise.all([tx.get(orderRef), tx.get(pendingRef)]);
    if (existing.exists) { finalOrder = { id: reference, ...existing.data() }; return; }
    if (!pendingSnap.exists) throw new Error('The order details for this payment could not be found. Please contact SHOP SEY with your Paystack reference.');
    const pending = pendingSnap.data();
    const expectedAmount = Number(pending.amountKobo);
    if (String(verified.reference) !== String(reference)) throw new Error('The payment reference does not match.');
    if (Number(verified.amount) !== expectedAmount) throw new Error('The verified payment amount does not match this order.');
    if (String(verified.currency).toUpperCase() !== 'GHS') throw new Error('The payment currency does not match this order.');

    const linesByProduct = new Map();
    for (const item of pending.items || []) {
      if (pending.orderType !== 'wholesale' && (item.availability || 'ready') !== 'ready') continue;
      if (!linesByProduct.has(item.id)) linesByProduct.set(item.id, []);
      linesByProduct.get(item.id).push(item);
    }
    const productRefs = [...linesByProduct.keys()].map(id => db.collection('products').doc(id));
    const productSnaps = await Promise.all(productRefs.map(ref => tx.get(ref)));
    const productMap = new Map(productSnaps.map(snap => [snap.id, snap]));
    const counterRef = db.collection('settings').doc('orderCounter');
    const discountRef = pending.discountCode ? db.collection('discounts').doc(pending.discountCode) : null;
    const customerRef = pending.customerUid ? db.collection('customers').doc(pending.customerUid) : null;
    const [counterSnap, discountSnap, customerSnap] = await Promise.all([
      tx.get(counterRef),
      discountRef ? tx.get(discountRef) : Promise.resolve(null),
      customerRef ? tx.get(customerRef) : Promise.resolve(null)
    ]);

    const inventoryUpdates = new Map();
    for (const [id, lines] of linesByProduct.entries()) {
      const snap = productMap.get(id);
      if (!snap?.exists) throw new Error('A product in this paid order is no longer in the catalogue. Please contact SHOP SEY.');
      const update = pending.orderType === 'wholesale'
        ? adjustWholesaleInventory(snap.data(), lines, 'consume', { useReservation: Boolean(pending.stockReserved && !pending.stockReservationsReleased) })
        : adjustInventory(snap.data(), lines, 'consume', { useReservation: Boolean(pending.stockReserved && !pending.stockReservationsReleased) });
      inventoryUpdates.set(id, update);
      const nextStock = Number(pending.orderType === 'wholesale' ? (update.wholesaleStock ?? snap.data().wholesaleStock ?? 0) : (update.stock ?? snap.data().stock ?? 0));
      if (nextStock <= Number(snap.data().lowStockThreshold ?? 3)) lowStock.push({ name: snap.data().name || id, stock: nextStock, id, wholesale: pending.orderType === 'wholesale' });
    }
    for (const [id, update] of inventoryUpdates.entries()) tx.update(productMap.get(id).ref, { ...update, updatedAt: FieldValue.serverTimestamp() });

    const orderSequence = Number(counterSnap.data()?.lastNumber || 0) + 1;
    const orderNumber = `SEY-${String(orderSequence).padStart(7, '0')}`;
    const items = (pending.items || []).map(item => ({ ...item }));
    createdNow = true;
    finalOrder = {
      ...pending,
      id: reference,
      reference,
      orderNumber,
      items,
      paymentStatus: 'paid',
      orderStatus: 'Order received',
      amountPaid: Number(verified.amount) / 100,
      paidAt: FieldValue.serverTimestamp(),
      createdAt: FieldValue.serverTimestamp(),
      statusHistory: [{ status: 'Order received', note: 'Payment confirmed by Paystack.', at: new Date().toISOString() }],
      paystack: { reference: verified.reference, channel: verified.channel || '', paidAt: verified.paid_at || '', gatewayResponse: verified.gateway_response || '' }
    };
    tx.set(counterRef, { lastNumber: orderSequence, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    if (discountRef && discountSnap?.exists) {
      const reservedUses = Number(discountSnap.data().reservedUses || 0);
      tx.update(discountRef, {
        uses: FieldValue.increment(1),
        ...(pending.discountReserved && !pending.discountReservationReleased ? { reservedUses: Math.max(0, reservedUses - 1) } : {}),
        updatedAt: FieldValue.serverTimestamp()
      });
    }
    if (customerRef) tx.set(customerRef, {
      uid: pending.customerUid, email: pending.customer?.email || '',
      firstName: pending.customer?.firstName || '', lastName: pending.customer?.lastName || '',
      phone: pending.customer?.phone || '', country: pending.customer?.country || 'Ghana',
      ordersCount: FieldValue.increment(1), totalSpent: FieldValue.increment(Number(verified.amount) / 100),
      lastOrderNumber: orderNumber, lastOrderAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
      ...(customerSnap?.exists ? {} : { createdAt: FieldValue.serverTimestamp() })
    }, { merge: true });
    tx.set(orderRef, finalOrder);
    tx.set(transactionRef, {
      reference, orderNumber, status: 'success', amount: Number(verified.amount) / 100, deliveryFee: Number(pending.deliveryFee || 0), processingFee: Number(pending.processingFee || 0),
      currency: verified.currency || 'GHS', channel: verified.channel || '', orderType: pending.orderType || 'retail', customerEmail: pending.customer?.email || verified.customer?.email || '',
      paidAt: verified.paid_at || null, createdAt: FieldValue.serverTimestamp(), customerName: `${pending.customer?.firstName || ''} ${pending.customer?.lastName || ''}`.trim()
    });
    tx.set(pendingRef, {
      status: 'paid', orderNumber, finalizedAt: FieldValue.serverTimestamp(),
      stockReservationsReleased: true, discountReservationReleased: true, reservationExpiresAt: null
    }, { merge: true });
  });
  if (createdNow && finalOrder?.paymentStatus === 'paid' && finalOrder.abandonedCartId) {
    await db.collection('abandonedCarts').doc(finalOrder.abandonedCartId).set({ status:'converted', convertedAt:FieldValue.serverTimestamp(), orderReference:reference, updatedAt:FieldValue.serverTimestamp() }, { merge:true }).catch(error => console.warn('[CART] Could not mark abandoned cart converted:', error.message));
  }
  if (createdNow && finalOrder?.paymentStatus === 'paid') {
    const customerEmail = finalOrder.customer?.email;
    let settingsTimer;
    const notificationSettings = await Promise.race([
      db.collection('settings').doc('notifications').get().catch(() => null),
      new Promise(resolve => { settingsTimer = setTimeout(() => resolve(null), 500); })
    ]);
    clearTimeout(settingsTimer);
    const notificationData = notificationSettings?.exists ? notificationSettings.data() : {};
    const adminEmail = notificationData?.adminEmail || process.env.SHOPSEY_ADMIN_EMAIL;
    const customerTemplate = customerOrderEmail(finalOrder);
    const adminTemplate = adminOrderEmail(finalOrder);
    const emailWork = Promise.allSettled([
      sendEmail({ to: customerEmail, ...customerTemplate, eventKey: `order-customer-${reference}` }),
      ...(notificationData?.newOrderAlerts === false ? [] : [sendEmail({ to: adminEmail, ...adminTemplate, eventKey: `order-admin-${reference}` })]),
      ...(notificationData?.lowStockAlerts === false ? [] : lowStock.map(product => sendEmail({ to: adminEmail, ...lowStockEmail(product), eventKey: `low-stock-${reference}-${product.id}` })))
    ]);
    // A receipt must not wait on slow email delivery. Allow a short bounded window
    // for serverless runtimes to finish the sends, then return the committed order.
    let emailTimer;
    await Promise.race([emailWork, new Promise(resolve => { emailTimer = setTimeout(resolve, 1200); })]);
    clearTimeout(emailTimer);
  }
  return finalOrder;
}
