(() => {
  const $=id=>document.getElementById(id);
  const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
  const money=n=>`GH₵${Number(n||0).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
  function orderMarkup(order){
    const names=(order.items||[]).map(item=>`${item.name} × ${item.quantity}`).join(', ');
    return `<article class="history-order"><div class="history-order-head"><strong>${order.reference}</strong><span>${order.orderStatus||'Order received'}</span></div><p class="history-order-meta">${new Date(order.createdAt).toLocaleDateString('en-GB')} · ${money(order.amountDue)} paid today</p><p class="history-order-items">${names}</p><a href="track-order.html">Track order</a></article>`;
  }
  document.addEventListener('DOMContentLoaded',()=>{
    $('account-form')?.addEventListener('submit',event=>{
      event.preventDefault();
      const email=$('account-email').value.trim().toLowerCase();
      const orders=read('shopsey_orders_v1',[]).filter(order=>(order.customer?.email||'').toLowerCase()===email);
      $('order-history-content').innerHTML=orders.length?orders.map(orderMarkup).join(''):`<div class="history-empty"><i class="fa-regular fa-clipboard"></i><h3>No orders found</h3><p>We could not find an order for ${email}. Check the email address used at checkout.</p><a class="text-link" href="shop.html">Browse the collection</a></div>`;
    });
    $('tracking-form')?.addEventListener('submit',event=>{
      event.preventDefault();
      const ref=$('tracking-reference').value.trim().toUpperCase();
      const email=$('tracking-email').value.trim().toLowerCase();
      const order=read('shopsey_orders_v1',[]).find(item=>item.reference.toUpperCase()===ref&&(item.customer?.email||'').toLowerCase()===email);
      const result=$('tracking-result');
      if(!order){result.innerHTML='<div class="tracking-card-message">We could not find an order with those details. Please check your reference and email address.</div>';return;}
      const complete=order.orderStatus==='Delivered';
      result.innerHTML=`<div class="tracking-card-message"><h3>${order.reference}</h3><p>${order.orderStatus||'Order received'} · ${new Date(order.createdAt).toLocaleDateString('en-GB')}</p><div class="track-progress"><span class="done"></span><span class="${['Processing','Ready for dispatch','Dispatched','Delivered'].includes(order.orderStatus)?'done':''}"></span><span class="${['Dispatched','Delivered'].includes(order.orderStatus)?'done':''}"></span><span class="${complete?'done':''}"></span></div><p><strong>Payment:</strong> ${order.paymentStatus||'Pending'}</p><p><strong>Delivery:</strong> ${complete?'Your order has been marked as delivered.':(order.items||[]).map(item=>item.delivery||'Delivery timing as shown at checkout').join(' · ')}</p><p>For a delivery update from our team, contact <a href="https://wa.me/233249001690">SHOP SEY on WhatsApp</a>.</p></div>`;
    });
  });
})();
