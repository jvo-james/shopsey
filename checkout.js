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
  let cart = read(CART_KEY,[]);
  let totals = { subtotal:0, discount:0, discountedSubtotal:0, dueBeforeFee:0, fee:0, dueToday:0, balance:0 };
  let activeDiscount = null;

  function calculate() {
    totals = { subtotal:0, discount:0, discountedSubtotal:0, dueBeforeFee:0, fee:0, dueToday:0, balance:0 };
    cart.forEach(line=>{
      const product=productFor(line.id); if(!product) return;
      totals.subtotal+=Number(product.price||0)*Number(line.quantity||1);
    });
    totals.discount=activeDiscount ? Math.round(totals.subtotal*activeDiscount.rate*100)/100 : 0;
    totals.discountedSubtotal=Math.max(0,totals.subtotal-totals.discount);
    cart.forEach(line=>{
      const product=productFor(line.id); if(!product) return;
      const raw=Number(product.price||0)*Number(line.quantity||1);
      const allocatedDiscount=totals.subtotal>0 ? totals.discount*(raw/totals.subtotal) : 0;
      const lineTotal=Math.max(0,raw-allocatedDiscount);
      if(product.availability==='china') { totals.dueBeforeFee+=lineTotal*.7; totals.balance+=lineTotal*.3; }
      else totals.dueBeforeFee+=lineTotal;
    });
    totals.fee=Math.round(totals.dueBeforeFee*(window.SHOPSEY_CONFIG?.processingFeeRate || .0295)*100)/100;
    totals.dueToday=Math.round((totals.dueBeforeFee+totals.fee)*100)/100;
    return totals;
  }

  function renderItems() {
    const list=$('checkout-items');
    if(!cart.length){
      list.innerHTML='<div class="checkout-empty"><p>Your shopping bag is empty.</p><a href="shop.html">Return to the collection</a></div>';
      $('pay-button').disabled=true;
      $('checkout-error').textContent='Add a piece to your bag before continuing.';
      return;
    }
    list.innerHTML=cart.map(line=>{
      const product=productFor(line.id); if(!product) return '';
      const status=product.availability==='china'?'China pre-order · 70% deposit':product.availability==='handmade'?'Made to order · full payment':'Ready to dispatch';
      return `<div class="checkout-item"><img src="${product.images?.[0]||''}" alt="${product.name}" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=300&q=75'"><div class="checkout-item-info"><h3>${product.name}</h3><p>${line.size||'One size'}${line.colour?` · ${line.colour}`:''} · Qty ${line.quantity}</p><p>${status}</p></div><div class="checkout-item-price">${money(product.price*line.quantity)}</div></div>`;
    }).join('');
    calculate();
    $('checkout-subtotal').textContent=money(totals.subtotal);
    $('checkout-discount').textContent=`−${money(totals.discount)}`;
    $('discount-row').hidden=totals.discount<0.01;
    $('checkout-fee').textContent=money(totals.fee);
    $('checkout-total').textContent=money(totals.dueToday);
    $('checkout-balance').textContent=money(totals.balance);
    $('balance-line').hidden=totals.balance<.01;
    $('payment-explainer').textContent=totals.balance>0?'A 70% deposit is collected today for China pre-orders. The remaining balance is due before the order is dispatched. All other items are paid in full.':'Full payment is collected at checkout for the items in your bag.';
    const summary=$('delivery-summary');
    const groups={ready:[],handmade:[],china:[]};
    cart.forEach(line=>{const p=productFor(line.id);if(p&&groups[p.availability])groups[p.availability].push(p.name);});
    const notes=[];
    if(groups.ready.length)notes.push(`<div class="delivery-note"><i class="fa-solid fa-box-open"></i><div><strong>Ready to dispatch</strong><p>Available items are dispatched on SHOP SEY delivery days. Same-day delivery may be available through Yango.</p></div></div>`);
    if(groups.handmade.length)notes.push(`<div class="delivery-note"><i class="fa-solid fa-scissors"></i><div><strong>Made to order</strong><p>Estimated preparation and delivery: 5–7 working days, depending on quantity. Full payment is required.</p></div></div>`);
    if(groups.china.length)notes.push(`<div class="delivery-note"><i class="fa-solid fa-earth-africa"></i><div><strong>China pre-order</strong><p>Estimated delivery: 4–6 weeks after shipment from China. A 70% deposit is collected now.</p></div></div>`);
    summary.innerHTML=notes.join('');
  }

  function validatePreorderWindows() {
    const windows=cart.map(line=>productFor(line.id)).filter(product=>product?.availability==='china').map(product=>product.preorderWindow).filter(Boolean);
    return new Set(windows).size<=1;
  }

  function setError(message){$('checkout-error').textContent=message||'';}
  function makeReference(){return `SS-${Math.random().toString(36).slice(2,8).toUpperCase()}`;}

  function paymentDetails(formData) {
    const orderRef=makeReference();
    const order={
      reference:orderRef,
      createdAt:new Date().toISOString(),
      customer:{ firstName:formData.get('firstName'),lastName:formData.get('lastName'),email:formData.get('email'),phone:formData.get('phone'),address:formData.get('address'),city:formData.get('city'),region:formData.get('region'),notes:formData.get('notes') },
      items:cart.map(line=>{const product=productFor(line.id);return {id:line.id,name:product?.name||line.id,price:product?.price||0,quantity:line.quantity,size:line.size,colour:line.colour,availability:product?.availability,delivery:product?.delivery};}),
      subtotal:totals.subtotal,discount:totals.discount,discountCode:activeDiscount?.code||'',processingFee:totals.fee,amountDue:totals.dueToday,balanceDue:totals.balance,
      paymentStatus:'Awaiting payment verification',orderStatus:'Order received',currency:'GHS'
    };
    return order;
  }

  function startPayment(event) {
    event.preventDefault(); setError('');
    if(!cart.length){setError('Your bag is empty.');return;}
    if(!validatePreorderWindows()){setError('Your China pre-order items have different estimated arrival windows. Please place them in separate orders.');return;}
    if(!$('checkout-form').reportValidity())return;
    const data=new FormData($('checkout-form'));
    const config=window.SHOPSEY_CONFIG||{};
    if(!config.paystackPublicKey || config.paystackPublicKey.includes('REPLACE_WITH')){
      setError('Paystack is ready to connect. Add the SHOP SEY Paystack public key in config.js, then connect server-side transaction verification before accepting live payments.');
      return;
    }
    if(!window.PaystackPop){setError('The Paystack checkout could not load. Please refresh the page and try again.');return;}
    calculate();
    const order=paymentDetails(data);
    const paystack=window.PaystackPop.setup({
      key:config.paystackPublicKey,
      email:String(data.get('email')),
      amount:Math.round(totals.dueToday*100),
      currency:'GHS',
      ref:order.reference,
      metadata:{ custom_fields:[{display_name:'Order reference',variable_name:'order_reference',value:order.reference},{display_name:'Customer phone',variable_name:'customer_phone',value:String(data.get('phone'))}] },
      callback:function(response){
        order.paymentReference=response.reference;
        order.paymentStatus='Payment submitted, awaiting server verification';
        const orders=read(ORDERS_KEY,[]);orders.unshift(order);write(ORDERS_KEY,orders);
        localStorage.removeItem(CART_KEY);
        sessionStorage.setItem('shopsey_last_order',order.reference);
        location.href=`confirmation.html?ref=${encodeURIComponent(order.reference)}`;
      },
      onClose:function(){setError('Payment window closed. Your bag is still saved. You can continue when you are ready.');}
    });
    paystack.openIframe();
  }

  document.addEventListener('DOMContentLoaded',()=>{
    document.querySelectorAll('#year').forEach(node=>node.textContent=new Date().getFullYear());
    cart=cart.filter(line=>productFor(line.id));
    write(CART_KEY,cart);
    renderItems();
    $('checkout-form').addEventListener('submit',startPayment);
    $('apply-discount')?.addEventListener('click',()=>{
      const code=$('discount-code').value.trim().toUpperCase();
      if(code==='SEY10'){activeDiscount={code,rate:.10};$('discount-feedback').textContent='SEY10 has been applied to your order.';$('discount-feedback').classList.add('success');}
      else{activeDiscount=null;$('discount-feedback').textContent='That code is not recognised. Check it and try again.';$('discount-feedback').classList.remove('success');}
      renderItems();
    });
  });
})();
