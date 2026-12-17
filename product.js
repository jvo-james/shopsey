(() => {
  const $ = id => document.getElementById(id);
  let currentProduct;
  let selectedSize = '';
  let selectedColour = '';
  let quantity = 1;
  let activeImage = 0;
  const swatches = { Burgundy:'#6f1d32', Black:'#171717', Champagne:'#c9b18e', Cream:'#eee5d8', Olive:'#687052', Chocolate:'#5b4035', Ivory:'#f3eee4', Stone:'#b6a999', Wine:'#69263a', Oatmeal:'#c7bba8', Grey:'#888888', Tan:'#ae7d50', 'Washed Blue':'#7997b3', 'Dark Indigo':'#28364a', 'Blue Stripe':'#a9c0cd', White:'#f7f7f5', Tortoise:'#7b5135', Natural:'#d9c7a9', Sky:'#a4c4dc' };
  function showImage(index) {
    const images = currentProduct?.images || [];
    const mediaCount = images.length + (currentProduct?.video ? 1 : 0);
    if (!mediaCount) return;
    activeImage = (index + mediaCount) % mediaCount;
    const mainWrap = document.querySelector('.gallery-main');
    if (activeImage < images.length) {
      mainWrap.innerHTML = `<img id="product-main-image" src="${images[activeImage]}" alt="${currentProduct.name}" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1000&q=80'"><div class="gallery-controls"><button type="button" id="gallery-prev" aria-label="Previous image"><i class="fa-solid fa-chevron-left"></i></button><button type="button" id="gallery-next" aria-label="Next image"><i class="fa-solid fa-chevron-right"></i></button></div>`;
    } else {
      mainWrap.innerHTML = `<video class="product-video" src="${currentProduct.video}" controls playsinline preload="metadata" aria-label="${currentProduct.name} video"></video><div class="gallery-controls"><button type="button" id="gallery-prev" aria-label="Previous image"><i class="fa-solid fa-chevron-left"></i></button><button type="button" id="gallery-next" aria-label="Next image"><i class="fa-solid fa-chevron-right"></i></button></div>`;
    }
    document.querySelectorAll('.gallery-thumbs button').forEach((button,i) => button.classList.toggle('active',i===activeImage));
    $('gallery-prev')?.addEventListener('click',()=>showImage(activeImage-1));
    $('gallery-next')?.addEventListener('click',()=>showImage(activeImage+1));
  }
  function render() {
    const id = new URLSearchParams(location.search).get('id');
    currentProduct = window.SHOPSEY?.getProduct(id) || window.SHOPSEY?.getProducts()?.[0];
    if (!currentProduct) return;
    document.title = `${currentProduct.name} | SHOP SEY`;
    $('breadcrumb-product').textContent = currentProduct.name;
    selectedSize = currentProduct.sizes?.[0] || 'One size';
    selectedColour = currentProduct.colours?.[0] || '';
    const status = currentProduct.availability === 'china' ? 'China order' : currentProduct.availability === 'handmade' ? 'Custom made' : 'Readily available';
    const infoIcon = currentProduct.availability === 'china' ? 'fa-globe' : currentProduct.availability === 'handmade' ? 'fa-scissors' : 'fa-box-open';
    const imageList = currentProduct.images || [];
    $('product-detail').innerHTML = `
      <div class="product-gallery"><div class="gallery-main"><img id="product-main-image" src="${imageList[0]}" alt="${currentProduct.name}" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1000&q=80'"><div class="gallery-controls"><button type="button" id="gallery-prev" aria-label="Previous image"><i class="fa-solid fa-chevron-left"></i></button><button type="button" id="gallery-next" aria-label="Next image"><i class="fa-solid fa-chevron-right"></i></button></div></div><div class="gallery-thumbs">${imageList.map((src,i)=>`<button type="button" class="${i===0?'active':''}" data-gallery-index="${i}" aria-label="View product image ${i+1}"><img src="${src}" alt=""></button>`).join('')}${currentProduct.video?`<button type="button" data-gallery-index="${imageList.length}" aria-label="View product video" class="video-thumb"><i class="fa-solid fa-play"></i><span>Video</span></button>`:''}</div></div>
      <div class="product-info"><span class="product-category">${currentProduct.category}</span><h1>${currentProduct.name}</h1><div class="product-rating"><span>${currentProduct.reviews ? `${currentProduct.rating || 'New'} / 5` : 'New arrival'}</span><span>·</span><span>${currentProduct.reviews || 0} customer reviews</span></div><p class="product-price">${currentProduct.oldPrice?`<s>${window.SHOPSEY.money(currentProduct.oldPrice)}</s> `:''}${window.SHOPSEY.money(currentProduct.price)}</p><p class="price-note">Price excludes delivery.</p><p class="product-description">${currentProduct.description || ''}</p>
      <div class="product-option"><div class="option-heading"><span>Size</span><button class="size-guide-trigger" id="size-guide-trigger">Size guide</button></div><div class="size-options">${(currentProduct.sizes || ['One size']).map((size,i)=>`<button type="button" data-size-option="${size}" class="${i===0?'active':''}">${size}</button>`).join('')}</div></div>
      ${currentProduct.colours?.length ? `<div class="product-option"><div class="option-heading"><span>Colour</span><span id="selected-colour-label">${selectedColour}</span></div><div class="colour-options">${currentProduct.colours.map((colour,i)=>`<button type="button" data-colour-option="${colour}" class="${i===0?'active':''}" aria-label="${colour}"><span style="--swatch:${swatches[colour] || '#b4aaa0'}"></span></button>`).join('')}</div></div>` : ''}
      <div class="product-stock"><i class="fa-solid ${infoIcon}"></i><div><strong>${status}</strong><p>${currentProduct.delivery || ''}</p></div></div>
      <div class="product-buy-row"><div class="product-quantity"><button type="button" id="quantity-down" aria-label="Reduce quantity">−</button><span id="product-quantity">1</span><button type="button" id="quantity-up" aria-label="Increase quantity">+</button></div><button type="button" class="button button-dark product-add" id="product-add">Add to bag</button></div>
      <div class="product-links"><button type="button" id="product-wishlist"><i class="fa-regular fa-heart"></i> Save to wishlist</button><a href="https://wa.me/233249001690" target="_blank" rel="noreferrer"><i class="fa-brands fa-whatsapp"></i> Ask about this piece</a></div>
      <div class="product-policies"><div class="policy-row"><i class="fa-solid fa-truck"></i><span>Delivery is selected at checkout and charged separately</span></div><div class="policy-row"><i class="fa-solid fa-rotate-left"></i><span>Wrong-order complaints must be made within 48 hours of delivery</span></div><div class="policy-row"><i class="fa-solid fa-lock"></i><span>Full payment is required for every order</span></div></div></div>`;
    $('tab-details').innerHTML = `<h3>Product details</h3><p>${currentProduct.description || ''}</p><p><strong>Availability:</strong> ${status}. ${currentProduct.delivery || ''} Product prices exclude delivery.</p><p><strong>Payment:</strong> Full payment is required at checkout.</p>`;
    $('product-reviews').innerHTML = `<div class="review-summary"><div class="review-score">${currentProduct.rating || 'New'}</div><div><strong>Customer feedback</strong><p>${currentProduct.reviews || 0} reviews for this piece</p></div></div><div class="review-item"><h4>Beautiful finishing</h4><p>A lovely piece and just as pictured. Easy to style.</p><span class="review-name">SHOP SEY customer</span></div><div class="review-item"><h4>Great fit</h4><p>The size guide was helpful and the piece arrived in good condition.</p><span class="review-name">SHOP SEY customer</span></div><p>Customer reviews shown here are sample content for the design preview. Connect a verified review service before publishing.</p>`;
    const related = window.SHOPSEY.getProducts().filter(p => p.id !== currentProduct.id && p.category === currentProduct.category).slice(0,4);
    $('related-products').innerHTML = (related.length ? related : window.SHOPSEY.getProducts().filter(p=>p.id!==currentProduct.id).slice(0,4)).map(window.SHOPSEY.cardMarkup).join('');

    $('gallery-prev').addEventListener('click',()=>showImage(activeImage-1));
    $('gallery-next').addEventListener('click',()=>showImage(activeImage+1));
    document.querySelectorAll('[data-gallery-index]').forEach(button=>button.addEventListener('click',()=>showImage(Number(button.dataset.galleryIndex))));
    document.querySelectorAll('[data-size-option]').forEach(button=>button.addEventListener('click',()=>{selectedSize=button.dataset.sizeOption;document.querySelectorAll('[data-size-option]').forEach(item=>item.classList.toggle('active',item===button));}));
    document.querySelectorAll('[data-colour-option]').forEach(button=>button.addEventListener('click',()=>{selectedColour=button.dataset.colourOption;document.querySelectorAll('[data-colour-option]').forEach(item=>item.classList.toggle('active',item===button));$('selected-colour-label').textContent=selectedColour;}));
    $('quantity-down').addEventListener('click',()=>{quantity=Math.max(1,quantity-1);$('product-quantity').textContent=quantity;});
    $('quantity-up').addEventListener('click',()=>{quantity=Math.min(20,quantity+1);$('product-quantity').textContent=quantity;});
    $('product-add').addEventListener('click',()=>window.SHOPSEY.addToCart(currentProduct.id,selectedSize,selectedColour,quantity));
    $('product-wishlist').addEventListener('click',()=>{window.SHOPSEY.toggleWishlist(currentProduct.id);const saved=window.SHOPSEY.getWishlist().includes(currentProduct.id);$('product-wishlist').innerHTML=`<i class="${saved?'fa-solid':'fa-regular'} fa-heart"></i> ${saved?'Saved to wishlist':'Save to wishlist'}`;});
    $('size-guide-trigger').addEventListener('click',()=>{document.querySelector('[data-tab="size"]').click();document.querySelector('.product-extra').scrollIntoView({behavior:'smooth'});});
    const isSaved=window.SHOPSEY.getWishlist().includes(currentProduct.id);$('product-wishlist').innerHTML=`<i class="${isSaved?'fa-solid':'fa-regular'} fa-heart"></i> ${isSaved?'Saved to wishlist':'Save to wishlist'}`;
  }
  document.addEventListener('DOMContentLoaded',()=>{
    render();
    document.querySelectorAll('[data-tab]').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('[data-tab]').forEach(tab=>tab.classList.toggle('active',tab===button));document.querySelectorAll('.tab-panel').forEach(panel=>{const active=panel.id===`tab-${button.dataset.tab}`;panel.hidden=!active;panel.classList.toggle('active',active);});}));
  });
})();
