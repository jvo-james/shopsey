(() => {
  const state = document.getElementById('confirmation-state');
  const receipt = document.getElementById('receipt-box');
  const actions = document.getElementById('confirmation-actions');
  const money = value => `GH₵${Number(value || 0).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function showError(message) {
    state.innerHTML = `<i class="fa-solid fa-circle-exclamation state-icon"></i><h1>We could not confirm this payment.</h1><p>${escape(message)}</p><p>Do not pay again until you have checked your Paystack receipt. Contact SHOP SEY on WhatsApp with your payment reference if you need help.</p>`;
  }
  function draw(order) {
    state.innerHTML = `<i class="fa-regular fa-circle-check state-icon"></i><h1>Your order is confirmed.</h1><p>Payment has been verified. SHOP SEY has received your order details.</p>`;
    receipt.classList.add('is-visible');
    receipt.innerHTML = `<div class="receipt-header"><div><h2>Order receipt</h2><p style="font-size:11px;color:#94877e;margin:4px 0 0">Thank you for shopping with SHOP SEY.</p></div><strong class="receipt-number">${escape(order.orderNumber)}</strong></div>
      <div class="receipt-meta"><div><small>Customer</small><strong>${escape(order.customer?.firstName)} ${escape(order.customer?.lastName)}<br>${escape(order.customer?.email)}<br>${escape(order.customer?.phone)}</strong></div><div><small>Delivery address</small><strong>${escape(order.customer?.address)}<br>${escape(order.customer?.city)}, ${escape(order.customer?.region || '')}<br>${escape(order.customer?.country || 'Ghana')}</strong></div><div><small>Delivery method</small><strong>${escape(order.customer?.deliveryMethod || 'To be confirmed')}</strong></div><div><small>Order status</small><strong>${escape(order.orderStatus || 'Order received')}</strong></div></div>
      <table class="receipt-products"><tbody>${(order.items||[]).map(item=>`<tr><td><div class="receipt-product"><img src="${escape(item.image||'')}" alt=""><span><strong>${escape(item.name)}</strong><small>${item.wholesale ? `Wholesale order · ${escape(item.colourLabel||'SHOP SEY selected assortment')} · Qty ${Number(item.quantity||1)}` : `${escape(item.size||'One size')} · ${escape(item.colourLabel||item.colour||'Standard')} · Qty ${Number(item.quantity||1)}`}</small>${item.wholesalePackDescription?`<small>${escape(item.wholesalePackDescription)}</small>`:''}</span></div></td><td align="right">${money(Number(item.price||0)*Number(item.quantity||1))}</td></tr>`).join('')}</tbody></table>
      <div class="receipt-totals"><div class="receipt-total-line"><span>Subtotal</span><strong>${money(order.subtotal)}</strong></div>${Number(order.deliveryFee || 0) > 0 ? `<div class="receipt-total-line"><span>Bus delivery</span><strong>${money(order.deliveryFee)}</strong></div>` : ''}${Number(order.processingFee || 0) > 0 ? `<div class="receipt-total-line"><span>Processing fee</span><strong>${money(order.processingFee)}</strong></div>` : ''}<div class="receipt-total-line total"><span>Amount paid</span><strong>${money(order.amountPaid)}</strong></div></div>`;
    actions.hidden = false;
    if (order.orderType === 'wholesale') localStorage.removeItem('shopsey_wholesale_cart_v1');
    else {
      // Record removals before clearing local storage. If customer sync has not
      // hydrated yet, these tombstones stop the old cloud cart restoring paid items.
      try {
        const oldCart = JSON.parse(localStorage.getItem('shopsey_cart_v1') || '[]');
        const owner = window.SHOPSEY_FIREBASE?.customerAuth?.currentUser?.uid || localStorage.getItem('shopsey_cart_owner_uid') || 'guest';
        const tombstones = JSON.parse(localStorage.getItem('shopsey_cart_removed_lines_v1') || '{}');
        const removed = oldCart.filter(line => line?.id).map(line => [line.id, line.size || 'One size', line.colour || ''].join('::'));
        tombstones[owner] = [...new Set([...(tombstones[owner] || []), ...removed])].slice(-200);
        localStorage.setItem('shopsey_cart_removed_lines_v1', JSON.stringify(tombstones));
      } catch {}
      localStorage.removeItem('shopsey_cart_v1');
      window.dispatchEvent(new CustomEvent('shopsey-cart-changed', { detail: [] }));
    }
  }
  document.addEventListener('DOMContentLoaded', async () => {
    document.getElementById('year').textContent = new Date().getFullYear();
    const params = new URLSearchParams(location.search);
    const reference = params.get('reference') || params.get('trxref') || sessionStorage.getItem('shopsey_payment_reference');
    if (!reference) { showError('The payment reference is missing from this page.'); return; }
    try {
      // Receipt verification is independent of customer-account/catalogue hydration.
      let result = null;
      let lastError = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        try {
          const response = await fetch(`/.netlify/functions/verify-payment?reference=${encodeURIComponent(reference)}`, { signal:controller.signal, headers:{Accept:'application/json'} });
          result = await response.json().catch(() => ({}));
          if (response.ok && result.confirmed && result.order) break;
          if (response.status !== 202 && response.status < 500) throw new Error(result.error || result.message || 'We could not verify this payment yet.');
          lastError = new Error(result.message || result.error || 'Payment confirmation is taking longer than expected.');
        } catch (error) {
          lastError = error.name === 'AbortError' ? new Error('Payment verification is taking longer than expected.') : error;
        } finally { clearTimeout(timer); }
        if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 1200 * (attempt + 1)));
      }
      if (!result?.confirmed || !result?.order) throw lastError || new Error('Your payment is still being confirmed. Please refresh this page shortly; do not pay again.');
      draw(result.order);
      const syncSavedCart = window.SHOPSEY_CUSTOMER_ACCOUNT?.syncNow;
      if (typeof syncSavedCart === 'function') syncSavedCart().catch(error => console.warn('[SHOP SEY] Could not clear the saved account cart:', error.message));
      try { sessionStorage.removeItem('shopsey_payment_attempt_v1'); sessionStorage.removeItem('shopsey_payment_attempt_reference'); } catch {}
      try { localStorage.removeItem('shopsey_payment_attempt_v1'); localStorage.removeItem('shopsey_payment_cart_snapshot_v1'); localStorage.removeItem('shopsey_abandoned_cart_id_v1'); } catch {}
    } catch (error) { showError(error.message || 'Please refresh this page or contact SHOP SEY.'); }
  });
  document.getElementById('print-receipt')?.addEventListener('click', () => window.print());
})();
