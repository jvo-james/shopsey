import { db, auth, FieldValue } from '../lib/firebase.mjs';
import { json, parseBody, text, required, fail, methodNotAllowed } from '../lib/http.mjs';
import { releaseOrderReservations } from '../lib/order-service.mjs';

const money2 = value => Math.round(Number(value || 0) * 100) / 100;

export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed(['POST']);
  try {
    if (!db) return json(503, { error: 'Firebase is not connected yet. Add the Firebase Admin variables in Netlify and redeploy.' });
    if (!process.env.PAYSTACK_SECRET_KEY) return json(503, { error: 'Paystack is not connected yet. Add the Paystack secret key in Netlify.' });
    const body = parseBody(event);
    let customerUid = null;
    const authorization = event.headers?.authorization || event.headers?.Authorization || '';
    if (authorization.startsWith('Bearer ')) {
      if (!auth) throw Object.assign(new Error('Customer sign-in is not available yet.'), { statusCode: 503 });
      const decoded = await auth.verifyIdToken(authorization.slice(7));
      if (decoded.email && String(decoded.email).toLowerCase() !== String(body.customer?.email || '').trim().toLowerCase()) throw new Error('Please use the same email address as your SHOP SEY account.');
      customerUid = decoded.uid;
    }

    const customer = {
      firstName: required(body.customer?.firstName, 'First name'),
      lastName: required(body.customer?.lastName, 'Last name'),
      email: required(body.customer?.email, 'Email address').toLowerCase(),
      phone: required(body.customer?.phone, 'Phone number'),
      address: required(body.customer?.address, 'Street address'),
      city: required(body.customer?.city, 'City or town'),
      region: required(body.customer?.region, 'Region'),
      country: text(body.customer?.country || 'Ghana', 80),
      deliveryMethod: required(body.customer?.deliveryMethod, 'Delivery method'),
      notes: text(body.customer?.notes, 1200)
    };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) throw new Error('Enter a valid email address.');

    const requestedItems = Array.isArray(body.items) ? body.items : [];
    if (!requestedItems.length || requestedItems.length > 30) throw new Error('Your bag is empty or contains too many different items.');
    const normalized = requestedItems.map(requested => {
      const quantity = Math.floor(Number(requested.quantity || 1));
      if (!Number.isFinite(quantity) || quantity < 1 || quantity > 20) throw new Error('Each item quantity must be between 1 and 20.');
      return {
        id: required(requested.id, 'Product'), quantity,
        size: text(requested.size || 'One size', 40), colour: text(requested.colour || '', 60)
      };
    });
    const quantityByProduct = new Map();
    normalized.forEach(item => quantityByProduct.set(item.id, (quantityByProduct.get(item.id) || 0) + item.quantity));
    const reference = `SEYPAY-${Date.now()}-${Math.random().toString(36).slice(2,8).toUpperCase()}`;
    const siteUrl = (process.env.SITE_URL || process.env.URL || '').replace(/\/$/, '');
    if (!siteUrl) throw new Error('Set SITE_URL in Netlify so Paystack can return customers to SHOP SEY.');
    const submittedCode = text(body.discountCode, 40).toUpperCase();
    const processingRate = Math.max(0, Number(process.env.PROCESSING_FEE_RATE ?? '0.0295'));
    const pendingRef = db.collection('pendingOrders').doc(reference);
    const transactionRef = db.collection('transactions').doc(reference);

    // Read, price and reserve all products atomically. This also handles the same product
    // appearing on multiple bag lines in different sizes or colours.
    const totals = await db.runTransaction(async tx => {
      const productRefs = [...quantityByProduct.keys()].map(id => db.collection('products').doc(id));
      const productSnaps = await Promise.all(productRefs.map(ref => tx.get(ref)));
      const productMap = new Map(productSnaps.map(snap => [snap.id, snap]));
      const discountRef = submittedCode ? db.collection('discounts').doc(submittedCode) : null;
      const discountSnap = discountRef ? await tx.get(discountRef) : null;
      const productById = new Map();

      for (const id of quantityByProduct.keys()) {
        const snap = productMap.get(id);
        if (!snap?.exists || snap.data().active === false) throw new Error('One of the items in your bag is no longer available. Refresh the shop and try again.');
        const product = snap.data();
        const availability = product.availability || 'ready';
        if (availability === 'ready') {
          const stock = Number(product.stock || 0);
          const reserved = Number(product.reservedStock || 0);
          const requested = quantityByProduct.get(id);
          if (stock - reserved < requested) throw new Error(`${product.name} does not have enough available stock for this quantity.`);
        }
        const price = Number(product.price || 0);
        if (!Number.isFinite(price) || price <= 0) throw new Error(`The price for ${product.name} is not set correctly.`);
        productById.set(id, { ...product, availability, price });
      }

      const items = normalized.map(line => {
        const product = productById.get(line.id);
        return {
          id: line.id, name: product.name, category: product.category || '',
          image: product.images?.[0] || '', price: product.price, quantity: line.quantity,
          size: line.size, colour: line.colour, availability: product.availability,
          delivery: product.delivery || ''
        };
      });
      const subtotal = money2(items.reduce((sum, item) => sum + item.price * item.quantity, 0));
      let discount = 0;
      let discountCode = '';
      if (submittedCode) {
        if (!discountSnap?.exists || discountSnap.data().active === false) throw new Error('That discount code is not available.');
        const offer = discountSnap.data();
        const now = Date.now();
        if (offer.expiresAt && new Date(offer.expiresAt).getTime() < now) throw new Error('That discount code has expired.');
        if (Number(offer.minSpend || 0) > subtotal) throw new Error(`This code requires a minimum spend of GH₵${Number(offer.minSpend).toFixed(2)}.`);
        const uses = Number(offer.uses || 0) + Number(offer.reservedUses || 0);
        if (Number(offer.maxUses || 0) > 0 && uses >= Number(offer.maxUses)) throw new Error('That discount code has reached its usage limit.');
        discount = offer.type === 'fixed' ? Number(offer.value || 0) : subtotal * Number(offer.value || 0) / 100;
        discount = money2(Math.max(0, Math.min(subtotal, discount)));
        discountCode = submittedCode;
      }
      const discountedSubtotal = money2(subtotal - discount);
      const processingFee = money2(discountedSubtotal * processingRate);
      const amountDue = money2(discountedSubtotal + processingFee);
      const amountKobo = Math.round(amountDue * 100);
      const pending = {
        reference, customer, customerUid, items, subtotal, discount, discountCode,
        processingFee, amountDue, amountKobo, currency: 'GHS',
        paymentStatus: 'pending', status: 'pending', orderStatus: 'Awaiting payment', source: 'website',
        stockReserved: true, stockReservationsReleased: false,
        discountReserved: Boolean(discountCode), discountReservationReleased: false,
        reservationExpiresAt: Date.now() + 6 * 60 * 60 * 1000,
        createdAt: FieldValue.serverTimestamp()
      };

      for (const [id, quantity] of quantityByProduct.entries()) {
        const product = productById.get(id);
        if (product.availability === 'ready') tx.update(productMap.get(id).ref, { reservedStock: FieldValue.increment(quantity), updatedAt: FieldValue.serverTimestamp() });
      }
      if (discountRef) tx.update(discountRef, { reservedUses: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() });
      tx.set(pendingRef, pending);
      tx.set(transactionRef, {
        reference, status: 'initiated', amount: amountDue, currency: 'GHS',
        customerEmail: customer.email, customerName: `${customer.firstName} ${customer.lastName}`,
        createdAt: FieldValue.serverTimestamp()
      });
      return { amountDue, amountKobo };
    });

    let paystackResponse, result;
    try {
      paystackResponse = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          email: customer.email, amount: totals.amountKobo, currency: 'GHS', reference,
          callback_url: `${siteUrl}/confirmation.html?reference=${encodeURIComponent(reference)}`,
          metadata: { orderReference: reference, customerName: `${customer.firstName} ${customer.lastName}`, customerPhone: customer.phone, deliveryMethod: customer.deliveryMethod }
        })
      });
      result = await paystackResponse.json().catch(() => ({}));
      if (!paystackResponse.ok || !result.status || !result.data?.authorization_url) throw new Error(result.message || 'Paystack could not start the payment. Please try again.');
    } catch (error) {
      await releaseOrderReservations(reference, 'initialization_failed').catch(releaseError => console.error('Could not release stock reservation:', releaseError));
      await transactionRef.set({ status: 'initialization_failed', gatewayResponse: error.message || 'Payment initialization failed.', updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      throw error;
    }

    await pendingRef.set({ accessCode: result.data.access_code }, { merge: true });
    return json(200, { authorizationUrl: result.data.authorization_url, reference, amount: totals.amountDue, currency: 'GHS' });
  } catch (error) { return fail(error, error.statusCode || 400); }
}
