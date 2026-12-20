(() => {
  const form = document.getElementById('tracking-form');
  if (!form) return;
  const resultNode = document.getElementById('tracking-result');
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dateText = value => { if (!value) return ''; const d = new Date(value); return Number.isNaN(d.getTime()) ? escape(value) : d.toLocaleDateString('en-GH',{weekday:'short',day:'numeric',month:'short',year:'numeric'}); };
  const etaText = order => {
    if (!order.estimatedDeliveryFrom && !order.estimatedDeliveryTo) return 'SHOP SEY will share an estimated arrival date once it is confirmed.';
    const from = dateText(order.estimatedDeliveryFrom), to = dateText(order.estimatedDeliveryTo);
    return from && to && from !== to ? `${from} – ${to}` : (from || to);
  };
  function renderOrder(order) {
    const events = (order.statusHistory || []).slice().sort((a,b)=>new Date(a.at||0)-new Date(b.at||0));
    const timeline = events.length ? events.map((event,index)=>`<li class="tracking-event ${index===events.length-1?'is-current':''}"><span class="tracking-event-mark"><i class="fa-solid ${index===events.length-1?'fa-location-dot':'fa-check'}"></i></span><div class="tracking-event-copy"><strong>${escape(event.status)}</strong><small>${event.at ? new Date(event.at).toLocaleString('en-GH',{dateStyle:'medium',timeStyle:'short'}) : ''}</small>${event.location?`<p class="tracking-event-location"><i class="fa-solid fa-location-dot"></i> ${escape(event.location)}</p>`:''}${event.note?`<p>${escape(event.note)}</p>`:''}</div></li>`).join('') : '<li class="tracking-event is-current"><span class="tracking-event-mark"><i class="fa-solid fa-check"></i></span><div class="tracking-event-copy"><strong>Order received</strong><small>Payment confirmed</small></div></li>';
    const items = (order.items||[]).map(item=>`<div class="tracking-item"><img src="${escape(item.image||'')}" alt=""><div><strong>${escape(item.name)}</strong><small>${order.orderType === 'wholesale' ? 'Wholesale supply · ' : `${escape(item.size||'One size')} · `}${escape(item.colourLabel||item.colour||'Standard')} · Qty ${Number(item.quantity||1)}</small></div></div>`).join('');
    resultNode.innerHTML = `<div class="tracking-order-result">
      <div class="tracking-order-top"><div><span class="tracking-overline">${order.orderType === 'wholesale' ? 'WHOLESALE ORDER' : 'ORDER REFERENCE'}</span><strong class="tracking-order-number">${escape(order.orderNumber)}</strong></div><span class="tracking-status-pill">${escape(order.orderStatus||'Order received')}</span></div>
      <div class="tracking-estimate-card"><span class="tracking-overline">ESTIMATED ARRIVAL</span><strong>${etaText(order)}</strong><small>We'll email you when the status or expected arrival changes.</small></div>
      <div class="tracking-location-card"><span class="tracking-overline">CURRENT LOCATION</span><strong><i class="fa-solid fa-location-dot"></i> ${escape(order.currentLocation||'Being prepared by SHOP SEY')}</strong><small>${escape(order.deliveryMethod||'Delivery method to be confirmed')}${order.deliveryDestination?` · ${escape(order.deliveryDestination)}`:''}</small></div>
      <section class="tracking-result-section"><h3>Order journey</h3><ol class="tracking-timeline">${timeline}</ol></section>
      <section class="tracking-result-section"><h3>In your order</h3><div class="tracking-item-list">${items||'<p>No item details are available.</p>'}</div></section>
      <p class="tracking-help">Need help? <a href="https://wa.me/233249001690" target="_blank" rel="noreferrer">Message SHOP SEY on WhatsApp</a>.</p>
    </div>`;
  }
  async function lookupOrder() {
    if (!form.reportValidity()) return;
    const orderNumber = document.getElementById('tracking-reference').value.trim().toUpperCase();
    const email = document.getElementById('tracking-email').value.trim().toLowerCase();
    resultNode.innerHTML = '<p class="tracking-loading"><i class="fa-solid fa-spinner fa-spin"></i> Looking up your order…</p>';
    try {
      const response = await fetch('/.netlify/functions/order-lookup', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({orderNumber,email}) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'We could not find that order.');
      renderOrder(payload.order);
    } catch (error) {
      resultNode.innerHTML = `<div class="tracking-error"><strong>Order not found</strong><p>${escape(error.message)}</p><small>Check the order number and email address from your confirmation email.</small></div>`;
    }
  }
  form.addEventListener('submit', event => { event.preventDefault(); lookupOrder(); });
  // Account order-history links include the order reference and checkout email.
  // Prefill and open the tracking result directly for a quicker customer journey.
  const params = new URLSearchParams(location.search);
  const linkedOrder = params.get('order') || '';
  const linkedEmail = params.get('email') || '';
  if (linkedOrder) document.getElementById('tracking-reference').value = linkedOrder;
  if (linkedEmail) document.getElementById('tracking-email').value = linkedEmail;
  if (linkedOrder && linkedEmail) lookupOrder();

})();
