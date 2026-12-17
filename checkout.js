(() => {
  const $ = id => document.getElementById(id);
  const CART_KEY = 'shopsey_cart_v1';
  const ORDERS_KEY = 'shopsey_orders_v1';
  const read = (key,fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const write = (key,value) => localStorage.setItem(key,JSON.stringify(value));
  const products = () => {
    const source = window.SHOPSEY_PRODUCTS || [];
    const overrides = read('shopsey_product_overrides_v1',{});
    const custom = read('shopsey_custom_products_v1',[]);
    return [...source,...custom].map(item=>({...item,...(overrides[item.id]||{})}));
  };
  const money = amount => `GH₵${Number(amount||0).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
  const productFor = id => products().find(item=>item.id===id);
  let cart = read(CART_KEY,[]).filter(line=>productFor(line.id));
  let totals = { subtotal:0, discount:0, discountedSubtotal:0, fee:0, dueToday:0 };
  let activeDiscount = null;


  function accraTodayUtc() {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone:'Africa/Accra', year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(new Date());
    const value = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return new Date(Date.UTC(Number(value.year), Number(value.month)-1, Number(value.day), 12));
  }
  function addWeekdays(fromDate, count) {
    const date = new Date(fromDate.getTime());
    let added = 0;
    while (added < count) {
      date.setUTCDate(date.getUTCDate() + 1);
      const day = date.getUTCDay();
      const isChristmasDay = date.getUTCMonth() === 11 && date.getUTCDate() === 25;
      if (day !== 0 && day !== 6 && !isChristmasDay) added += 1;
    }
    return date;
  }
  function formatAccraDate(date) {
    return new Intl.DateTimeFormat('en-GH', { timeZone:'UTC', weekday:'short', day:'numeric', month:'short', year:'numeric' }).format(date);
  }
  function customMadeDateWindow() {
    const today = accraTodayUtc();
    const earliest = addWeekdays(today, 5);
    const latest = addWeekdays(today, 7);
    return `${formatAccraDate(earliest)} – ${formatAccraDate(latest)}`;
  }

  function calculate() {
    totals = { subtotal:0, discount:0, discountedSubtotal:0, fee:0, dueToday:0 };
    cart.forEach(line=>{const product=productFor(line.id);if(product)totals.subtotal+=Number(product.price||0)*Number(line.quantity||1);});
    totals.discount=activeDiscount?Math.round(totals.subtotal*activeDiscount.rate*100)/100:0;
    totals.discountedSubtotal=Math.max(0,totals.subtotal-totals.discount);
    totals.fee=Math.round(totals.discountedSubtotal*(window.SHOPSEY_CONFIG?.processingFeeRate||.0295)*100)/100;
    totals.dueToday=Math.round((totals.discountedSubtotal+totals.fee)*100)/100;
    return totals;
  }

  function renderItems() {
    const list=$('checkout-items');
    if(!cart.length){
      list.innerHTML='<div class="checkout-empty"><p>Your shopping bag is empty.</p><a href="shop.html">Return to the shop</a></div>';
      $('pay-button').disabled=true;
      $('checkout-error').textContent='Add a piece to your bag before continuing.';
      return;
    }
    list.innerHTML=cart.map(line=>{
      const product=productFor(line.id); if(!product) return '';
      const status=product.availability==='china'?'China order · full payment':product.availability==='handmade'?'Custom made · full payment':'Readily available';
      return `<div class="checkout-item"><img src="${product.images?.[0]||''}" alt="${product.name}" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=300&q=75'"><div class="checkout-item-info"><h3>${product.name}</h3><p>${line.size||'One size'}${line.colour?` · ${line.colour}`:''} · Qty ${line.quantity}</p><p>${status}</p></div><div class="checkout-item-price">${money(product.price*line.quantity)}</div></div>`;
    }).join('');
    calculate();
    $('checkout-subtotal').textContent=money(totals.subtotal);
    $('checkout-discount').textContent=`−${money(totals.discount)}`;
    $('discount-row').hidden=totals.discount<0.01;
    $('checkout-fee').textContent=money(totals.fee);
    $('checkout-total').textContent=money(totals.dueToday);
    $('payment-explainer').textContent='Full payment is required for readily available items, custom-made items and China orders.';
    const groups={ready:[],handmade:[],china:[]};
    cart.forEach(line=>{const p=productFor(line.id);if(p&&groups[p.availability])groups[p.availability].push(p.name);});
    const notes=[];
    if(groups.ready.length)notes.push(`<div class="delivery-note"><i class="fa-solid fa-box-open"></i><div><strong>Readily available</strong><p>These pieces will be sent out on the next SHOP SEY dispatch day. For Yango or another delivery method, contact us on WhatsApp.</p></div></div>`);
    if(groups.handmade.length)notes.push(`<div class="delivery-note delivery-note-dated"><i class="fa-solid fa-scissors"></i><div><strong>Custom made</strong><p class="delivery-date-label">Estimated delivery</p><strong class="delivery-date-range">${customMadeDateWindow()}</strong><p>Dates are calculated from today and skip weekends. Public holidays and larger quantities may affect the final delivery date. Full payment is required.</p></div></div>`);
    if(groups.china.length)notes.push(`<div class="delivery-note"><i class="fa-solid fa-globe"></i><div><strong>China order</strong><p>Expected 4–6 weeks after the shipment leaves China. An exact calendar window will be shared once the shipping date is confirmed. Full payment is required.</p></div></div>`);
    $('delivery-summary').innerHTML=notes.join('');
    $('pay-button').disabled=false;
  }

  function setError(message){$('checkout-error').textContent=message||'';}
  function makeReference(){return `SS-${Math.random().toString(36).slice(2,8).toUpperCase()}`;}
  function paymentDetails(formData) {
    const orderRef=makeReference();
    return {
      reference:orderRef, createdAt:new Date().toISOString(),
      customer:{firstName:formData.get('firstName'),lastName:formData.get('lastName'),email:formData.get('email'),phone:formData.get('phone'),address:formData.get('address'),city:formData.get('city'),region:formData.get('region'),deliveryMethod:formData.get('deliveryMethod'),notes:formData.get('notes')},
      items:cart.map(line=>{const product=productFor(line.id);return {id:line.id,name:product?.name||line.id,price:product?.price||0,quantity:line.quantity,size:line.size,colour:line.colour,availability:product?.availability,delivery:product?.delivery};}),
      subtotal:totals.subtotal,discount:totals.discount,discountCode:activeDiscount?.code||'',processingFee:totals.fee,amountDue:totals.dueToday,balanceDue:0,shippingFee:null,shippingStatus:'To be confirmed separately',paymentStatus:'Awaiting payment verification',orderStatus:'Order received',currency:'GHS'
    };
  }

  function startPayment(event) {
    event.preventDefault(); setError('');
    if(!cart.length){setError('Your bag is empty.');return;}
    if(!$('checkout-form').reportValidity())return;
    const data=new FormData($('checkout-form'));
    const config=window.SHOPSEY_CONFIG||{};
    if(!config.paystackPublicKey || config.paystackPublicKey.includes('REPLACE_WITH')){
      setError('Paystack is ready to connect. Add the SHOP SEY Paystack public key in config.js and connect server-side transaction verification before accepting live payments.');
      return;
    }
    if(!window.PaystackPop){setError('The Paystack checkout could not load. Please refresh the page and try again.');return;}
    calculate();
    const order=paymentDetails(data);
    const paystack=window.PaystackPop.setup({
      key:config.paystackPublicKey,email:String(data.get('email')),amount:Math.round(totals.dueToday*100),currency:'GHS',ref:order.reference,
      metadata:{custom_fields:[{display_name:'Order reference',variable_name:'order_reference',value:order.reference},{display_name:'Customer phone',variable_name:'customer_phone',value:String(data.get('phone'))},{display_name:'Delivery method',variable_name:'delivery_method',value:String(data.get('deliveryMethod'))}]},
      callback:function(response){order.paymentReference=response.reference;order.paymentStatus='Payment submitted, awaiting server verification';const orders=read(ORDERS_KEY,[]);orders.unshift(order);write(ORDERS_KEY,orders);localStorage.removeItem(CART_KEY);sessionStorage.setItem('shopsey_last_order',order.reference);location.href=`confirmation.html?ref=${encodeURIComponent(order.reference)}`;},
      onClose:function(){setError('Payment window closed. Your bag is still saved. You can continue when you are ready.');}
    });
    paystack.openIframe();
  }

  document.addEventListener('DOMContentLoaded',()=>{
    document.querySelectorAll('#year').forEach(node=>node.textContent=new Date().getFullYear());
    write(CART_KEY,cart);renderItems();$('checkout-form').addEventListener('submit',startPayment);
    $('apply-discount')?.addEventListener('click',()=>{const code=$('discount-code').value.trim().toUpperCase();if(code==='SEY10'){activeDiscount={code,rate:.10};$('discount-feedback').textContent='SEY10 has been applied to your order.';$('discount-feedback').classList.add('success');}else{activeDiscount=null;$('discount-feedback').textContent='That code is not recognised. Check it and try again.';$('discount-feedback').classList.remove('success');}renderItems();});
  });
})();