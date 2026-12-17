(() => {
  const $ = id => document.getElementById(id);
  const CART_KEY = 'shopsey_cart_v1';
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const money = amount => `GH₵${Number(amount || 0).toLocaleString('en-GH', { minimumFractionDigits:2, maximumFractionDigits:2 })}`;
  const products = () => Array.isArray(window.SHOPSEY_PRODUCTS) ? window.SHOPSEY_PRODUCTS : [];
  const productFor = id => products().find(item => item.id === id);
  let cart = read(CART_KEY, []).filter(line => productFor(line.id));
  let activeDiscountCode = '';
  let discountRate = 0;
  let subtotal = 0, discount = 0, fee = 0, amountDue = 0;
  let deliverySettings = null;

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
  function calculate() {
    subtotal = cart.reduce((sum,line) => sum + Number(productFor(line.id)?.price || 0) * Number(line.quantity || 1), 0);
    discount = Math.min(subtotal, subtotal * discountRate);
    fee = Math.round((subtotal - discount) * 0.0295 * 100) / 100;
    amountDue = Math.round((subtotal - discount + fee) * 100) / 100;
  }
  function render() {
    const list = $('checkout-items');
    if (!cart.length) {
      list.innerHTML = '<div class="checkout-empty"><p>Your shopping bag is empty.</p><a href="shop.html">Return to the shop</a></div>';
      $('pay-button').disabled = true;
      $('checkout-error').textContent = 'Add a piece to your bag before continuing.';
      return;
    }
    list.innerHTML = cart.map(line => {
      const product = productFor(line.id); if (!product) return '';
      const status = product.availability === 'china' ? 'China order · full payment' : product.availability === 'handmade' ? 'Custom made · full payment' : 'Readily available';
      return `<div class="checkout-item"><img src="${product.images?.[0] || ''}" alt="${product.name}"><div class="checkout-item-info"><h3>${product.name}</h3><p>${line.size || 'One size'}${line.colour ? ` · ${line.colour}` : ''} · Qty ${line.quantity}</p><p>${status}</p></div><div class="checkout-item-price">${money(Number(product.price||0)*Number(line.quantity||1))}</div></div>`;
    }).join('');
    calculate();
    $('checkout-subtotal').textContent = money(subtotal);
    $('checkout-discount').textContent = `−${money(discount)}`;
    $('discount-row').hidden = discount <= 0;
    $('checkout-fee').textContent = money(fee);
    $('checkout-total').textContent = money(amountDue);
    $('payment-explainer').textContent = 'Full payment is required for readily available items, custom-made items and China orders. Product prices exclude delivery fees.';
    const groups = { ready:[], handmade:[], china:[] };
    cart.forEach(line => { const p = productFor(line.id); if (p && groups[p.availability]) groups[p.availability].push(p); });
    const notes = [];
    if (groups.ready.length) {
      const days = deliverySettings?.dispatchDays ? ` Our dispatch days are ${deliverySettings.dispatchDays}.` : '';
      const fees = deliverySettings ? [['Dispatch',deliverySettings.dispatchFee],['Outside Accra delivery company',deliverySettings.outsideAccraFee],['Bus delivery',deliverySettings.busFee]].filter(([,v])=>v!==undefined&&v!==null&&v!=='') : [];
      const feeLine = fees.length ? `<p class="delivery-fee-hint">Delivery fees: ${fees.map(([label,value])=>`${label} ${money(value)}`).join(' · ')}. Confirmed separately.</p>` : '';
      const customInfo = deliverySettings?.deliveryInfo ? `<p>${String(deliverySettings.deliveryInfo).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</p>` : '';
      notes.push(`<div class="delivery-note"><i class="fa-solid fa-box-open"></i><div><strong>Readily available</strong><p>Dispatched on SHOP SEY delivery days.${days} Choose Dispatch, a delivery company outside Accra or bus delivery below. For Yango or another arrangement, message us on WhatsApp.</p>${customInfo}${feeLine}</div></div>`);
    }
    if (groups.handmade.length) notes.push(`<div class="delivery-note delivery-note-dated"><i class="fa-solid fa-scissors"></i><div><strong>Custom made</strong><p class="delivery-date-label">Estimated delivery window</p><strong class="delivery-date-range">${customDates()}</strong><p>Based on 5–7 working days from today. Public holidays and larger quantities may affect the final date.</p></div></div>`);
    if (groups.china.length) notes.push(`<div class="delivery-note"><i class="fa-solid fa-earth-africa"></i><div><strong>China orders</strong><p class="delivery-date-label">Estimated delivery window</p><strong class="delivery-date-range">4–6 weeks after shipment</strong><p>The calendar dates can only be confirmed once the items have shipped from China. SHOP SEY will share the updated window then.</p></div></div>`);
    $('delivery-summary').innerHTML = notes.join('');
    $('pay-button').disabled = false;
  }
  function setError(message) { $('checkout-error').textContent = message || ''; }
  async function applyDiscount() {
    const code = $('discount-code').value.trim().toUpperCase();
    const feedback = $('discount-feedback');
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
  async function submitOrder(event) {
    event.preventDefault(); setError('');
    if (!cart.length) return setError('Your bag is empty.');
    if (!$('checkout-form').reportValidity()) return;
    const form = new FormData($('checkout-form'));
    const button = $('pay-button'); button.disabled = true; button.querySelector('span').textContent = 'Preparing secure payment…';
    const customer = {
      firstName: form.get('firstName'), lastName: form.get('lastName'), email: form.get('email'), phone: form.get('phone'),
      address: form.get('address'), city: form.get('city'), region: form.get('region'), country: form.get('country'),
      deliveryMethod: form.get('deliveryMethod'), notes: form.get('notes')
    };
    const items = cart.map(line => ({ id:line.id, quantity:line.quantity, size:line.size || 'One size', colour:line.colour || '' }));
    try {
      const headers = {'Content-Type':'application/json'};
      if (window.SHOPSEY_FIREBASE?.auth?.currentUser) {
        const accountEmail = String(window.SHOPSEY_FIREBASE.auth.currentUser.email || '').toLowerCase();
        if (accountEmail && accountEmail !== String(customer.email || '').toLowerCase()) throw new Error('Please enter the email address linked to your SHOP SEY account.');
        headers.Authorization = `Bearer ${await window.SHOPSEY_FIREBASE.auth.currentUser.getIdToken()}`;
      }
      const response = await fetch('/.netlify/functions/create-payment', {
        method:'POST', headers,
        body:JSON.stringify({ customer, items, discountCode:activeDiscountCode })
      });
      const result = await response.json();
      if (!response.ok || !result.authorizationUrl) throw new Error(result.error || 'We could not start the payment. Please try again.');
      sessionStorage.setItem('shopsey_payment_reference', result.reference);
      window.location.href = result.authorizationUrl;
    } catch (error) {
      setError(error.message || 'Please try again or contact SHOP SEY on WhatsApp.');
      button.disabled = false; button.querySelector('span').textContent = 'Continue to secure payment';
    }
  }
  document.addEventListener('DOMContentLoaded', async () => {
    document.querySelectorAll('#year').forEach(node => node.textContent = new Date().getFullYear());
    try { await window.SHOPSEY_FIREBASE_READY; } catch {}
    try { const response = await fetch('/.netlify/functions/public-delivery-info'); if (response.ok) deliverySettings = (await response.json()).delivery || null; } catch {}
    cart = read(CART_KEY, []).filter(line => productFor(line.id));
    render();
    $('checkout-form').addEventListener('submit', submitOrder);
    $('apply-discount')?.addEventListener('click', applyDiscount);
  });
})();
