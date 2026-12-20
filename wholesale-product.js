(() => {
  const CART_KEY='shopsey_wholesale_cart_v1';
  const $=id=>document.getElementById(id);
  const safe=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=value=>`GH₵${Number(value||0).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
  const readCart=()=>{try{return JSON.parse(localStorage.getItem(CART_KEY)||'[]').filter(row=>row&&row.id)}catch{return[]}};
  const available=p=>Math.max(0,Math.floor(Number(p.wholesaleStock||0))-Math.floor(Number(p.wholesaleReservedStock||0)));
  const imageUrl=value=>typeof value==='string'?value:(value?.url||value?.src||'');
  let product=null, images=[], activeImage=0;
  function updateCount(){const n=readCart().reduce((sum,line)=>sum+Number(line.quantity||0),0);document.querySelectorAll('[data-wholesale-bag-count]').forEach(node=>node.textContent=String(n));}
  function gallery(){
    const main=$('wholesale-gallery-main');
    if(!main)return;
    const url=images[activeImage]||'';
    main.innerHTML=`<img src="${safe(url)}" alt="${safe(product.name)}"><div class="gallery-controls"><button type="button" data-wholesale-prev aria-label="Previous photo"><i class="fa-solid fa-chevron-left"></i></button><button type="button" data-wholesale-next aria-label="Next photo"><i class="fa-solid fa-chevron-right"></i></button></div><span class="wholesale-gallery-count">${activeImage+1} / ${images.length}</span>`;
    $('wholesale-gallery-thumbs').innerHTML=images.map((image,index)=>`<button type="button" class="${index===activeImage?'active':''}" data-wholesale-image="${index}" aria-label="View product photo ${index+1}"><img src="${safe(image)}" alt=""></button>`).join('');
  }
  function packCopy(){
    if(product.wholesalePackDescription)return product.wholesalePackDescription;
    return product.wholesalePackType==='mixed-colours'
      ? 'SHOP SEY will prepare a mixed assortment of colours for this order. Individual colours cannot be selected.'
      : 'SHOP SEY will supply one available colour for this order. Individual colours cannot be selected.';
  }
  function render(){
    const moq=Math.max(1,Math.floor(Number(product.wholesaleMOQ||1)));
    const stock=available(product);
    const packType=product.wholesalePackType==='mixed-colours'?'Mixed colours':'Single colour';
    document.title=`${product.name} · Wholesale | SHOP SEY`;
    $('wholesale-product-breadcrumb').textContent=product.name;
    images=[...new Set([...(product.variants||[]).flatMap(v=>(v.images||[]).map(imageUrl)),...(product.images||[]).map(imageUrl)].filter(Boolean))];
    if(!images.length)images=['images/shopsey-logo.webp'];
    $('wholesale-product-content').innerHTML=`
      <div class="product-detail wholesale-product-detail">
        <section class="product-gallery"><div class="gallery-main" id="wholesale-gallery-main"></div><div class="gallery-thumbs" id="wholesale-gallery-thumbs"></div></section>
        <section class="product-info wholesale-product-info">
          <p class="product-category">Wholesale collection · ${safe(product.category||'SHOP SEY')}</p>
          <h1>${safe(product.name)}</h1>
          <div class="product-price wholesale-price-line"><strong>${money(product.wholesalePrice)}</strong><span>per piece</span><s>Retail ${money(product.retailPrice)}</s></div>
          <p class="wholesale-moq-line"><i class="fa-solid fa-boxes-stacked"></i> Minimum order: <strong>${moq} pieces</strong></p>
          <p class="product-description">${safe(product.description||'A SHOP SEY find, available to order in wholesale quantities.')}</p>
          <section class="wholesale-pack-panel"><div class="option-heading"><span>Colour supply</span><span>${safe(packType)}</span></div><p>${safe(packCopy())}</p></section>
          <div class="product-stock"><i class="fa-solid fa-box-open"></i><div><strong>${stock>=moq?'Available for wholesale':'Currently unavailable'}</strong><p>${stock>=moq?`${stock} wholesale pieces currently available.`:'The available quantity is currently below this product’s minimum order.'}</p></div></div>
          <div class="product-option wholesale-quantity-option"><div class="option-heading"><span>Order quantity</span><span>Minimum ${moq}</span></div><div class="product-buy-row"><div class="product-quantity"><button type="button" data-wholesale-minus aria-label="Decrease quantity">−</button><span id="wholesale-quantity-value">${Math.min(moq,Math.max(stock,moq))}</span><button type="button" data-wholesale-plus aria-label="Increase quantity">+</button></div><button class="button button-dark product-add" id="wholesale-add-to-bag" ${stock<moq?'disabled':''}>${stock<moq?'Unavailable':'Add to wholesale bag'}</button></div><input id="wholesale-quantity" type="hidden" min="${moq}" max="${stock}" value="${Math.min(moq,Math.max(stock,moq))}"><p class="wholesale-quantity-help">Choose ${moq} pieces or more. SHOP SEY prepares the colour supply for you.</p></div>
          <div class="product-policies"><div class="policy-row"><i class="fa-solid fa-truck"></i><span>Delivery options are shown at checkout</span></div><div class="policy-row"><i class="fa-solid fa-shield-heart"></i><span>Secure payment through Paystack</span></div></div>
          <div class="product-links"><a href="wholesale-cart.html"><i class="fa-solid fa-bag-shopping"></i> View wholesale bag</a><a href="wholesale.html"><i class="fa-solid fa-arrow-left"></i> Back to wholesale</a></div>
        </section>
      </div>`;
    gallery();
    $('wholesale-gallery-thumbs').addEventListener('click',event=>{const button=event.target.closest('[data-wholesale-image]');if(!button)return;activeImage=Number(button.dataset.wholesaleImage);gallery();});
    $('wholesale-gallery-main').addEventListener('click',event=>{if(event.target.closest('[data-wholesale-prev]')){activeImage=(activeImage-1+images.length)%images.length;gallery();}if(event.target.closest('[data-wholesale-next]')){activeImage=(activeImage+1)%images.length;gallery();}});
    const quantityInput=$('wholesale-quantity');
    const quantityValue=$('wholesale-quantity-value');
    const setQuantity=value=>{const next=Math.min(stock,Math.max(moq,Math.floor(Number(value)||moq)));quantityInput.value=String(next);quantityValue.textContent=String(next);};
    document.querySelector('[data-wholesale-minus]')?.addEventListener('click',()=>setQuantity(Number(quantityInput.value)-1));
    document.querySelector('[data-wholesale-plus]')?.addEventListener('click',()=>setQuantity(Number(quantityInput.value)+1));
    $('wholesale-add-to-bag').addEventListener('click',()=>{
      const quantity=Math.floor(Number(quantityInput.value||0));
      if(quantity<moq)return toast(`The minimum order for this product is ${moq} pieces.`);
      if(quantity>stock)return toast(`Only ${stock} wholesale pieces are currently available.`);
      const cart=readCart();const existing=cart.find(line=>line.id===product.id);const next=quantity+Number(existing?.quantity||0);
      if(next>stock)return toast(`Your wholesale bag would exceed the ${stock} available pieces.`);
      if(existing)existing.quantity=next;else cart.push({id:product.id,quantity});
      localStorage.setItem(CART_KEY,JSON.stringify(cart));updateCount();toast(`${quantity} pieces added to your wholesale bag.`);
    });
  }
  function toast(message){let node=$('wholesale-toast');if(!node){node=document.createElement('div');node.id='wholesale-toast';node.className='wholesale-toast';document.body.appendChild(node);}node.textContent=message;clearTimeout(toast.timer);toast.timer=setTimeout(()=>node.remove(),2600);}
  async function init(){document.querySelectorAll('[data-year],#year').forEach(node=>node.textContent=new Date().getFullYear());updateCount();try{await Promise.resolve(window.SHOPSEY_FIREBASE_READY);}catch{}const id=new URLSearchParams(location.search).get('id');product=(window.SHOPSEY_PRODUCTS||[]).find(item=>item.id===id&&(item.wholesaleEnabled===true||item.wholesaleOnly===true));if(!product){$('wholesale-product-content').innerHTML='<div class="wholesale-empty"><h3>This wholesale item is not available</h3><p>It may have been removed or is no longer listed for wholesale.</p><a class="button button-dark" href="wholesale.html">Back to wholesale collection</a></div>';return;}render();}
  document.addEventListener('DOMContentLoaded',init);
})();
