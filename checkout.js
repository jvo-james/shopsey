(() => {
  const $ = id => document.getElementById(id);
  const WHOLESALE_MODE = document.body?.dataset.checkoutMode === 'wholesale';
  const CART_KEY = WHOLESALE_MODE ? 'shopsey_wholesale_cart_v1' : 'shopsey_cart_v1';
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const money = amount => `GH₵${Number(amount || 0).toLocaleString('en-GH', { minimumFractionDigits:2, maximumFractionDigits:2 })}`;
  const products = () => Array.isArray(window.SHOPSEY_PRODUCTS) ? window.SHOPSEY_PRODUCTS : [];
  const productFor = id => products().find(item => item.id === id);
  // Keep the saved cart intact until the catalogue is available. On a cold cache,
  // the module catalogue request may still be in flight when this script starts.
  let cart = read(CART_KEY, []);
  let activeDiscountCode = '';
  let discountRate = 0;
  let subtotal = 0, discount = 0, deliveryFee = 0, processingFee = 0, amountDue = 0;
  let dealPricing = { subtotal:0, regularSubtotal:0, lineTotals:[], deals:[] };
  let deliverySettings = null;
  let deliveryIsAccra = null;
  let checkoutInitialised = false;
  let checkoutInitialising = false;
  let submitInFlight = false;
  let formTouched = false;
  let savedAddressListenerAttached = false;
  const PAYMENT_ATTEMPT_KEY = 'shopsey_payment_attempt_v1';
  const GUEST_DETAILS_KEY = 'shopsey_guest_checkout_details_v1';
  const ABANDONED_CART_ID_KEY = 'shopsey_abandoned_cart_id_v1';
  const PAYMENT_CART_SNAPSHOT_KEY = 'shopsey_payment_cart_snapshot_v1';
  function ensureAbandonedCartId() { let id = read(ABANDONED_CART_ID_KEY, ''); if (!/^[A-Za-z0-9_-]{16,80}$/.test(id)) { id = (crypto.randomUUID ? crypto.randomUUID() : `cart-${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/-/g,''); try { localStorage.setItem(ABANDONED_CART_ID_KEY, JSON.stringify(id)); } catch {} } return id; }
  function snapshotCart() { try { localStorage.setItem(PAYMENT_CART_SNAPSHOT_KEY, JSON.stringify({ items:cart, wholesale:WHOLESALE_MODE, savedAt:Date.now() })); } catch {} }
  let abandonedCartSaveTimer = null;
  let lastAbandonedCartPayload = '';
  let lastAbandonedCartSavedAt = 0;
  let abandonedCartSaveInFlight = null;
  const ABANDONED_CART_MIN_SAVE_INTERVAL = 30000;
  function buildAbandonedCartPayload() {
    const form = $('checkout-form'); const value = id => form?.elements?.namedItem(id)?.value || '';
    const items = cart.slice(0,30).map(line => { const product = productFor(line.id); return { id:line.id, size:line.size || 'One size', colour:line.colour || '', quantity:Number(line.quantity || 1), name:product?.name || '', image:product?.image || product?.images?.[0] || '', price:Number(product?.price || 0) }; });
    const customer = { email:value('email').trim().toLowerCase(), firstName:value('firstName').trim(), lastName:value('lastName').trim(), phone:value('phone').trim() };
    return { id:ensureAbandonedCartId(), items, customer, source:'checkout' };
  }
  async function persistCheckoutAbandonedCart({ force = false } = {}) {
    if (WHOLESALE_MODE || !cart.length) return;
    const payload = buildAbandonedCartPayload();
    const fingerprint = JSON.stringify({ items:payload.items, customer:payload.customer });
    if (fingerprint === lastAbandonedCartPayload) return;
    if (abandonedCartSaveInFlight) return abandonedCartSaveInFlight;
    const wait = ABANDONED_CART_MIN_SAVE_INTERVAL - (Date.now() - lastAbandonedCartSavedAt);
    if (!force && lastAbandonedCartSavedAt && wait > 0) {
      clearTimeout(abandonedCartSaveTimer);
      abandonedCartSaveTimer = setTimeout(() => persistCheckoutAbandonedCart({ force:true }).catch(() => {}), wait);
      return;
    }
    abandonedCartSaveInFlight = (async () => {
      try {
        const response = await fetch('/.netlify/functions/save-abandoned-cart', { method:'POST', headers:{'Content-Type':'application/json'}, keepalive:true, body:JSON.stringify(payload) });
        if (response.ok) { lastAbandonedCartPayload = fingerprint; lastAbandonedCartSavedAt = Date.now(); }
      } catch {}
      finally {
        abandonedCartSaveInFlight = null;
        // If fields changed while the request was in flight, queue one trailing
        // save rather than dropping the latest customer details.
        try {
          const latest = buildAbandonedCartPayload();
          const latestFingerprint = JSON.stringify({ items:latest.items, customer:latest.customer });
          if (latestFingerprint !== lastAbandonedCartPayload) scheduleAbandonedCartSave();
        } catch {}
      }
    })();
    return abandonedCartSaveInFlight;
  }
  function scheduleAbandonedCartSave() {
    clearTimeout(abandonedCartSaveTimer);
    abandonedCartSaveTimer = setTimeout(() => persistCheckoutAbandonedCart().catch(() => {}), 1200);
  }
  async function restoreAbandonedCartFromLink() {
    const restoreId = new URLSearchParams(location.search).get('restoreCart');
    if (!restoreId || !/^[A-Za-z0-9_-]{16,80}$/.test(restoreId)) return false;
    try { const response = await fetch(`/.netlify/functions/restore-abandoned-cart?id=${encodeURIComponent(restoreId)}`, { headers:{Accept:'application/json'} }); const result = await response.json(); if (!response.ok || !Array.isArray(result.items) || !result.items.length) return false;
      cart = result.items.map(item => ({ id:item.id, size:item.size || 'One size', colour:item.colour || '', quantity:Number(item.quantity || 1) }));
      localStorage.setItem(CART_KEY, JSON.stringify(cart)); localStorage.setItem(ABANDONED_CART_ID_KEY, JSON.stringify(restoreId));
      if (result.customer) { localStorage.setItem(GUEST_DETAILS_KEY, JSON.stringify({ savedAt:Date.now(), fields:{ 'customer-email':result.customer.email || '', 'first-name':result.customer.firstName || '', 'last-name':result.customer.lastName || '', phone:result.customer.phone || '' } })); restoreGuestCheckoutDetails(); }
      history.replaceState(null,'',location.pathname + location.hash); return true;
    } catch { return false; }
  }

  let guestDetailsRestored = false;
  let guestDetailsSaveTimer = null;
  let memoryPaymentAttempt = null;
  function checkoutFingerprint(customer, items) { return JSON.stringify({ customer, items, wholesale:WHOLESALE_MODE, discountCode:WHOLESALE_MODE ? '' : activeDiscountCode }); }
  function paymentAttemptId(fingerprint) {
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(PAYMENT_ATTEMPT_KEY) || 'null'); } catch {}
    if (!saved) { try { saved = JSON.parse(localStorage.getItem(PAYMENT_ATTEMPT_KEY) || 'null'); } catch {} }
    saved = saved || memoryPaymentAttempt;
    if (saved?.id && /^[A-Za-z0-9_-]{16,80}$/.test(saved.id)) {
      if (saved.fingerprint === fingerprint) return saved.id;
      if (['initialized','uncertain'].includes(saved.status)) {
        const blocked = new Error('A previous payment attempt may still be active. To prevent a duplicate charge, please return to the same checkout details and continue that attempt, or contact SHOP SEY to check it before changing your details.');
        blocked.paymentAttemptLocked = true;
        throw blocked;
      }
    }
    const id = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/-/g, '');
    memoryPaymentAttempt = { id, fingerprint, status:'created' };
    try { sessionStorage.setItem(PAYMENT_ATTEMPT_KEY, JSON.stringify(memoryPaymentAttempt)); } catch {}
    try { localStorage.setItem(PAYMENT_ATTEMPT_KEY, JSON.stringify(memoryPaymentAttempt)); } catch {}
    return id;
  }
  function updatePaymentAttemptStatus(status, reference = '') {
    try {
      const saved = JSON.parse(sessionStorage.getItem(PAYMENT_ATTEMPT_KEY) || 'null') || JSON.parse(localStorage.getItem(PAYMENT_ATTEMPT_KEY) || 'null') || memoryPaymentAttempt || {};
      if (saved.id) {
        memoryPaymentAttempt = { ...saved, status, ...(reference ? { reference } : {}) };
        try { sessionStorage.setItem(PAYMENT_ATTEMPT_KEY, JSON.stringify(memoryPaymentAttempt)); } catch {}
        try { localStorage.setItem(PAYMENT_ATTEMPT_KEY, JSON.stringify(memoryPaymentAttempt)); } catch {}
      }
    } catch { if (memoryPaymentAttempt) memoryPaymentAttempt = { ...memoryPaymentAttempt, status, ...(reference ? { reference } : {}) }; }
  }
  function clearPaymentAttempt() { memoryPaymentAttempt = null; try { sessionStorage.removeItem(PAYMENT_ATTEMPT_KEY); } catch {} try { localStorage.removeItem(PAYMENT_ATTEMPT_KEY); } catch {} }

  function accraDate() {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone:'Africa/Accra', year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(new Date());
    const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
    return new Date(Date.UTC(Number(p.year), Number(p.month)-1, Number(p.day), 12));
  }
  function addWorkingDays(date, count) {
    const d = new Date(date);
    let n = 0;
    while (n < count) { d.setUTCDate(d.getUTCDate()+1); const day = d.getUTCDay(); const christmas = d.getUTCMonth() === 11 && d.getUTCDate() === 25; if (day !== 0 && day !== 6 && !christmas) n++; }
    return d;
  }
  const dateLabel = date => new Intl.DateTimeFormat('en-GH', { timeZone:'UTC', weekday:'long', day:'numeric', month:'long' }).format(date);
  function customDates() { const today = accraDate(); return `${dateLabel(addWorkingDays(today,5))} to ${dateLabel(addWorkingDays(today,7))}`; }
  function selectedDeliveryMethod() {
    return document.querySelector('input[name="deliveryMethod"]:checked')?.value || '';
  }
  function retailCartIssues() {
    if (WHOLESALE_MODE) return [];
    return cart.flatMap(line => {
      const product = productFor(line.id);
      if (!product) return [];
      const minimum = Math.max(1, Number(product.retailMOQ || 1));
      const quantity = Number(line.quantity || 0);
      if (quantity < minimum) return [`${product.name} has a minimum retail order of ${minimum} pieces.`];
      if (product.retailSetOnly && quantity % minimum !== 0) return [`${product.name} is sold in sets of ${minimum}. Please order a multiple of ${minimum}.`];
      return [];
    });
  }
  function wholesaleCartIssues() {
    if (!WHOLESALE_MODE) return [];
    return cart.flatMap(line => {
      const product = productFor(line.id);
      if (!product) return [`An item in your wholesale bag is no longer available.`];
      const minimum = Math.max(1, Number(product.wholesaleMOQ || 1));
      const available = Math.max(0, Number(product.wholesaleStock || 0) - Number(product.wholesaleReservedStock || 0));
      const quantity = Number(line.quantity || 0);
      if (quantity < minimum) return [`${product.name} has a minimum order of ${minimum} units.`];
      if (quantity > available) return [`${product.name} has only ${available} wholesale units available.`];
      return [];
    });
  }

  function calculate() {
    const dealCalculator = window.SHOPSEY_CALCULATE_DEALS;
    if (WHOLESALE_MODE) {
      const lineTotals = cart.map(line => Number(productFor(line.id)?.wholesalePrice || 0) * Number(line.quantity || 0));
      dealPricing = { subtotal: lineTotals.reduce((sum, value) => sum + value, 0), regularSubtotal: 0, lineTotals, deals: [] };
      discountRate = 0;
    } else {
      dealPricing = typeof dealCalculator === 'function'
        ? dealCalculator(cart, productFor)
        : { subtotal:cart.reduce((sum,line) => sum + Number(productFor(line.id)?.price || 0) * Number(line.quantity || 1), 0), regularSubtotal:0, lineTotals:[], deals:[] };
    }
    subtotal = Number(dealPricing.subtotal || 0);
    discount = Math.round(Math.min(subtotal, subtotal * discountRate) * 100) / 100;
    deliveryFee = selectedDeliveryMethod() === 'Bus delivery' ? 25 : 0;
    const paymentBase = Math.round(Math.max(0, subtotal - discount + deliveryFee) * 100) / 100;
    processingFee = Math.round(paymentBase * 0.0195 * 100) / 100;
    amountDue = Math.round((paymentBase + processingFee) * 100) / 100;
  }
  function deliveryChoice(value, icon, title, description, price, detail = '') {
    return `<label class="delivery-choice"><input type="radio" name="deliveryMethod" value="${value}" required><span class="delivery-choice-card"><span class="delivery-choice-icon"><i class="fa-solid ${icon}" aria-hidden="true"></i></span><span class="delivery-choice-copy"><strong>${title}</strong><small>${description}</small></span><span class="delivery-choice-price"><strong>${price}</strong>${detail ? `<small>${detail}</small>` : ''}</span><span class="delivery-choice-indicator" aria-hidden="true"></span></span></label>`;
  }
  function updateDeliveryOptions() {
    const region = $('region')?.value || '';
    const options = $('delivery-method-options');
    const note = $('delivery-method-note');
    if (!options) return;
    const previous = selectedDeliveryMethod();
    let savedMethod = '';
    if (!previous && !window.SHOPSEY_FIREBASE?.customerAuth?.currentUser) { try { savedMethod = JSON.parse(localStorage.getItem(GUEST_DETAILS_KEY) || 'null')?.fields?.deliveryMethod || ''; } catch {} }
    deliveryIsAccra = region ? region.toLowerCase() === 'greater accra' : null;

    if (!region) {
      options.innerHTML = '<p class="delivery-placeholder">Choose your region to see available delivery methods.</p>';
      if (note) note.innerHTML = 'Your delivery choices will appear here once you select your region.';
    } else if (deliveryIsAccra) {
      options.innerHTML = deliveryChoice('Dispatch', 'fa-motorcycle', 'Accra dispatch', 'Standard dispatch to your address.', 'Pay on arrival', 'Rider fee depends on your location') + deliveryChoice('Yango delivery', 'fa-car', 'Yango delivery', 'For Greater Accra only. SHOP SEY packs your order first; request your ride after 24 hours.', 'Pay in Yango', 'Ride requests: 12pm–6pm');
      if (note) note.innerHTML = '<strong>Greater Accra delivery:</strong> Choose standard dispatch, or Yango. For Yango, SHOP SEY will prepare and pack your order. You can request your ride after 24 hours, between 12pm and 6pm only. SHOP SEY will email you when your order is ready. The Yango fare is paid directly in the Yango app.';
    } else {
      options.innerHTML = deliveryChoice('Delivery company', 'fa-truck-fast', 'Delivery company', 'Delivered by a courier to your doorstep.', 'No fee today', 'No charge at checkout') + deliveryChoice('Bus delivery', 'fa-bus', 'Bus delivery', 'Your parcel is sent through a bus service.', 'GH₵25 today', 'Added to your checkout total');
      if (note) note.innerHTML = '<strong>Outside Accra:</strong> Choose a delivery company for doorstep delivery, or choose bus delivery. The GH₵25 bus delivery fee is added to your checkout total and paid with your order. The delivery company brings the parcel to your doorstep. No delivery charge is added to this checkout.';
    }
    const matching = [...options.querySelectorAll('input[name="deliveryMethod"]')].find(input => input.value === (previous || savedMethod));
    if (matching) matching.checked = true;
    if (checkoutInitialised) render();
  }

  function render() {
    const list = $('checkout-items');
    if (!cart.length) {
      list.innerHTML = `<div class="checkout-empty"><p>Your ${WHOLESALE_MODE ? 'wholesale bag' : 'cart'} is empty.</p><a href="${WHOLESALE_MODE ? 'wholesale.html' : 'shop.html'}">Return to the ${WHOLESALE_MODE ? 'wholesale collection' : 'shop'}</a></div>`;
      $('pay-button').disabled = true;
      $('checkout-error').textContent = 'Add a piece to your cart before continuing.';
      return;
    }
    calculate();
    list.innerHTML = cart.map((line, index) => {
      const product = productFor(line.id); if (!product) return '';
      const quantity = Number(line.quantity || 1);
      const original = Number((WHOLESALE_MODE ? product.wholesalePrice : product.price) || 0) * quantity;
      const activePrice = WHOLESALE_MODE ? original : Number(dealPricing.lineTotals[index] ?? original);
      const status = WHOLESALE_MODE ? `Wholesale order · minimum ${Number(product.wholesaleMOQ || 1)} units` : product.availability === 'china' ? 'China order · full payment' : product.availability === 'handmade' ? 'Custom made · full payment' : 'Readily available';
      const selectedVariant = !WHOLESALE_MODE ? (product.variants || []).find(variant => String(variant.name || '').toLowerCase() === String(line.colour || '').toLowerCase()) : null;
      const legacyMulti = selectedVariant && (selectedVariant.isColorSet || selectedVariant.colorSetId || selectedVariant.breakdown || (Array.isArray(selectedVariant.setColors) && selectedVariant.setColors.length));
      const optionLabel = selectedVariant?.displayName || (legacyMulti ? `Multicolour ${(product.variants || []).indexOf(selectedVariant) + 1}` : line.colour) || '';
      const variantText = WHOLESALE_MODE
        ? `${quantity} units · ${product.wholesalePackType === 'mixed-colours' ? 'Mixed-colour assortment selected by SHOP SEY' : 'Single colour selected by SHOP SEY'}`
        : [line.size || 'One size', optionLabel ? `Colour: ${optionLabel}` : '', `Qty ${quantity}`].filter(Boolean).join(' · ');
      const optionImage = selectedVariant?.images?.[0]?.url || selectedVariant?.images?.[0] || product.images?.[0] || '';
      const packNote = WHOLESALE_MODE && product.wholesalePackDescription ? `<p>${product.wholesalePackDescription}</p>` : '';
      const priceMarkup = activePrice < original - .005 ? `<s>${money(original)}</s><strong>${money(activePrice)}</strong>` : `<strong>${money(activePrice)}</strong>`;
      return `<div class="checkout-item"><img src="${optionImage}" alt="${product.name}"><div class="checkout-item-info"><h3>${product.name}</h3><p>${variantText}</p>${packNote}<p>${status}</p></div><div class="checkout-item-price">${priceMarkup}</div></div>`;
    }).join('');
    const dealNotice = $('checkout-deal-progress');
    if (WHOLESALE_MODE && dealNotice) dealNotice.hidden = true;
    if (dealNotice && !WHOLESALE_MODE) {
      dealNotice.innerHTML = (dealPricing.deals || []).map(deal => {
        const title = deal.label || `${deal.required} item bundle`;
        if (deal.applied) return `<div class="checkout-deal-status is-applied"><i class="fa-solid fa-check"></i><div><strong>${title} deal applied</strong><small>You saved ${money(deal.savings)} on this bundle.</small></div><span class="checkout-deal-price-compare"><s>${money(deal.retailBundleTotal)}</s><strong>${money(deal.dealTotal)}</strong></span></div>`;
        return `<div class="checkout-deal-status"><i class="fa-solid fa-bag-shopping"></i><div><strong>Add ${deal.remaining} more for ${deal.label}</strong><small>${deal.quantity} items unlock this bundle price.</small></div><a href="shop.html?deal=${encodeURIComponent(deal.id)}">Shop deal</a></div>`;
      }).join('');
      dealNotice.hidden = !dealPricing.deals?.length;
    }
    $('checkout-subtotal').textContent = money(subtotal);
    $('checkout-discount').textContent = `−${money(discount)}`;
    $('discount-row').hidden = WHOLESALE_MODE || discount <= 0;
    $('checkout-total').textContent = money(amountDue);
    $('delivery-fee-row').hidden = deliveryFee <= 0;
    $('checkout-delivery-fee').textContent = money(deliveryFee);
    $('processing-fee-row').hidden = processingFee <= 0;
    $('checkout-processing-fee').textContent = money(processingFee);
    const method = selectedDeliveryMethod();
    $('summary-shipping-note').textContent = method === 'Bus delivery' ? 'The GH₵25 bus delivery fee is included in today’s payment.' : method === 'Dispatch' ? 'Your dispatch rider’s fee is paid directly to the rider on arrival.' : method === 'Yango delivery' ? 'No Yango fare is collected by SHOP SEY. Request your ride after 24 hours, between 12pm and 6pm, once your order is packed.' : method === 'Delivery company' ? 'Your delivery company will bring the order to your doorstep. No delivery fee is collected by SHOP SEY at checkout.' : 'Choose your delivery method to see whether a delivery charge is due at checkout.';
    $('payment-explainer').textContent = WHOLESALE_MODE ? 'Wholesale colour assortments are prepared by SHOP SEY. The minimum order quantity has been checked for each product.' : 'Full payment is required for readily available items, custom-made items and China orders.';
    const groups = { ready:[], handmade:[], china:[] };
    cart.forEach(line => { const p = productFor(line.id); if (p && groups[p.availability]) groups[p.availability].push(p); });
    const notes = [];
    if (groups.ready.length) {
      const days = deliverySettings?.dispatchDays ? ` Our dispatch days are ${deliverySettings.dispatchDays}.` : '';
      const customInfo = deliverySettings?.deliveryInfo ? `<p>${String(deliverySettings.deliveryInfo).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</p>` : '';
      notes.push(`<div class="delivery-note"><i class="fa-solid fa-box-open"></i><div><strong>Readily available</strong><p>Dispatched on SHOP SEY delivery days.${days} The dispatch or delivery option you selected above determines how your parcel will reach you.</p>${customInfo}</div></div>`);
    }
    if (groups.handmade.length) notes.push(`<div class="delivery-note delivery-note-dated"><i class="fa-solid fa-scissors"></i><div><strong>Custom made</strong><p class="delivery-date-label">Estimated delivery window</p><strong class="delivery-date-range">${customDates()}</strong><p>Based on 5–7 working days from today. Public holidays and larger quantities may affect the final date.</p></div></div>`);
    if (groups.china.length) notes.push(`<div class="delivery-note"><i class="fa-solid fa-earth-africa"></i><div><strong>China orders</strong><p class="delivery-date-label">Estimated delivery window</p><strong class="delivery-date-range">4–6 weeks after shipment</strong><p>The calendar dates can only be confirmed once the items have shipped from China. SHOP SEY will share the updated window then.</p></div></div>`);
    $('delivery-summary').innerHTML = notes.join('');
    const cartIssues = WHOLESALE_MODE ? wholesaleCartIssues() : retailCartIssues();
    $('pay-button').disabled = cartIssues.length > 0;
    if (cartIssues.length) setError(cartIssues[0]);
    else setError('');
  }
  function setError(message) { $('checkout-error').textContent = message || ''; }
  function checkoutCustomerFields() {
    const ids = ['customer-email','first-name','last-name','phone','address','city','region','delivery-notes','social-platform','social-handle'];
    return { ...Object.fromEntries(ids.map(id => [id, $(id)?.value || ''])), deliveryMethod:selectedDeliveryMethod() };
  }
  function saveGuestCheckoutDetails() {
    if (window.SHOPSEY_FIREBASE?.customerAuth?.currentUser) return;
    try { localStorage.setItem(GUEST_DETAILS_KEY, JSON.stringify({ savedAt:Date.now(), fields:checkoutCustomerFields() })); } catch {}
  }
  function restoreGuestCheckoutDetails() {
    if (window.SHOPSEY_FIREBASE?.customerAuth?.currentUser) return;
    try {
      const saved = JSON.parse(localStorage.getItem(GUEST_DETAILS_KEY) || 'null');
      if (!saved?.fields || Date.now() - Number(saved.savedAt || 0) > 180 * 24 * 60 * 60 * 1000) return;
      Object.entries(saved.fields).forEach(([id,value]) => { const field=$(id); if (field && !field.value && typeof value === 'string') field.value=value; });
      guestDetailsRestored = true;
      if ($('region')?.value) updateDeliveryOptions();
    } catch {}
  }
  function validateCitySpecificity() {
    const city = $('city');
    if (!city) return;
    const value = city.value.trim().toLowerCase().replace(/\\s+/g, ' ');
    const broadAreas = new Set(['accra', 'greater accra', 'kumasi', 'greater kumasi', 'tamale', 'takoradi', 'sekondi-takoradi', 'cape coast']);
    city.setCustomValidity(broadAreas.has(value)
      ? 'Please enter a specific suburb, neighbourhood or town (for example, East Legon, Madina or Osu), not just a broad city name.'
      : '');
  }

  function validateAndFocusFirstInvalid() {
    const form = $('checkout-form');
    validateCitySpecificity();
    if (form.checkValidity()) return true;
    const invalid = form.querySelector(':invalid');
    if (invalid) {
      const target = invalid.closest('.field, .terms-check, .delivery-method-field') || invalid;
      target.scrollIntoView({ behavior:'smooth', block:'center' });
      window.setTimeout(() => {
        try { invalid.focus({ preventScroll:true }); } catch { invalid.focus(); }
        invalid.reportValidity?.();
      }, 220);
    }
    return false;
  }
  async function applyDiscount() {
    const code = $('discount-code').value.trim().toUpperCase();
    const feedback = $('discount-feedback');
    if (WHOLESALE_MODE) { feedback.textContent = 'Discount codes are not available on wholesale orders.'; return; }
    if (!code) { activeDiscountCode = ''; discountRate = 0; feedback.textContent = 'Enter a code first.'; render(); return; }
    try {
      const firebase = window.SHOPSEY_FIREBASE;
      if (!firebase?.db) {
        activeDiscountCode = code; discountRate = 0;
        feedback.textContent = `${code} will be checked securely when payment starts.`;
        feedback.classList.add('success'); render(); return;
      }
      const snap = await firebase.firestore.getDoc(firebase.firestore.doc(firebase.db, 'discounts', code));
      if (!snap.exists() || snap.data().active === false) throw new Error('That code is not available.');
      const offer = snap.data();
      if (offer.expiresAt && new Date(offer.expiresAt).getTime() < Date.now()) throw new Error('That code has expired.');
      if (Number(offer.minSpend || 0) > subtotal) throw new Error(`Minimum spend is ${money(offer.minSpend)}.`);
      activeDiscountCode = code;
      discountRate = offer.type === 'fixed' ? Number(offer.value || 0) / Math.max(subtotal, 1) : Number(offer.value || 0) / 100;
      discountRate = Math.min(1, Math.max(0, discountRate));
      feedback.textContent = `${code} has been applied.`;
      feedback.classList.add('success');
      render();
    } catch (error) {
      activeDiscountCode = ''; discountRate = 0; feedback.textContent = error.message; feedback.classList.remove('success'); render();
    }
  }

  function fillCheckoutFromAccount({ applyDefaultAddress = !formTouched } = {}) {
    const user = window.SHOPSEY_FIREBASE?.customerAuth?.currentUser;
    const data = window.SHOPSEY_CUSTOMER_DATA;
    const saveWrap = $('save-account-details-wrap');
    if (saveWrap) saveWrap.hidden = !user;
    if (!user || !data) return;
    const profile = data.profile || {};
    const fillIfEmpty = (id, value) => { const field = $(id); if (field && !field.value && value) field.value = value; };
    fillIfEmpty('customer-email', user.email || data.email);
    fillIfEmpty('first-name', profile.firstName);
    fillIfEmpty('last-name', profile.lastName);
    fillIfEmpty('phone', profile.phone);
    const addresses = Array.isArray(data.addresses) ? data.addresses : [];
    if (!addresses.length) return;
    const wrap = $('saved-address-select-wrap');
    const select = $('saved-address-select');
    if (wrap && select) {
      const previousValue = select.value;
      wrap.hidden = false;
      select.innerHTML = `<option value="">Enter a new address</option>${addresses.map(address => `<option value="${String(address.id).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}">${String(address.label || 'Saved address')} · ${String(address.city || '')}</option>`).join('')}`;
      const preferred = addresses.find(address => address.isDefault) || addresses[0];
      const selected = addresses.find(address => address.id === previousValue) || preferred;
      if (selected) {
        select.value = selected.id;
        if (applyDefaultAddress && !formTouched) applySavedAddress(selected);
      }
      if (!savedAddressListenerAttached) {
        select.addEventListener('change', () => {
          const latestAddresses = Array.isArray(window.SHOPSEY_CUSTOMER_DATA?.addresses) ? window.SHOPSEY_CUSTOMER_DATA.addresses : addresses;
          const selectedAddress = latestAddresses.find(address => address.id === select.value);
          if (selectedAddress) applySavedAddress(selectedAddress);
        });
        savedAddressListenerAttached = true;
      }
    }
    if (saveWrap) saveWrap.hidden = false;
  }
  function applySavedAddress(address) {
    if (!address) return;
    const fields = { 'first-name':address.firstName, 'last-name':address.lastName, 'phone':address.phone, 'address':address.address, 'city':address.city, 'region':address.region };
    Object.entries(fields).forEach(([id,value]) => { if ($(id)) $(id).value = value || ''; });
    updateDeliveryOptions();
  }
  async function saveCustomerDetailsBeforePayment(customer) {
    const user = window.SHOPSEY_FIREBASE?.customerAuth?.currentUser;
    const checked = $('save-account-details')?.checked;
    if (!user || !checked || String(user.email || '').trim().toLowerCase() !== String(customer.email || '').trim().toLowerCase()) return;
    const api = window.SHOPSEY_CUSTOMER_ACCOUNT;
    if (!api) return;
    const existing = window.SHOPSEY_CUSTOMER_DATA || { addresses:[] };
    const addresses = [...(existing.addresses || [])];
    const addressMatch = addresses.find(address => String(address.address || '').toLowerCase() === customer.address.toLowerCase() && String(address.city || '').toLowerCase() === customer.city.toLowerCase() && String(address.region || '').toLowerCase() === customer.region.toLowerCase());
    const saved = {
      id: addressMatch?.id || (crypto.randomUUID ? crypto.randomUUID() : `address-${Date.now()}`),
      label: addressMatch?.label || 'Recent delivery', firstName:customer.firstName, lastName:customer.lastName,
      phone:customer.phone, address:customer.address, city:customer.city, region:customer.region, country:'Ghana',
      isDefault: Boolean(addressMatch?.isDefault) || addresses.length === 0
    };
    if (addressMatch) addresses[addresses.indexOf(addressMatch)] = saved;
    else addresses.push(saved);
    addresses.forEach(item => item.isDefault = item.id === saved.id ? true : Boolean(item.isDefault && !saved.isDefault));
    await api.save({ profile:{ firstName:customer.firstName, lastName:customer.lastName, phone:customer.phone }, addresses:addresses.slice(0,20) });
  }

  function withTimeout(promise, milliseconds, message) {
    let timeoutId;
    return Promise.race([
      Promise.resolve(promise),
      new Promise((_, reject) => { timeoutId = setTimeout(() => reject(new Error(message)), milliseconds); })
    ]).finally(() => clearTimeout(timeoutId));
  }

  async function submitOrder(event) {
    event.preventDefault();
    if (submitInFlight) return;
    setError('');
    if (!cart.length) return setError('Your cart is empty.');
    const cartIssues = WHOLESALE_MODE ? wholesaleCartIssues() : retailCartIssues();
    if (cartIssues.length) return setError(cartIssues[0]);
    if (!validateAndFocusFirstInvalid()) return;
    const form = new FormData($('checkout-form'));
    const customer = {
      firstName: form.get('firstName'), lastName: form.get('lastName'), email: form.get('email'), phone: form.get('phone'),
      address: form.get('address'), city: form.get('city'), region: form.get('region'), country: 'Ghana',
      deliveryMethod: form.get('deliveryMethod'), deliveryDestination: '', notes: form.get('notes'),
      socialPlatform: form.get('socialPlatform'), socialHandle: form.get('socialHandle')
    };
    saveGuestCheckoutDetails();
    const items = cart.map(line => ({ id:line.id, quantity:line.quantity, size:WHOLESALE_MODE ? 'Wholesale pack' : (line.size || 'One size'), colour:WHOLESALE_MODE ? '' : (line.colour || '') }));
    const button = $('pay-button');
    const buttonLabel = button.querySelector('span');
    submitInFlight = true;
    button.disabled = true;
    buttonLabel.textContent = 'Preparing secure payment…';

    try {
      const fingerprint = checkoutFingerprint(customer, items);
      const attemptId = paymentAttemptId(fingerprint);
      snapshotCart();
      persistCheckoutAbandonedCart({ force:true }).catch(() => {});
      // Saving details is optional and only applies to signed-in customers. It
      // must never delay the payment redirect. The account sync can complete later.
      saveCustomerDetailsBeforePayment(customer).catch(error => {
        console.warn('[SHOP SEY] Could not save account details during checkout:', error.message);
      });
      let approvedAmount = null;
      try { const savedAmount = JSON.parse(sessionStorage.getItem('shopsey_payment_server_amount') || 'null'); if (savedAmount?.attemptId === attemptId && Number.isFinite(Number(savedAmount.amount))) approvedAmount = Number(savedAmount.amount); } catch {}
      if (approvedAmount !== null) amountDue = approvedAmount;
      const headers = {'Content-Type':'application/json', Accept:'application/json', 'Idempotency-Key':attemptId};
      const user = window.SHOPSEY_FIREBASE?.customerAuth?.currentUser;
      if (user) {
        try {
          const token = await withTimeout(user.getIdToken(), 1500, 'Authentication is taking too long.');
          if (token) headers.Authorization = `Bearer ${token}`;
        } catch (error) {
          // Authentication is optional for payment. Continue using the same safe
          // guest-payment path if the customer's token service is temporarily slow.
          console.warn('[SHOP SEY] Continuing checkout without account linking:', error.message);
        }
      }

      const controller = new AbortController();
      const requestTimeout = setTimeout(() => controller.abort(), 30000);
      let response;
      try {
        response = await fetch('/.netlify/functions/create-payment', {
          method:'POST', headers, signal:controller.signal,
          body:JSON.stringify({ customer, items, wholesale:WHOLESALE_MODE, abandonedCartId:WHOLESALE_MODE ? '' : ensureAbandonedCartId(), discountCode:WHOLESALE_MODE ? '' : activeDiscountCode, displayedAmount:approvedAmount ?? amountDue })
        });
      } catch (error) {
        const uncertain = new Error(error.name === 'AbortError' ? 'Payment is taking longer than expected. Your payment attempt is being checked. Please do not submit another payment. Refresh this page in a moment or contact SHOP SEY with your checkout details.' : 'We lost the connection while preparing payment. Your attempt may still be processing. Please do not pay again; refresh this page shortly or contact SHOP SEY.');
        uncertain.paymentUncertain = true;
        throw uncertain;
      } finally { clearTimeout(requestTimeout); }

      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.authorizationUrl) {
        if (result.priceChanged === true && Number.isFinite(Number(result.amount)) && Number(result.amount) > 0) {
          const updatedAmount = Number(result.amount);
          try { sessionStorage.setItem('shopsey_payment_server_amount', JSON.stringify({ attemptId, amount:updatedAmount })); } catch {}
          amountDue = updatedAmount;
          $('checkout-total').textContent = money(updatedAmount);
          setError(`The live product total has changed. Please review the updated total of ${money(updatedAmount)} and click below once more to continue securely.`);
          button.disabled = false;
          buttonLabel.textContent = 'Confirm updated total & continue';
          submitInFlight = false;
          return;
        }
        const error = new Error(result.error || 'We could not start the payment. Please try again.');
        error.paymentUncertain = response.ok || response.status === 409 || response.status >= 500 || result.uncertain === true;
        error.retryable = result.retryable === true;
        throw error;
      }
      updatePaymentAttemptStatus('initialized', result.reference);
      try { sessionStorage.setItem('shopsey_payment_reference', result.reference); sessionStorage.setItem('shopsey_payment_attempt_reference', result.reference); } catch {}
      try { sessionStorage.removeItem('shopsey_payment_server_amount'); } catch {}
      window.location.href = result.authorizationUrl;
    } catch (error) {
      setError(error.message || 'Please try again or contact SHOP SEY on WhatsApp.');
      if (error.paymentUncertain) {
        updatePaymentAttemptStatus('uncertain');
        button.disabled = true;
        buttonLabel.textContent = 'Checking payment status…';
        // Keep the same idempotency key so a page reload cannot reserve stock twice.
      } else {
        if (!error.paymentAttemptLocked && (error.retryable || !error.status)) { clearPaymentAttempt(); try { sessionStorage.removeItem('shopsey_payment_server_amount'); } catch {} }
        button.disabled = false;
        buttonLabel.textContent = 'Continue to secure payment';
        submitInFlight = false;
      }
    }
  }
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('#year').forEach(node => node.textContent = new Date().getFullYear());
    const form = $('checkout-form');
    const button = $('pay-button');
    try { const savedAttempt = read(PAYMENT_ATTEMPT_KEY, null); const snapshot = read(PAYMENT_CART_SNAPSHOT_KEY, null); if (!cart.length && savedAttempt && ['initialized','uncertain'].includes(savedAttempt.status) && snapshot?.wholesale === WHOLESALE_MODE && Array.isArray(snapshot?.items) && snapshot.items.length) { cart = snapshot.items; localStorage.setItem(CART_KEY, JSON.stringify(cart)); } } catch {}
    const restorePromise = restoreAbandonedCartFromLink();
    if (button) button.disabled = true;

    // Attach checkout controls immediately. Account restoration must never delay
    // delivery-region changes or the payment form's submit handler.
    $('region')?.addEventListener('change', updateDeliveryOptions);
    $('delivery-method-options')?.addEventListener('change', event => {
      if (event.target.matches('input[name="deliveryMethod"]')) render();
    });
    form?.addEventListener('input', event => {
      if (event.target.id !== 'saved-address-select') formTouched = true;
      clearTimeout(guestDetailsSaveTimer);
      guestDetailsSaveTimer = setTimeout(saveGuestCheckoutDetails, 180);
      scheduleAbandonedCartSave();
    });
    form?.addEventListener('change', event => {
      if (event.target.id !== 'saved-address-select') formTouched = true;
      clearTimeout(guestDetailsSaveTimer);
      guestDetailsSaveTimer = setTimeout(saveGuestCheckoutDetails, 180);
      scheduleAbandonedCartSave();
    });
    form?.addEventListener('submit', submitOrder);
    if (WHOLESALE_MODE) { document.querySelector('.discount-entry')?.setAttribute('hidden', ''); $('checkout-deal-progress')?.setAttribute('hidden', ''); }
    $('apply-discount')?.addEventListener('click', applyDiscount);

    // Account hydration is opportunistic. Cached or restored customer details
    // can prefill the form when available, but are never a checkout prerequisite.
    restoreGuestCheckoutDetails();
    if (!window.SHOPSEY_FIREBASE?.customerAuth?.currentUser && $('save-account-details-wrap')) $('save-account-details-wrap').hidden = true;
    fillCheckoutFromAccount();
    window.addEventListener('shopsey-customer-data', event => {
      const signedIn = Boolean(window.SHOPSEY_FIREBASE?.customerAuth?.currentUser && event.detail);
      if (signedIn && guestDetailsRestored && !formTouched) {
        ['customer-email','first-name','last-name','phone','address','city','region','delivery-notes','social-platform','social-handle'].forEach(id => { if ($(id)) $(id).value=''; });
        guestDetailsRestored = false;
      }
      fillCheckoutFromAccount({ applyDefaultAddress: !formTouched });
      if (!signedIn && !window.SHOPSEY_FIREBASE?.customerAuth?.currentUser) restoreGuestCheckoutDetails();
    });

    $('city')?.addEventListener('input', validateCitySpecificity);
    $('city')?.addEventListener('blur', validateCitySpecificity);

    // Delivery choices are driven by the region field and appear immediately.
    updateDeliveryOptions();
    const deliveryController = new AbortController();
    const deliveryTimeout = setTimeout(() => deliveryController.abort(), 4500);
    fetch('/.netlify/functions/public-delivery-info', { signal:deliveryController.signal })
      .then(response => response.ok ? response.json() : null)
      .then(result => { if (result?.delivery) { deliverySettings = result.delivery; if (checkoutInitialised) render(); } })
      .catch(() => {})
      .finally(() => clearTimeout(deliveryTimeout));

    function finishCheckoutInitialisation() {
      if (checkoutInitialised || checkoutInitialising || (!window.SHOPSEY_CATALOG_READY && !(Array.isArray(window.SHOPSEY_PRODUCTS) && window.SHOPSEY_PRODUCTS.length > 0))) return;
      checkoutInitialising = true;
      restorePromise.finally(() => {
        checkoutInitialised = true;
        cart = read(CART_KEY, []).filter(line => productFor(line.id));
        render();
        updateDeliveryOptions();
        if (!cart.length) setError('Your cart is empty. Add items before continuing.');
        if (button) button.disabled = !cart.length || (WHOLESALE_MODE ? wholesaleCartIssues().length > 0 : retailCartIssues().length > 0);
      });
    }
    finishCheckoutInitialisation();
    if (!checkoutInitialised) {
      window.addEventListener('shopsey-catalog-ready', finishCheckoutInitialisation, { once:true });
      new Promise(resolve => setTimeout(resolve, 9000)).then(() => {
        finishCheckoutInitialisation();
        if (!checkoutInitialised && !checkoutInitialising) setError('Your products are taking longer than expected to load. Please refresh the page and try again.');
      });
    }
  });
})();
