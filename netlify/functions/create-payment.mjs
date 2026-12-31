import { createHash } from 'node:crypto';
import { db, auth, FieldValue } from '../lib/firebase.mjs';
import { json, parseBody, text, required, fail, methodNotAllowed } from '../lib/http.mjs';
import { releaseOrderReservations } from '../lib/order-service.mjs';
import { adjustInventory, adjustWholesaleInventory, imageForLine } from '../lib/inventory.mjs';
import { calculateDealPricing } from '../lib/deal-pricing.mjs';

const money2 = value => Math.round(Number(value || 0) * 100) / 100;
const PROCESSING_FEE_RATE = 0.0195;

async function recordPaymentStateQuickly(write, timeoutMs = 1500) {
  let timer;
  await Promise.race([
    write.catch(error => console.error('[PAYMENT] Could not persist payment state:', error.message)),
    new Promise(resolve => { timer = setTimeout(resolve, timeoutMs); })
  ]).finally(() => clearTimeout(timer));
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed(['POST']);
  try {
    if (!db) return json(503, { error: 'Firebase is not connected yet. Add the Firebase Admin variables in Netlify and redeploy.' });
    if (!process.env.PAYSTACK_SECRET_KEY) return json(503, { error: 'Paystack is not connected yet. Add the Paystack secret key in Netlify.' });
    const body = parseBody(event);
    const isWholesaleOrder = body.wholesale === true;
    let authenticatedCustomer = null;
    const authorization = event.headers?.authorization || event.headers?.Authorization || '';
    if (authorization.startsWith('Bearer ')) {
      if (!auth) throw Object.assign(new Error('Customer sign-in is not available yet.'), { statusCode: 503 });
      const decodedUser = await auth.verifyIdToken(authorization.slice(7), true);
      const adminDoc = await db.collection('admins').doc(decodedUser.uid).get();
      // Admin sessions may browse and place public wholesale orders too. Do not
      // attach an administrator identity to a customer order.
      authenticatedCustomer = adminDoc.exists ? null : decodedUser;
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
    if (isAccra && !['Dispatch','Yango delivery'].includes(customer.deliveryMethod)) throw new Error('For addresses in Greater Accra, choose Accra dispatch or Yango delivery.');
    if (!isAccra && !['Delivery company','Outside Accra delivery companies','Bus delivery'].includes(customer.deliveryMethod)) throw new Error('Yango delivery is available only in Greater Accra. Choose a delivery company or Bus delivery for this region.');
    const deliveryFee = !isAccra && customer.deliveryMethod === 'Bus delivery' ? 25 : 0;
    if (customer.socialPlatform && !['Snapchat','Instagram'].includes(customer.socialPlatform)) throw new Error('Choose Snapchat or Instagram as your social contact method.');

    const requestedItems = Array.isArray(body.items) ? body.items : [];
    if (!requestedItems.length || requestedItems.length > 30) throw new Error('Your cart is empty or contains too many different items.');
    const normalized = requestedItems.map(requested => {
      const quantity = Math.floor(Number(requested.quantity || 1));
      const maxQuantity = isWholesaleOrder ? 50000 : 20;
      if (!Number.isFinite(quantity) || quantity < 1 || quantity > maxQuantity) throw new Error(`Each item quantity must be between 1 and ${maxQuantity.toLocaleString('en-US')}.`);
      return { id: required(requested.id, 'Product'), quantity, size: isWholesaleOrder ? 'Wholesale pack' : text(requested.size || 'One size', 40), colour: isWholesaleOrder ? '' : text(requested.colour || '', 60), wholesale: isWholesaleOrder };
    });
    const linesByProduct = new Map();
    normalized.forEach(line => {
      if (!linesByProduct.has(line.id)) linesByProduct.set(line.id, []);
      linesByProduct.get(line.id).push(line);
    });

    const suppliedAttemptId = event.headers?.['idempotency-key'] || event.headers?.['Idempotency-Key'] || '';
    const attemptId = /^[A-Za-z0-9_-]{16,80}$/.test(String(suppliedAttemptId))
      ? String(suppliedAttemptId)
      : `legacy-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    // A stable reference lets an identical browser retry find the original
    // reservation instead of reserving stock and discount usage a second time.
    const reference = `SEYPAY-${attemptId}`;
    const siteUrl = (process.env.SITE_URL || process.env.URL || '').replace(/\/$/, '');
    if (!siteUrl) throw new Error('Set SITE_URL in Netlify so Paystack can return customers to SHOP SEY.');
    const submittedCode = isWholesaleOrder ? '' : text(body.discountCode, 40).toUpperCase();
    if (isWholesaleOrder && body.discountCode) throw new Error('Discount codes are not available on wholesale orders.');
    const pendingRef = db.collection('pendingOrders').doc(reference);
    const transactionRef = db.collection('transactions').doc(reference);
    const clientIp = String(event.headers?.['x-nf-client-connection-ip'] || event.headers?.['X-Nf-Client-Connection-Ip'] || '').trim();
    const rateLimitRef = clientIp ? db.collection('paymentRateLimits').doc(createHash('sha256').update(clientIp).digest('hex')) : null;
    const requestStartedAt = Date.now();
    console.info('[PAYMENT] Initialization started', { reference, orderType:isWholesaleOrder ? 'wholesale' : 'retail' });

    const totals = await db.runTransaction(async tx => {
      const existingPendingSnap = await tx.get(pendingRef);
      const existingTransactionSnap = await tx.get(transactionRef);
      if (existingPendingSnap.exists || existingTransactionSnap.exists) {
        const existingPending = existingPendingSnap.exists ? existingPendingSnap.data() : {};
        return { existing:true, authorizationUrl:existingPending.authorizationUrl || '', reference, amountDue:Number(existingPending.amountDue || 0), deliveryFee:Number(existingPending.deliveryFee || 0), processingFee:Number(existingPending.processingFee || 0) };
      }
      let rateLimitUpdate = null;
      if (rateLimitRef) {
        const rateSnap = await tx.get(rateLimitRef);
        const recent = (rateSnap.exists ? rateSnap.data().attempts || [] : []).filter(item => Number(item?.at || 0) > Date.now() - 15 * 60 * 1000);
        if (!recent.some(item => item.id === attemptId) && recent.length >= 8) {
          throw Object.assign(new Error('Too many payment attempts from this connection. Please wait 15 minutes or contact SHOP SEY for help.'), { statusCode:429 });
        }
        if (!recent.some(item => item.id === attemptId)) {
          rateLimitUpdate = { attempts:[...recent, { id:attemptId, at:Date.now() }].slice(-8), updatedAt:FieldValue.serverTimestamp() };
        }
      }
      const productRefs = [...linesByProduct.keys()].map(id => db.collection('products').doc(id));
      const productSnaps = await Promise.all(productRefs.map(ref => tx.get(ref)));
      const productMap = new Map(productSnaps.map(snap => [snap.id, snap]));
      const discountRef = submittedCode ? db.collection('discounts').doc(submittedCode) : null;
      const discountSnap = discountRef ? await tx.get(discountRef) : null;
      // Firestore requires every transaction read to finish before its first write.
      if (rateLimitUpdate) tx.set(rateLimitRef, rateLimitUpdate, { merge:true });
      const productById = new Map();
      const inventoryUpdates = new Map();

      for (const id of linesByProduct.keys()) {
        const snap = productMap.get(id);
        if (!snap?.exists || snap.data().active === false) throw new Error('One of the items in your cart is no longer available. Refresh the shop and try again.');
        const product = snap.data();
        const wholesaleOnly = product.wholesaleOnly === true || String(product.category || '').toLowerCase().startsWith('wholesale');
        if (isWholesaleOrder) {
          if (!(product.wholesaleEnabled === true || wholesaleOnly)) throw new Error(`${product.name} is not currently available for wholesale.`);
          const minimum = Math.max(1, Math.floor(Number(product.wholesaleMOQ || 1)));
          const requestedQuantity = linesByProduct.get(id).reduce((sum, line) => sum + line.quantity, 0);
          if (requestedQuantity < minimum) throw new Error(`${product.name} has a minimum wholesale order of ${minimum} units.`);
          const price = Number(product.wholesalePrice || 0);
          if (!Number.isFinite(price) || price <= 0) throw new Error(`The wholesale price for ${product.name} is not set correctly.`);
          const available = Math.max(0, Number(product.wholesaleStock || 0) - Number(product.wholesaleReservedStock || 0));
          if (available < requestedQuantity) throw new Error(`${product.name} has only ${available} wholesale unit(s) available.`);
          inventoryUpdates.set(id, adjustWholesaleInventory(product, linesByProduct.get(id), 'reserve'));
          productById.set(id, { ...product, availability: product.availability || 'ready', price, retailPrice: Number(product.price || 0), wholesalePrice: price, wholesaleMOQ: minimum });
        } else {
          if (wholesaleOnly) throw new Error('This item is only available in the separate Wholesale Collection. Open Wholesale Collection to place a wholesale order.');
          const retailMOQ = Math.max(1, Math.floor(Number(product.retailMOQ || 1)));
          const retailQuantity = linesByProduct.get(id).reduce((sum, line) => sum + line.quantity, 0);
          if (retailQuantity < retailMOQ) throw new Error(`${product.name} has a minimum retail order of ${retailMOQ} pieces.`);
          if (product.retailSetOnly === true && retailQuantity % retailMOQ !== 0) throw new Error(`${product.name} is sold in sets of ${retailMOQ}. Please order a multiple of ${retailMOQ}.`);
          const availability = product.availability || 'ready';
          if (availability === 'ready') inventoryUpdates.set(id, adjustInventory(product, linesByProduct.get(id), 'reserve'));
          const price = Number(product.price || 0);
          if (!Number.isFinite(price) || price <= 0) throw new Error(`The price for ${product.name} is not set correctly.`);
          productById.set(id, { ...product, availability, price });
        }
      }

      const dealPricing = isWholesaleOrder
        ? { subtotal: normalized.reduce((sum, line) => sum + Number(productById.get(line.id)?.wholesalePrice || 0) * line.quantity, 0), lineTotals: normalized.map(line => Number(productById.get(line.id)?.wholesalePrice || 0) * line.quantity), deals: [] }
        : calculateDealPricing(normalized, productById);
      const items = normalized.map((line, index) => {
        const product = productById.get(line.id);
        const variant = !isWholesaleOrder ? (product.variants || []).find(row => String(row.name || '').toLowerCase() === String(line.colour || '').toLowerCase()) : null;
        const legacyMulti = variant && (variant.isColorSet || variant.colorSetId || variant.breakdown || (Array.isArray(variant.setColors) && variant.setColors.length));
        const colourLabel = isWholesaleOrder
          ? (product.wholesalePackType === 'mixed-colours' ? 'SHOP SEY selected mixed colours' : 'Single colour selected by SHOP SEY')
          : (variant?.displayName || (legacyMulti ? `Multicolour ${(product.variants || []).indexOf(variant) + 1}` : line.colour) || '');
        const lineTotal = money2(dealPricing.lineTotals[index] || product.price * line.quantity);
        return {
          id: line.id, name: product.name, category: product.category || '',
          image: imageForLine(product, line), price: money2(lineTotal / line.quantity), retailPrice: Number(product.retailPrice ?? product.price),
          lineTotal, dealId: isWholesaleOrder ? '' : (product.dealId || ''), quantity: line.quantity,
          size: line.size, colour: line.colour, colourLabel, variantBreakdown: '', availability: product.availability,
          delivery: product.delivery || '', wholesale: isWholesaleOrder,
          ...(isWholesaleOrder ? { wholesaleMOQ: product.wholesaleMOQ, wholesalePackType: product.wholesalePackType || 'single-colour', wholesalePackDescription: product.wholesalePackDescription || '' } : { retailMOQ: Math.max(1, Number(product.retailMOQ || 1)), retailSetOnly: product.retailSetOnly === true })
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
      const displayedAmount = Number(body.displayedAmount);
      if (Number.isFinite(displayedAmount) && displayedAmount > 0 && Math.abs(displayedAmount - amountDue) > 0.01) {
        throw Object.assign(new Error('The live product total has changed. Please review the updated amount before continuing.'), { statusCode:409, priceChanged:true, amount:amountDue });
      }
      const pending = {
        reference, customer, customerUid, items, abandonedCartId: /^[A-Za-z0-9_-]{16,80}$/.test(String(body.abandonedCartId || '')) ? String(body.abandonedCartId) : '', subtotal, regularSubtotal: isWholesaleOrder ? subtotal : money2(dealPricing.lineTotals.reduce((sum, value, index) => sum + Number(productById.get(normalized[index].id)?.price || 0) * normalized[index].quantity, 0)), deals: dealPricing.deals, discount, discountCode, deliveryFee, processingFee,
        orderType: isWholesaleOrder ? 'wholesale' : 'retail', wholesale: isWholesaleOrder,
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
        reference, status: 'initiated', amount: amountDue, deliveryFee, processingFee, currency: 'GHS', orderType: isWholesaleOrder ? 'wholesale' : 'retail',
        customerEmail: customer.email, customerName: `${customer.firstName} ${customer.lastName}`,
        createdAt: FieldValue.serverTimestamp()
      });
      return { amountDue, amountKobo, deliveryFee, processingFee };
    });

    console.info('[PAYMENT] Order reservation completed', { reference, elapsedMs:Date.now() - requestStartedAt, reused:Boolean(totals.existing) });
    if (totals.existing) {
      if (totals.authorizationUrl) {
        return json(200, { authorizationUrl:totals.authorizationUrl, reference, amount:totals.amountDue, deliveryFee:totals.deliveryFee, processingFee:totals.processingFee, currency:'GHS', reused:true });
      }
      return json(409, { error:'Your payment is already being prepared. Please wait a moment before trying again.', reference });
    }

    let paystackResponse;
    const paystackController = new AbortController();
    const paystackTimeout = setTimeout(() => paystackController.abort(), 12000);
    try {
      paystackResponse = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST', signal:paystackController.signal,
        headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: customer.email, amount: totals.amountKobo, currency: 'GHS', reference,
          callback_url: `${siteUrl}/confirmation.html?reference=${encodeURIComponent(reference)}`,
          metadata: { orderReference: reference, orderType: isWholesaleOrder ? 'wholesale' : 'retail', customerName: `${customer.firstName} ${customer.lastName}`, customerPhone: customer.phone, deliveryMethod: customer.deliveryMethod, deliveryFee: totals.deliveryFee, processingFee: totals.processingFee, socialPlatform: customer.socialPlatform, socialHandle: customer.socialHandle }
        })
      });
    } catch (error) {
      // A network timeout is ambiguous: Paystack may have received and created
      // the transaction even though this function did not receive its response.
      // Keep the reservation and reference intact; releasing stock here could
      // allow a second customer to buy stock that may already be in payment.
      const timedOut = error.name === 'AbortError';
      await recordPaymentStateQuickly(transactionRef.set({
        status:'initialization_unknown', gatewayResponse:timedOut ? 'Paystack did not respond before the 12-second timeout.' : 'The connection to Paystack failed before its result could be confirmed.',
        updatedAt:FieldValue.serverTimestamp()
      }, { merge:true }));
      const uncertain = new Error('We could not confirm the payment response. Please do not submit another payment yet. Contact SHOP SEY on WhatsApp so we can check the transaction safely.');
      uncertain.statusCode = 504;
      throw uncertain;
    } finally {
      clearTimeout(paystackTimeout);
    }

    console.info('[PAYMENT] Paystack responded', { reference, httpStatus:paystackResponse.status, elapsedMs:Date.now() - requestStartedAt });
    let result;
    try {
      result = await paystackResponse.json();
    } catch (error) {
      await recordPaymentStateQuickly(transactionRef.set({ status:'initialization_unknown', gatewayResponse:'Paystack returned an unreadable response.', updatedAt:FieldValue.serverTimestamp() }, { merge:true }));
      const uncertain = new Error('We could not confirm the payment response. Please do not submit another payment yet. Contact SHOP SEY on WhatsApp so we can check the transaction safely.');
      uncertain.statusCode = 504;
      throw uncertain;
    }
    if (!paystackResponse.ok || !result.status || !result.data?.authorization_url) {
      const gatewayMessage = result.message || 'Paystack could not start the payment. Please try again.';
      await releaseOrderReservations(reference, 'initialization_failed').catch(releaseError => console.error('[PAYMENT] Could not release failed reservation:', releaseError));
      await transactionRef.set({ status:'initialization_failed', gatewayResponse:gatewayMessage, updatedAt:FieldValue.serverTimestamp() }, { merge:true });
      const retryableError = new Error(gatewayMessage);
      retryableError.retryable = true;
      throw retryableError;
    }

    // Persist the URL for idempotent retries, but do not let a slow secondary
    // Firestore write keep a customer waiting after Paystack has given us a URL.
    const persistGatewayResult = Promise.all([
      pendingRef.set({ accessCode:result.data.access_code || '', authorizationUrl:result.data.authorization_url, updatedAt:FieldValue.serverTimestamp() }, { merge:true }),
      transactionRef.set({ status:'initialized', accessCode:result.data.access_code || '', authorizationUrl:result.data.authorization_url, updatedAt:FieldValue.serverTimestamp() }, { merge:true })
    ]);
    let persistenceTimer;
    await Promise.race([
      persistGatewayResult,
      new Promise((_, reject) => { persistenceTimer = setTimeout(() => reject(new Error('Gateway result persistence exceeded 2500ms')), 2500); })
    ]).catch(error => console.error('[PAYMENT] Paystack initialized; delayed result persistence:', error.message))
      .finally(() => clearTimeout(persistenceTimer));

    return json(200, { authorizationUrl: result.data.authorization_url, reference, amount: totals.amountDue, deliveryFee: totals.deliveryFee, processingFee: totals.processingFee, currency: 'GHS' });
  } catch (error) {
    return json(error.statusCode || 400, { error:error?.message || 'Something went wrong.', ...(error.retryable ? { retryable:true } : {}), ...(error.priceChanged ? { priceChanged:true, amount:Number(error.amount || 0), currency:'GHS' } : {}) });
  }
}
