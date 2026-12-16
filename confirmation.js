(() => {
  const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
  const money=n=>`GH₵${Number(n||0).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
  document.addEventListener('DOMContentLoaded',()=>{
    document.getElementById('year').textContent=new Date().getFullYear();
    const ref=new URLSearchParams(location.search).get('ref')||sessionStorage.getItem('shopsey_last_order');
    const order=read('shopsey_orders_v1',[]).find(item=>item.reference===ref);
    const box=document.getElementById('receipt-box');
    if(!order){box.innerHTML='<p>We could not find the order details in this browser. Please keep your Paystack reference and contact SHOP SEY for help.</p>';return;}
    const customer=order.customer||{};
    box.innerHTML=`<div class="receipt-head"><div><span>Order reference</span><strong>${order.reference}</strong></div><div><span>Order date</span><strong>${new Date(order.createdAt).toLocaleDateString('en-GB')}</strong></div></div><div class="receipt-customer"><strong>${customer.firstName||''} ${customer.lastName||''}</strong><span>${customer.email||''}</span><span>${customer.phone||''}</span><span>${customer.address||''}, ${customer.city||''}, ${customer.region||''}</span></div><div class="receipt-items">${(order.items||[]).map(item=>`<div><span>${item.name} × ${item.quantity}</span><strong>${money(item.price*item.quantity)}</strong><small>${item.size||''}${item.colour?` · ${item.colour}`:''}</small></div>`).join('')}</div><div class="receipt-total"><div><span>Subtotal</span><strong>${money(order.subtotal)}</strong></div>${order.discount?`<div><span>Discount${order.discountCode?` (${order.discountCode})`:''}</span><strong>−${money(order.discount)}</strong></div>`:''}<div><span>Processing fee</span><strong>${money(order.processingFee)}</strong></div><div class="receipt-grand"><span>Paid today</span><strong>${money(order.amountDue)}</strong></div>${order.balanceDue>0?`<div><span>Balance due before dispatch</span><strong>${money(order.balanceDue)}</strong></div>`:''}</div><div class="receipt-status"><span>Payment status</span><strong>${order.paymentStatus}</strong></div>`;
    document.getElementById('print-receipt').addEventListener('click',()=>window.print());
  });
})();
