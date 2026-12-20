import { db, auth, FieldValue } from '../lib/firebase.mjs';
import { json, parseBody, text, required, fail, methodNotAllowed } from '../lib/http.mjs';
import { releaseOrderReservations } from '../lib/order-service.mjs';
import { adjustInventory, imageForLine } from '../lib/inventory.mjs';
import { calculateDealPricing } from '../lib/deal-pricing.mjs';

const money2 = value => Math.round(Number(value || 0) * 100) / 100;
const PROCESSING_FEE_RATE = 0.0195;

export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed(['POST']);
  try {
    if (!db) return json(503, { error: 'Firebase is not connected yet. Add the Firebase Admin variables in Netlify and redeploy.' });
    if (!process.env.PAYSTACK_SECRET_KEY) return json(503, { error: 'Paystack is not connected yet. Add the Paystack secret key in Netlify.' });
    const body = parseBody(event);
    let authenticatedCustomer = null;
    let authenticatedRole = 'customer';
    const authorization = event.headers?.authorization || event.headers?.Authorization || '';
    if (authorization.startsWith('Bearer ')) {
      if (!auth) throw Object.assign(new Error('Customer sign-in is not available yet.'), { statusCode: 503 });
      authenticatedCustomer = await auth.verifyIdToken(authorization.slice(7), true);
      const [adminDoc, customerDoc] = await Promise.all([
        db.collection('admins').doc(authenticatedCustomer.uid).get(),
        db.collection('customers').doc(authenticatedCustomer.uid).get()
      ]);
      if (adminDoc.exists) throw Object.assign(new Error('Please sign in with a customer account or continue as a guest to checkout.'), { statusCode: 403 });
      const customerRecord = customerDoc.exists ? customerDoc.data() : {};
      authenticatedRole = String(customerRecord.role || customerRecord.accountRole || 'customer').toLowerCase();
    }

    const customer = {
      firstName: required(body.customer?.firstName, 'First name'),
      lastName: required(body.customer?.lastName, 'Last name'),
      email: required(body.customer?.email, 'Email address').toLowerCase(),
      phone: required(body.customer?.phone, 'Phone number'),
      address: required(body.customer?.address, 'Street address'),
      city: required(body.customer?.city, 'City or town'),
      region: required(body.customer?.region, 'Region'),
      country: 'Ghana',
      deliveryMethod: required(body.customer?.deliveryMethod, 'Delivery method'),
      deliveryDestination: '',
      socialPlatform: text(body.customer?.socialPlatform, 24),
      socialHandle: text(body.customer?.socialHandle, 80),
      notes: text(body.customer?.notes, 1200)
    };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) throw new Error('Enter a valid email address.');
    // Any valid contact email is accepted. Associate the order with a Firebase customer
    // account only when the signed-in account email is the same as the checkout email.
    const customerUid = authenticatedCustomer?.email && String(authenticatedCustomer.email).trim().toLowerCase() === customer.email
      ? authenticatedCustomer.uid
      : null;
    const isAccra = customer.region.toLowerCase() === 'greater accra';
    if (isAccra && customer.deliveryMethod !== 'Dispatch') throw new Error('For addresses in Greater Accra, choose Accra dispatch.');
    if (!isAccra && !['Delivery company','Outside Accra delivery companies','Bus delivery'].includes(customer.deliveryMethod)) throw new Error('For addresses outside Greater Accra, choose a delivery company or Bus delivery.');
    const deliveryFee = !isAccra && customer.deliveryMethod === 'Bus delivery' ? 25 : 0;
    if (customer.socialPlatform && !['Snapchat','Instagram'].includes(customer.socialPlatform)) throw new Error('Choose Snapchat or Instagram as your social contact method.');

    const requestedItems = Array.isArray(body.items) ? body.items : [];
    if (!requestedItems.length || requestedItems.length > 30) throw new Error('Your cart is empty or contains too many different items.');
    const normalized = requestedItems.map(requested => {
      const quantity = Math.floor(Number(requested.quantity || 1));
      if (!Number.isFinite(quantity) || quantity < 1 || quantity > 20) throw new Error('Each item quantity must be between 1 and 20.');
      return { id: required(requested.id, 'Product'), quantity, size: text(requested.size || 'One size', 40), colour: text(requested.colour || '', 60) };
    });
    const linesByProduct = new Map();
    normalized.forEach(line => {
      if (!linesByProduct.has(line.id)) linesByProduct.set(line.id, []);
      linesByProduct.get(line.id).push(line);
    });

    const reference = `SEYPAY-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const siteUrl = (process.env.SITE_URL || process.env.URL || '').replace(/\/$/, '');
    if (!siteUrl) throw new Error('Set SITE_URL in Netlify so Paystack can return customers to SHOP SEY.');
    const submittedCode = text(body.discountCode, 40).toUpperCase();
    const pendingRef = db.collection('pendingOrders').doc(reference);
    const transactionRef = db.collection('transactions').doc(reference);

    const totals = await db.runTransaction(async tx => {
      const productRefs = [...linesByProduct.keys()].map(id => db.collection('products').doc(id));
      const productSnaps = await Promise.all(productRefs.map(ref => tx.get(ref)));
      const productMap = new Map(productSnaps.map(snap => [snap.id, snap]));
      const discountRef = submittedCode ? db.collection('discounts').doc(submittedCode) : null;
      const discountSnap = discountRef ? await tx.get(discountRef) : null;
      const productById = new Map();
      const inventoryUpdates = new Map();

      for (const id of linesByProduct.keys()) {
        const snap = productMap.get(id);
        if (!snap?.exists || snap.data().active === false) throw new Error('One of the items in your cart is no longer available. Refresh the shop and try again.');
        const product = snap.data();
        const wholesaleOnly = product.wholesaleOnly === true || String(product.category || '').toLowerCase().startsWith('wholesale');
        if (wholesaleOnly && authenticatedRole !== 'wholesale') throw new Error('This collection is reserved for wholesale customers. Sign in with a wholesale account to continue.');
        const availability = product.availability || 'ready';
        if (availability === 'ready') inventoryUpdates.set(id, adjustInventory(product, linesByProduct.get(id), 'reserve'));
        const price = Number(product.price || 0);
        if (!Number.isFinite(price) || price <= 0) throw new Error(`The price for ${product.name} is not set correctly.`);
        productById.set(id, { ...product, availability, price });
      }

      const dealPricing = calculateDealPricing(normalized, productById);
      const items = normalized.map((line, index) => {
        const product = productById.get(line.id);
        const variant = (product.variants || []).find(row => String(row.name || '').toLowerCase() === String(line.colour || '').toLowerCase());
        const legacyMulti = variant && (variant.isColorSet || variant.colorSetId || variant.breakdown || (Array.isArray(variant.setColors) && variant.setColors.length));
        const colourLabel = variant?.displayName || (legacyMulti ? `Multicolour ${(product.variants || []).indexOf(variant) + 1}` : line.colour) || '';
        const variantBreakdown = '';
        const lineTotal = money2(dealPricing.lineTotals[index] || product.price * line.quantity);
        return {
          id: line.id, name: product.name, category: product.category || '',
          image: imageForLine(product, line), price: money2(lineTotal / line.quantity), retailPrice: product.price,
          lineTotal, dealId: product.dealId || '', quantity: line.quantity,
          size: line.size, colour: line.colour, colourLabel, variantBreakdown, availability: product.availability,
          delivery: product.delivery || ''
        };
      });
      const subtotal = money2(dealPricing.subtotal);
      let discount = 0;
      let discountCode = '';
      if (submittedCode) {
        if (!discountSnap?.exists || discountSnap.data().active === false) throw new Error('That discount code is not available.');
        const offer = discountSnap.data();
        if (offer.expiresAt && new Date(offer.expiresAt).getTime() < Date.now()) throw new Error('That discount code has expired.');
        if (Number(offer.minSpend || 0) > subtotal) throw new Error(`This code requires a minimum spend of GH₵${Number(offer.minSpend).toFixed(2)}.`);
        const uses = Number(offer.uses || 0) + Number(offer.reservedUses || 0);
        if (Number(offer.maxUses || 0) > 0 && uses >= Number(offer.maxUses)) throw new Error('That discount code has reached its usage limit.');
        discount = offer.type === 'fixed' ? Number(offer.value || 0) : subtotal * Number(offer.value || 0) / 100;
        discount = money2(Math.max(0, Math.min(subtotal, discount)));
        discountCode = submittedCode;
      }
      const amountBeforeProcessing = money2(subtotal - discount + deliveryFee);
      const processingFee = money2(amountBeforeProcessing * PROCESSING_FEE_RATE);
      const amountDue = money2(amountBeforeProcessing + processingFee);
      const amountKobo = Math.round(amountDue * 100);
      const pending = {
        reference, customer, customerUid, items, subtotal, regularSubtotal: money2(dealPricing.lineTotals.reduce((sum, value, index) => sum + Number(productById.get(normalized[index].id)?.price || 0) * normalized[index].quantity, 0)), deals: dealPricing.deals, discount, discountCode, deliveryFee, processingFee,
        amountDue, amountKobo, currency: 'GHS', paymentStatus: 'pending', status: 'pending',
        orderStatus: 'Awaiting payment', source: 'website', stockReserved: true,
        stockReservationsReleased: false, discountReserved: Boolean(discountCode),
        discountReservationReleased: false, reservationExpiresAt: Date.now() + 6 * 60 * 60 * 1000,
        createdAt: FieldValue.serverTimestamp()
      };

      for (const [id, update] of inventoryUpdates.entries()) tx.update(productMap.get(id).ref, { ...update, updatedAt: FieldValue.serverTimestamp() });
      if (discountRef) tx.update(discountRef, { reservedUses: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() });
      tx.set(pendingRef, pending);
      tx.set(transactionRef, {
        reference, status: 'initiated', amount: amountDue, deliveryFee, processingFee, currency: 'GHS',
        customerEmail: customer.email, customerName: `${customer.firstName} ${customer.lastName}`,
        createdAt: FieldValue.serverTimestamp()
      });
      return { amountDue, amountKobo, deliveryFee, processingFee };
    });

    let paystackResponse, result;
    try {
      paystackResponse = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: customer.email, amount: totals.amountKobo, currency: 'GHS', reference,
          callback_url: `${siteUrl}/confirmation.html?reference=${encodeURIComponent(reference)}`,
          metadata: { orderReference: reference, customerName: `${customer.firstName} ${customer.lastName}`, customerPhone: customer.phone, deliveryMethod: customer.deliveryMethod, deliveryFee: totals.deliveryFee, processingFee: totals.processingFee, socialPlatform: customer.socialPlatform, socialHandle: customer.socialHandle }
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
    return json(200, { authorizationUrl: result.data.authorization_url, reference, amount: totals.amountDue, deliveryFee: totals.deliveryFee, processingFee: totals.processingFee, currency: 'GHS' });
  } catch (error) { return fail(error, error.statusCode || 400); }
}
