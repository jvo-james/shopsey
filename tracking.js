(() => {
  const form = document.getElementById('tracking-form');
  if (!form) return;
  const resultNode = document.getElementById('tracking-result');
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const orderNumber = document.getElementById('tracking-reference').value.trim().toUpperCase();
    const email = document.getElementById('tracking-email').value.trim().toLowerCase();
    resultNode.innerHTML = '<p class="tracking-loading">Looking up your order…</p>';
    try {
      const response = await fetch('/.netlify/functions/order-lookup', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({orderNumber,email}) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'We could not find that order.');
      const order = payload.order;
      const history = (order.statusHistory || []).slice().reverse().map(item => `<li><span class="tracking-timeline-dot"></span><div><strong>${escape(item.status)}</strong><small>${item.at ? new Date(item.at).toLocaleString('en-GH',{dateStyle:'medium',timeStyle:'short'}) : ''}</small>${item.note ? `<p>${escape(item.note)}</p>` : ''}</div></li>`).join('');
      resultNode.innerHTML = `<div class="tracking-order-result"><div class="tracking-result-head"><div><span>Order number</span><strong>${escape(order.orderNumber)}</strong></div><span class="tracking-status-pill">${escape(order.orderStatus)}</span></div><div class="tracking-result-meta"><span>Country</span><strong>${escape(order.country || 'Ghana')}</strong><span>Delivery method</span><strong>${escape(order.deliveryMethod || 'To be confirmed')}</strong></div><h3>Items in this order</h3><div class="tracking-item-list">${(order.items||[]).map(item=>`<div class="tracking-item"><img src="${escape(item.image||'')}" alt=""><div><strong>${escape(item.name)}</strong><small>${escape(item.size||'One size')} · ${escape(item.colour||'Standard')} · Qty ${Number(item.quantity||1)}</small></div></div>`).join('')}</div><h3>Order updates</h3><ol class="tracking-timeline">${history || '<li><span class="tracking-timeline-dot"></span><div><strong>Order received</strong><small>We are preparing your order information.</small></div></li>'}</ol></div>`;
    } catch (error) {
      resultNode.innerHTML = `<div class="tracking-error"><strong>Order not found</strong><p>${escape(error.message)}</p><small>Check the order number and email address from your confirmation email.</small></div>`;
    }
  });
})();
