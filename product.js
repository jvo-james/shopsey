(() => {
  const $ = id => document.getElementById(id);
  const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const imageUrl = value => typeof value === 'string' ? value : (value?.url || value?.src || '');
  let currentProduct = null;
  let selectedSize = '';
  let selectedColour = '';
  let quantity = 1;
  let activeImage = 0;
  let reviewRows = [];
  const swatches = { Burgundy:'#6f1d32', Black:'#171717', Champagne:'#c9b18e', Cream:'#eee5d8', Olive:'#687052', Chocolate:'#5b4035', Ivory:'#f3eee4', Stone:'#b6a999', Wine:'#69263a', Oatmeal:'#c7bba8', Grey:'#888888', Tan:'#ae7d50', 'Washed Blue':'#7997b3', 'Dark Indigo':'#28364a', 'Blue Stripe':'#a9c0cd', White:'#f7f7f5', Tortoise:'#7b5135', Natural:'#d9c7a9', Sky:'#a4c4dc', Gold:'#c5a46d', Blue:'#7997b3', Purple:'#8b5cf6', Red:'#9e2932', Brown:'#6b4935', Silver:'#bfc3c7' };

  function variantsFor(product) {
    return Array.isArray(product?.variants) && product.variants.length
      ? [...product.variants].sort((a,b) => Number(Boolean(b.storefront)) - Number(Boolean(a.storefront)))
      : (product?.colours || []).map((name, index) => ({ name, hex: swatches[name] || '#b4aaa0', images: index === 0 ? (product.images || []) : [], sizes: (product.sizes || ['One size']).map((size, sizeIndex) => ({ size, stock: index === 0 && sizeIndex === 0 ? Number(product.stock || 0) : 0, reservedStock: index === 0 && sizeIndex === 0 ? Number(product.reservedStock || 0) : 0 })) }));
  }
  function selectedVariant() {
    const list = variantsFor(currentProduct);
    return list.find(v => String(v.name).toLowerCase() === String(selectedColour).toLowerCase()) || list[0] || null;
  }
  function activeImages() {
    const variantImages = (selectedVariant()?.images || []).map(imageUrl).filter(Boolean);
    return variantImages.length ? variantImages : (currentProduct?.images || []).map(imageUrl).filter(Boolean);
  }
  function extractVideoUrl(item) {
    if (typeof item === 'string') return item.trim();
    if (!item || typeof item !== 'object') return '';
    return String(item.url || item.src || item.publicUrl || item.downloadURL || item.downloadUrl || item.videoUrl || item.fileUrl || '').trim();
  }
  function activeVideos() {
    const videos = Array.isArray(currentProduct?.videos)
      ? currentProduct.videos.map(extractVideoUrl).filter(Boolean)
      : [];
    if (videos.length) return [...new Set(videos)];
    const legacy = extractVideoUrl(currentProduct?.video || currentProduct?.videoUrl || '');
    return legacy ? [legacy] : [];
  }
  function videoMimeType(src) {
    let pathname = String(src || '').split('?')[0].split('#')[0].toLowerCase();
    try { pathname = new URL(src, window.location.href).pathname.toLowerCase(); } catch {}
    if (pathname.endsWith('.mp4') || pathname.endsWith('.m4v')) return 'video/mp4';
    if (pathname.endsWith('.webm')) return 'video/webm';
    if (pathname.endsWith('.mov')) return 'video/quicktime';
    return '';
  }
  function bindVideoPlayer(mainWrap) {
    const video = mainWrap?.querySelector('.product-video');
    if (!video) return;
    const errorNotice = mainWrap.querySelector('.product-video-error');
    video.addEventListener('error', () => {
      if (errorNotice) errorNotice.hidden = false;
      console.warn('[SHOP SEY] Product video could not be played:', video.currentSrc || video.querySelector('source')?.src, video.error?.code || 'unknown media error');
    }, { once: true });
    video.addEventListener('canplay', () => { if (errorNotice) errorNotice.hidden = true; }, { once: true });
    // Calling load after insertion helps mobile browsers initialise the native player
    // after the gallery has replaced its previous image/video element.
    try { video.load(); } catch {}
  }
  function activeMedia() {
    return [
      ...activeImages().map(src => ({ type: 'image', src })),
      ...activeVideos().map((src, index) => ({ type: 'video', src, index }))
    ];
  }
  function selectedSizeRecord() {
    const row = (selectedVariant()?.sizes || []).find(item => String(typeof item === 'string' ? item : item.size).toLowerCase() === String(selectedSize).toLowerCase());
    return typeof row === 'string' ? { size: row, stock: 0, reservedStock: 0 } : row || null;
  }
  function availableStock() {
    if (!currentProduct || currentProduct.availability !== 'ready') return Infinity;
    if (currentProduct.outOfStock) return 0;
    const row = selectedSizeRecord();
    if (Array.isArray(currentProduct.variants) && currentProduct.variants.length) return Math.max(0, Number(row?.stock || 0) - Number(row?.reservedStock || 0));
    return Math.max(0, Number(currentProduct.stock || 0) - Number(currentProduct.reservedStock || 0));
  }
  function entireProductSoldOut() {
    if (!currentProduct || currentProduct.availability !== 'ready') return false;
    if (currentProduct.outOfStock) return true;
    if (Array.isArray(currentProduct.variants) && currentProduct.variants.length) {
      const rows = currentProduct.variants.flatMap(variant => variant.sizes || []);
      return !rows.length || rows.every(row => Number(typeof row === 'string' ? 0 : row.stock || 0) - Number(typeof row === 'string' ? 0 : row.reservedStock || 0) <= 0);
    }
    return Number(currentProduct.stock || 0) - Number(currentProduct.reservedStock || 0) <= 0;
  }
  function stockText() {
    if (currentProduct.availability === 'china') return 'China order · full payment required';
    if (currentProduct.availability === 'handmade') return 'Custom made · 5–7 working days';
    if (entireProductSoldOut()) return 'This piece has sold out for now.';
    const count = availableStock();
    return count <= 0 ? 'This size or colour is currently unavailable.' : `${count} ${count === 1 ? 'piece' : 'pieces'} available`;
  }
  function updateBuyControls() {
    const stock = availableStock();
    const readyStock = currentProduct?.availability === 'ready';
    const minimum = Math.max(1, Number(currentProduct?.retailMOQ || 1));
    const unavailable = readyStock && (stock <= 0 || stock < minimum);
    const soldOut = readyStock && entireProductSoldOut();
    const add = $('product-add');
    if (add) {
      add.disabled = unavailable;
      add.setAttribute('aria-disabled', String(unavailable));
      add.textContent = soldOut ? 'Sold out' : unavailable ? 'Unavailable in this option' : 'Add to cart';
    }
    const down = $('quantity-down');
    const up = $('quantity-up');
    const retailMOQ = Math.max(1, Number(currentProduct?.retailMOQ || 1));
    const step = currentProduct?.retailSetOnly ? retailMOQ : 1;
    if (down) down.disabled = unavailable || quantity <= retailMOQ;
    if (up) up.disabled = unavailable || (Number.isFinite(stock) && quantity + step > stock);
    if ($('product-quantity')) $('product-quantity').textContent = String(quantity);
    const status = $('product-stock-text');
    if (status) status.textContent = stockText();
    const row = document.querySelector('.product-buy-row');
    if (row) row.classList.toggle('is-sold-out', soldOut || unavailable);
    const panel = $('product-sold-out-panel');
    if (panel) {
      const show = soldOut || unavailable;
      panel.hidden = !show;
      panel.classList.toggle('is-entire-product-sold-out', soldOut);
      panel.innerHTML = soldOut
        ? `<span class="sold-out-panel-mark"><i class="fa-solid fa-heart"></i></span><div><strong>This one has sold out.</strong><p>It isn't available to order right now. Save it to your wishlist or ask SHOP SEY if another delivery is expected.</p><a href="https://wa.me/233249001690?text=${encodeURIComponent(`Hello SHOP SEY, will ${currentProduct?.name || 'this item'} be restocked?`)}" target="_blank" rel="noreferrer">Ask about a restock <i class="fa-solid fa-arrow-up-right-from-square"></i></a></div>`
        : `<span class="sold-out-panel-mark"><i class="fa-solid fa-circle-info"></i></span><div><strong>This option is unavailable.</strong><p>Choose another colour or size to see what is currently available.</p></div>`;
    }
  }
  function galleryFrameMarkup(media, index) {
    const selected = media[index];
    if (!selected) return '<div class="product-image-empty">Product photographs will be added shortly.</div>';
    const content = selected.type === 'video'
      ? `<video class="product-video gallery-frame-media" controls="controls" playsinline webkit-playsinline preload="metadata" aria-label="${safe(currentProduct.name)} video"><source src="${safe(selected.src)}"${videoMimeType(selected.src) ? ` type="${videoMimeType(selected.src)}"` : ''}>Your browser does not support embedded product videos. <a href="${safe(selected.src)}" target="_blank" rel="noopener noreferrer">Open the video</a>.</video><div class="product-video-error" role="alert" hidden><strong>This video couldn't be played here.</strong><a href="${safe(selected.src)}" target="_blank" rel="noopener noreferrer">Open video in a new tab</a></div>`
      : `<img class="gallery-frame-media" id="product-main-image" src="${safe(selected.src)}" alt="${safe(currentProduct.name)}" draggable="false">`;
    const controls = media.length > 1 ? `<div class="gallery-controls"><button type="button" id="gallery-prev" aria-label="Previous product photo"><i class="fa-solid fa-chevron-left"></i></button><button type="button" id="gallery-next" aria-label="Next product photo"><i class="fa-solid fa-chevron-right"></i></button></div><span class="gallery-image-count" aria-live="polite">${index + 1} <i>/</i> ${media.length}</span>` : '';
    return `${content}${controls}`;
  }
  function bindGalleryControls() {
    $('gallery-prev')?.addEventListener('click', () => showImage(activeImage - 1));
    $('gallery-next')?.addEventListener('click', () => showImage(activeImage + 1));
  }
  function showImage(index) {
    const media = activeMedia();
    if (!media.length) return;
    activeImage = (index + media.length) % media.length;
    const mainWrap = document.querySelector('.gallery-main');
    if (!mainWrap) return;
    mainWrap.innerHTML = galleryFrameMarkup(media, activeImage);
    mainWrap.dataset.slideIndex = String(activeImage);
    mainWrap.dataset.mediaType = media[activeImage]?.type || 'image';
    bindGalleryControls();
    bindVideoPlayer(mainWrap);
    const progressFill = document.querySelector('.gallery-progress-fill');
    if (progressFill) progressFill.style.width = `${((activeImage + 1) / media.length) * 100}%`;
    const progress = document.querySelector('.gallery-progress');
    if (progress) progress.setAttribute('aria-label', `Product photo ${activeImage + 1} of ${media.length}`);
  }
  function renderGallery() {
    const media = activeMedia();
    activeImage = 0;
    const gallery = document.querySelector('.product-gallery');
    if (!gallery) return;
    const progress = media.length > 1
      ? `<div class="gallery-progress" aria-label="Product photo ${1} of ${media.length}"><span class="gallery-progress-fill" style="--gallery-progress:${100 / media.length}%"></span></div>`
      : '';
    gallery.innerHTML = `<div class="gallery-main" data-slide-index="0" data-media-type="${media[0]?.type || 'image'}">${galleryFrameMarkup(media, 0)}</div>${progress}`;
    bindGalleryControls();
    const initialMain = gallery.querySelector('.gallery-main');
    bindVideoPlayer(initialMain);
    const main = gallery.querySelector('.gallery-main');
    if (main && media.length > 1) {
      let touchStartX = 0;
      let touchStartY = 0;
      let touchStartedOnPlayer = false;
      main.addEventListener('touchstart', event => {
        const touch = event.changedTouches?.[0];
        touchStartedOnPlayer = Boolean(event.target.closest?.('video, .product-video-error, button, input, select, textarea, a'));
        if (!touch || touchStartedOnPlayer) return;
        touchStartX = touch.clientX;
        touchStartY = touch.clientY;
      }, { passive: true });
      main.addEventListener('touchend', event => {
        const touch = event.changedTouches?.[0];
        if (!touch || touchStartedOnPlayer) { touchStartedOnPlayer = false; return; }
        const deltaX = touch.clientX - touchStartX;
        const deltaY = touch.clientY - touchStartY;
        if (Math.abs(deltaX) > 42 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) showImage(activeImage + (deltaX < 0 ? 1 : -1));
      }, { passive: true });
    }
  }
  function optionTypeOf(item) {
    return item?.optionType === 'multicolor' || item?.isColorSet || item?.colorSetId || item?.breakdown || (Array.isArray(item?.setColors) && item.setColors.length) ? 'multicolor' : 'single';
  }
  function optionLabelOf(item, index = 0) {
    if (item?.displayName) return item.displayName;
    if (optionTypeOf(item) === 'multicolor') return `Multicolour ${index + 1}`;
    return item?.name || `Colour ${index + 1}`;
  }
  function optionSwatchHex(item) {
    const raw = String(item?.hex || '').trim();
    if (/^#[0-9a-f]{3,8}$/i.test(raw)) return raw;
    return swatches[item?.displayName] || swatches[item?.name] || '#b8aaa2';
  }
  function optionIsSoldOut(item) {
    if (!currentProduct || currentProduct.availability !== 'ready') return false;
    if (currentProduct.outOfStock) return true;
    const rows = Array.isArray(item?.sizes) ? item.sizes : [];
    return rows.length > 0 && rows.every(row => typeof row === 'string' || Number(row.stock || 0) - Number(row.reservedStock || 0) <= 0);
  }
  function renderOptionControls() {
    const variants = variantsFor(currentProduct);
    const variant = selectedVariant();
    const hasSavedVariants = Array.isArray(currentProduct.variants) && currentProduct.variants.length > 0;
    const rawSizes = (variant?.sizes?.length ? variant.sizes : currentProduct.sizes || ['One size']).map(item => typeof item === 'string'
      ? { size: item, stock: hasSavedVariants ? 0 : Number(currentProduct.stock || 0), reservedStock: hasSavedVariants ? 0 : Number(currentProduct.reservedStock || 0) }
      : item);
    const usableSizes = rawSizes.length ? rawSizes : [{ size: 'One size', stock: Number(currentProduct.stock || 0) }];
    const isSizeAvailable = item => currentProduct.availability !== 'ready' || (!currentProduct.outOfStock && Number(item.stock || 0) - Number(item.reservedStock || 0) > 0);
    if (!usableSizes.some(item => String(item.size) === String(selectedSize))) selectedSize = usableSizes[0].size;
    if (currentProduct.availability === 'ready' && !usableSizes.some(item => String(item.size) === String(selectedSize) && isSizeAvailable(item))) {
      selectedSize = (usableSizes.find(isSizeAvailable) || usableSizes[0]).size;
    }
    const sizeNote = value => {
      const match = String(value || '').match(/^Free\s*\(\s*(\d+)\s*-\s*(\d+)\s*\)$/i);
      return match ? `Stretch fit designed to comfortably fit UK sizes ${match[1]} to ${match[2]}.` : '';
    };
    const hasMulticolor = variants.some(item => optionTypeOf(item) === 'multicolor');
    const hasSingleColours = variants.some(item => optionTypeOf(item) === 'single');
    const optionHeading = hasMulticolor && hasSingleColours ? 'Choose a colour or set' : hasMulticolor ? 'Choose your multicolour set' : 'Choose a colour';
    const optionCards = variants.map((item, index) => {
      const active = String(item.name).toLowerCase() === String(selectedColour).toLowerCase();
      const optionLabel = optionLabelOf(item, index);
      const photos = (item.images || []).map(imageUrl).filter(Boolean);
      const thumb = photos[Math.max(0, Number(item.thumbnailIndex || 0))] || photos[0] || '';
      const unavailable = optionIsSoldOut(item);
      const multi = optionTypeOf(item) === 'multicolor';
      const fallbackStyle = multi ? '' : `style="--option-colour:${safe(optionSwatchHex(item))}"`;
      const visual = thumb
        ? `<img src="${safe(thumb)}" alt="${safe(optionLabel)}" loading="lazy" decoding="async">`
        : `<span class="product-variant-thumb-fallback" ${fallbackStyle}>${multi ? '<i class="fa-solid fa-images" aria-hidden="true"></i>' : ''}</span>`;
      return `<button type="button" data-colour-option="${safe(item.name)}" class="product-variant-thumb-choice ${active ? 'active' : ''} ${multi ? 'is-multicolor' : 'is-single'} ${unavailable ? 'is-sold-out' : ''}" aria-label="Choose ${safe(optionLabel)}${unavailable ? ', sold out' : ''}" aria-pressed="${active}"><span class="product-variant-thumb-image">${visual}${multi ? '<em>SET</em>' : ''}</span><span class="product-variant-thumb-name">${safe(optionLabel)}</span>${unavailable ? '<small class="product-option-sold-out">Sold out</small>' : ''}</button>`;
    }).join('');
    const sizes = usableSizes.map(item => {
      const soldOut = !isSizeAvailable(item);
      const label = safe(item.size);
      return `<button type="button" data-size-option="${label}" class="${String(item.size) === String(selectedSize) ? 'active' : ''} ${soldOut ? 'is-size-sold-out' : ''}" ${soldOut ? 'data-unavailable-size="true" disabled aria-disabled="true" title="Sold out" aria-label="${label}, sold out"' : `aria-label="${label}"`}><span class="size-option-label">${label}</span>${soldOut ? '<small class="size-option-sold-out">Sold out</small>' : ''}</button>`;
    }).join('');
    const deal = (window.SHOPSEY_DEALS || []).find(item => item.id === currentProduct.dealId);
    const colourMarkup = variants.length ? `<section class="product-option product-colour-option"><div class="product-option-heading"><div><span class="product-option-kicker">${safe(optionHeading)}</span><strong id="selected-colour-label">${safe(optionLabelOf(variant, variants.indexOf(variant)))}</strong></div><span class="product-option-count">${variants.length} ${variants.length === 1 ? 'option' : 'options'}</span></div><div class="product-variant-picker">${optionCards}</div>${hasMulticolor ? `<div class="multicolor-explainer"><i class="fa-solid fa-circle-info" aria-hidden="true"></i><p><strong>How multicolour works</strong> Each thumbnail is one complete colour combination. Choose the set you want and we'll send the full set shown in its photos. The colours in a set cannot be selected or purchased separately.</p></div>` : '<p class="variant-choice-helper">Choose a colour to see its photos and available sizes.</p>'}</section>` : '';
    const sizeMarkup = `<section class="product-option product-size-option"><div class="product-option-heading"><div><span class="product-option-kicker">SIZE & FIT</span><strong>Choose your size</strong></div><button class="size-guide-trigger" id="size-guide-trigger" type="button">Size guide <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></button></div><div class="size-options">${sizes}</div><p class="size-fit-note" id="size-fit-note" ${sizeNote(selectedSize) ? '' : 'hidden'}>${safe(sizeNote(selectedSize))}</p></section>`;
    $('product-options').innerHTML = `${deal ? `<div class="product-detail-deal"><span><i class="fa-solid fa-tag"></i> Bundle offer</span><strong>${safe(deal.label)}</strong><small>Mix eligible pieces in the same offer to unlock the bundle price.</small></div>` : ''}${colourMarkup}${sizeMarkup}`;
    document.querySelectorAll('[data-size-option]').forEach(button => button.addEventListener('click', () => {
      if (button.disabled) return;
      selectedSize = button.dataset.sizeOption; quantity = Math.max(1, Number(currentProduct.retailMOQ || 1));
      document.querySelectorAll('[data-size-option]').forEach(item => item.classList.toggle('active', item === button));
      const note = $('size-fit-note');
      if (note) { note.textContent = sizeNote(selectedSize); note.hidden = !note.textContent; }
      updateBuyControls();
    }));
    document.querySelectorAll('[data-colour-option]').forEach(button => button.addEventListener('click', () => {
      selectedColour = button.dataset.colourOption; quantity = Math.max(1, Number(currentProduct.retailMOQ || 1)); activeImage = 0;
      const next = selectedVariant();
      const nextSizes = (next?.sizes || []).map(item => typeof item === 'string' ? item : item.size);
      const sameSize = (next?.sizes || []).find(item => String(typeof item === 'string' ? item : item.size).toLowerCase() === String(selectedSize).toLowerCase());
      const sameSizeAvailable = sameSize && (typeof sameSize === 'string' || currentProduct.availability !== 'ready' || (!currentProduct.outOfStock && Number(sameSize.stock || 0) - Number(sameSize.reservedStock || 0) > 0));
      if (nextSizes.length && !sameSizeAvailable) {
        const firstAvailable = (next.sizes || []).find(item => typeof item === 'string' ? currentProduct.availability !== 'ready' : currentProduct.availability !== 'ready' || (!currentProduct.outOfStock && Number(item.stock || 0) - Number(item.reservedStock || 0) > 0));
        selectedSize = firstAvailable ? (typeof firstAvailable === 'string' ? firstAvailable : firstAvailable.size) : nextSizes[0];
      }
      const params = new URLSearchParams(location.search);
      params.set('option', selectedColour);
      history.replaceState({}, '', `${location.pathname}?${params.toString()}${location.hash}`);
      renderGallery(); renderOptionControls(); updateBuyControls();
    }));
    $('size-guide-trigger')?.addEventListener('click', () => { document.querySelector('[data-tab="size"]')?.click(); document.querySelector('.product-extra')?.scrollIntoView({ behavior: 'smooth' }); });
  }

  function render(productRecord = null) {
    const id = new URLSearchParams(location.search).get('id');
    if (!id) { showNotFound('Choose a product from the shop to view its details.'); return; }
    currentProduct = productRecord || window.SHOPSEY?.getProduct(id) || null;
    if (!currentProduct || currentProduct.active === false) { showNotFound('This product is not available.'); return; }
    document.title = `${currentProduct.name} | SHOP SEY`;
    $('breadcrumb-product').textContent = currentProduct.name;
    const variants = variantsFor(currentProduct);
    const requestedOption = new URLSearchParams(location.search).get('option') || '';
    const requestedVariant = variants.find(item => String(item.name).toLowerCase() === requestedOption.toLowerCase() || String(item.displayName || '').toLowerCase() === requestedOption.toLowerCase());
    const initialVariant = requestedVariant || variants[0] || null;
    selectedColour = initialVariant?.name || currentProduct.colours?.[0] || '';
    const initialSizes = initialVariant?.sizes || currentProduct.sizes || [];
    const initialAvailableSize = currentProduct.availability === 'ready'
      ? initialSizes.find(item => typeof item !== 'string' && !currentProduct.outOfStock && Number(item.stock || 0) - Number(item.reservedStock || 0) > 0)
      : initialSizes[0];
    const firstInitialSize = initialAvailableSize || initialSizes[0];
    selectedSize = firstInitialSize?.size || firstInitialSize || currentProduct.sizes?.[0] || 'One size';
    quantity = Math.max(1, Number(currentProduct.retailMOQ || 1));
    if (currentProduct.retailSetOnly) quantity = Math.ceil(quantity / Math.max(1, Number(currentProduct.retailMOQ || 1))) * Math.max(1, Number(currentProduct.retailMOQ || 1));
    const status = currentProduct.availability === 'china' ? 'China order' : currentProduct.availability === 'handmade' ? 'Custom made' : entireProductSoldOut() ? 'Out of stock' : 'Readily available';
    const infoIcon = currentProduct.availability === 'china' ? 'fa-globe' : currentProduct.availability === 'handmade' ? 'fa-scissors' : entireProductSoldOut() ? 'fa-circle-exclamation' : 'fa-box-open';
    $('product-detail').innerHTML = `<div class="product-gallery"></div><div class="product-info"><span class="product-category">${safe(currentProduct.category)}</span><h1>${safe(currentProduct.name)}</h1><p class="product-price">${currentProduct.oldPrice ? `<s class="product-old-price">${window.SHOPSEY.money(currentProduct.oldPrice)}</s> ` : ''}<span class="product-current-price">${window.SHOPSEY.money(currentProduct.price)}</span></p><p class="price-note">Price per piece · Minimum retail order: ${Math.max(1, Number(currentProduct.retailMOQ || 1))} ${Number(currentProduct.retailMOQ || 1) === 1 ? 'piece' : 'pieces'}${currentProduct.retailSetOnly ? ' · Sold in complete sets only' : ''} · Delivery excluded.</p><p class="product-description">${safe(currentProduct.description || '')}</p><div id="product-options"></div><div class="product-stock"><i class="fa-solid ${infoIcon}"></i><div><strong>${status}</strong><p id="product-stock-text">${safe(currentProduct.delivery || '')}</p></div></div><div class="product-buy-row"><div class="product-quantity"><button type="button" id="quantity-down" aria-label="Reduce quantity">−</button><span id="product-quantity">1</span><button type="button" id="quantity-up" aria-label="Increase quantity">+</button></div><button type="button" class="button button-dark product-add" id="product-add">Add to cart</button></div><aside class="product-sold-out-panel" id="product-sold-out-panel" hidden aria-live="polite"></aside><div class="product-links"><button type="button" id="product-wishlist"><i class="fa-regular fa-heart"></i> Save to wishlist</button><a href="https://wa.me/233249001690" target="_blank" rel="noreferrer"><i class="fa-brands fa-whatsapp"></i> Ask about this piece</a></div><div class="product-policies"><div class="policy-row"><i class="fa-solid fa-truck"></i><span>Delivery is selected at checkout and charged separately</span></div><div class="policy-row"><i class="fa-solid fa-rotate-left"></i><span>Wrong-order complaints must be made within 48 hours of delivery</span></div><div class="policy-row"><i class="fa-solid fa-lock"></i><span>Full payment is required for every order</span></div></div></div>`;
    renderGallery(); renderOptionControls(); updateBuyControls();
    $('product-stock-text').textContent = `${stockText()}. ${currentProduct.delivery || ''}`;
    $('quantity-down').addEventListener('click', () => { const step = currentProduct.retailSetOnly ? Math.max(1, Number(currentProduct.retailMOQ || 1)) : 1; quantity = Math.max(Math.max(1, Number(currentProduct.retailMOQ || 1)), quantity - step); updateBuyControls(); });
    $('quantity-up').addEventListener('click', () => { const minimum = Math.max(1, Number(currentProduct.retailMOQ || 1)); const step = currentProduct.retailSetOnly ? minimum : 1; const stockLimit = Number.isFinite(availableStock()) ? Math.floor(availableStock()) : 5000; const maxAllowed = currentProduct.retailSetOnly ? Math.floor(stockLimit / step) * step : stockLimit; quantity = Math.min(5000, quantity + step, maxAllowed); updateBuyControls(); });
    $('product-add').addEventListener('click', () => {
      if (currentProduct.availability === 'ready' && availableStock() <= 0) return;
      window.SHOPSEY.addToCart(currentProduct.id, selectedSize, selectedColour, quantity);
    });
    $('product-wishlist').addEventListener('click', () => {
      window.SHOPSEY.toggleWishlist(currentProduct.id);
      const saved = window.SHOPSEY.getWishlist().includes(currentProduct.id);
      $('product-wishlist').innerHTML = `<i class="${saved ? 'fa-solid' : 'fa-regular'} fa-heart"></i> ${saved ? 'Saved to wishlist' : 'Save to wishlist'}`;
    });
    const saved = window.SHOPSEY.getWishlist().includes(currentProduct.id);
    $('product-wishlist').innerHTML = `<i class="${saved ? 'fa-solid' : 'fa-regular'} fa-heart"></i> ${saved ? 'Saved to wishlist' : 'Save to wishlist'}`;
    $('tab-details').innerHTML = `<h3>Product details</h3><p>${safe(currentProduct.description || '')}</p><p><strong>Availability:</strong> ${safe(status)}. ${safe(currentProduct.delivery || '')} Product prices exclude delivery.</p><p><strong>Payment:</strong> Full payment is required at checkout.</p>`;
    const related = window.SHOPSEY.getProducts().filter(p => p.id !== currentProduct.id && p.category === currentProduct.category && p.active !== false).slice(0, 4);
    $('related-products').innerHTML = (related.length ? related : window.SHOPSEY.getProducts().filter(p => p.id !== currentProduct.id && p.active !== false).slice(0, 4)).map(window.SHOPSEY.cardMarkup).join('');
    loadReviews();
  }
  function showNotFound(message) {
    const detail = $('product-detail');
    if (detail) detail.innerHTML = `<div class="product-loading-state"><p class="eyebrow">SHOP SEY</p><h1>Piece not found</h1><p>${safe(message)}</p><a href="shop.html" class="button button-dark">Back to the shop</a></div>`;
    if ($('related-products')) $('related-products').innerHTML = '';
  }
  function stars(count) { return `<span class="review-stars" aria-label="${Number(count)} out of 5 stars">${[1,2,3,4,5].map(i => `<i class="fa-${i <= Number(count) ? 'solid' : 'regular'} fa-star"></i>`).join('')}</span>`; }
  async function loadReviews() {
    const panel = $('tab-reviews'); if (!panel) return;
    panel.innerHTML = '<p class="reviews-loading">Loading customer reviews…</p>';
    try {
      const response = await fetch(`/.netlify/functions/product-reviews?productId=${encodeURIComponent(currentProduct.id)}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Reviews could not be loaded.');
      reviewRows = Array.isArray(result.reviews) ? result.reviews : [];
    } catch (error) { reviewRows = []; }
    const average = reviewRows.length ? reviewRows.reduce((sum, row) => sum + Number(row.stars || 0), 0) / reviewRows.length : 0;
    panel.innerHTML = `<div class="reviews-heading"><div><span class="reviews-average">${reviewRows.length ? average.toFixed(1) : '—'}</span><div>${stars(Math.round(average))}<small>${reviewRows.length} ${reviewRows.length === 1 ? 'review' : 'reviews'}</small></div></div><button class="button button-dark review-open-form" id="open-review-form">Write a review</button></div><div class="review-list">${reviewRows.length ? reviewRows.map(review => `<article class="review-item"><div class="review-item-top"><div>${stars(review.stars)}<h4>${safe(review.name)}</h4><small>${safe(review.location || 'SHOP SEY customer')}</small></div><time>${safe(review.createdAtLabel || '')}</time></div><p>${safe(review.feedback)}</p><span class="verified-review"><i class="fa-solid fa-circle-check"></i> Verified purchase</span></article>`).join('') : '<div class="reviews-empty"><h3>No reviews yet</h3><p>Purchased this piece? Be the first to share your experience.</p></div>'}</div><div class="review-form-wrap" id="review-form-wrap" hidden><div class="review-form-heading"><h3>Your experience matters</h3><p>Only customers who purchased this product can leave a review.</p></div><form id="product-review-form" class="product-review-form"><label>Your name<input name="name" autocomplete="name" required maxlength="90"></label><label>Email used at checkout<input name="email" type="email" autocomplete="email" required></label><label>Order number<input name="orderNumber" placeholder="SEY-0000001" required></label><label>Your location<input name="location" placeholder="e.g. East Legon, Accra" required maxlength="100"></label><div class="review-rating-field"><span class="review-rating-title">Your rating</span><div class="review-rating-picker" id="review-rating-picker" role="radiogroup" aria-label="Choose your rating"><button type="button" class="rating-star" data-rating="1" role="radio" aria-checked="false" aria-label="1 star"><i class="fa-regular fa-star" aria-hidden="true"></i></button><button type="button" class="rating-star" data-rating="2" role="radio" aria-checked="false" aria-label="2 stars"><i class="fa-regular fa-star" aria-hidden="true"></i></button><button type="button" class="rating-star" data-rating="3" role="radio" aria-checked="false" aria-label="3 stars"><i class="fa-regular fa-star" aria-hidden="true"></i></button><button type="button" class="rating-star" data-rating="4" role="radio" aria-checked="false" aria-label="4 stars"><i class="fa-regular fa-star" aria-hidden="true"></i></button><button type="button" class="rating-star" data-rating="5" role="radio" aria-checked="false" aria-label="5 stars"><i class="fa-regular fa-star" aria-hidden="true"></i></button></div><input type="hidden" name="stars" id="review-rating-value" value=""><span class="rating-caption" id="rating-caption" aria-live="polite">Tap a star to rate this piece</span></div><label class="review-feedback-field">Your review<textarea name="feedback" rows="5" maxlength="1500" required placeholder="Tell others what you thought about the piece…"></textarea></label><p class="review-form-feedback" id="review-form-feedback" role="status"></p><button type="submit" class="button button-dark">Submit review</button></form></div>`;
    $('open-review-form').addEventListener('click', () => { $('review-form-wrap').hidden = !$('review-form-wrap').hidden; if (!$('review-form-wrap').hidden) $('review-form-wrap').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    $('product-review-form').addEventListener('submit', submitReview);
    setupReviewRating();
  }
  function setupReviewRating() {
    const picker = $('review-rating-picker');
    const valueInput = $('review-rating-value');
    const caption = $('rating-caption');
    if (!picker || !valueInput) return;
    const captions = ['', 'Not for me', 'Could be better', 'It was okay', 'Really lovely', 'Absolutely loved it'];
    let selected = 0;
    $('product-review-form')?.addEventListener('reset', () => { selected = 0; valueInput.value = ''; setTimeout(() => paint(0), 0); });
    const paint = value => {
      picker.querySelectorAll('.rating-star').forEach(button => {
        const rating = Number(button.dataset.rating);
        const active = rating <= value;
        button.classList.toggle('is-filled', active);
        button.setAttribute('aria-checked', String(rating === selected));
        const icon = button.querySelector('i');
        if (icon) icon.className = `${active ? 'fa-solid' : 'fa-regular'} fa-star`;
      });
      if (caption) caption.textContent = captions[value] || 'Tap a star to rate this piece';
    };
    picker.querySelectorAll('.rating-star').forEach(button => {
      const rating = Number(button.dataset.rating);
      button.addEventListener('click', () => {
        selected = rating;
        valueInput.value = String(rating);
        paint(selected);
      });
      button.addEventListener('mouseenter', () => paint(rating));
      button.addEventListener('focus', () => paint(rating));
      button.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        const next = Math.min(5, Math.max(1, rating + (event.key === 'ArrowRight' ? 1 : -1)));
        picker.querySelector(`[data-rating="${next}"]`)?.focus();
      });
    });
    picker.addEventListener('mouseleave', () => paint(selected));
    picker.addEventListener('focusout', event => { if (!picker.contains(event.relatedTarget)) paint(selected); });
    paint(0);
  }
  async function submitReview(event) {
    event.preventDefault();
    const form = event.currentTarget; const button = form.querySelector('button[type="submit"]'); const feedback = $('review-form-feedback');
    const data = new FormData(form);
    const selectedStars = Number(data.get('stars') || 0);
    if (selectedStars < 1 || selectedStars > 5) { feedback.textContent = 'Please tap a star to choose your rating.'; return; }
    const payload = { productId: currentProduct.id, name: data.get('name'), email: data.get('email'), orderNumber: data.get('orderNumber'), location: data.get('location'), stars: selectedStars, feedback: data.get('feedback') };
    button.disabled = true; button.textContent = 'Checking purchase…'; feedback.textContent = '';
    try {
      const response = await fetch('/.netlify/functions/submit-review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Your review could not be submitted.');
      feedback.textContent = 'Thank you. Your verified review is now live on this product.';
      form.reset();
      const ratingInput = $('review-rating-value'); if (ratingInput) ratingInput.value = '';
      $('review-rating-picker')?.querySelectorAll('.rating-star').forEach(star => { star.classList.remove('is-filled'); star.setAttribute('aria-checked', 'false'); const icon = star.querySelector('i'); if (icon) icon.className = 'fa-regular fa-star'; });
      if ($('rating-caption')) $('rating-caption').textContent = 'Tap a star to rate this piece';
      button.textContent = 'Review submitted';
      await loadReviews();
      const formWrap = $('review-form-wrap'); if (formWrap) formWrap.hidden = false;
      const refreshedFeedback = $('review-form-feedback'); if (refreshedFeedback) refreshedFeedback.textContent = 'Thank you. Your verified review is now live on this product.';
    } catch (error) { feedback.textContent = error.message; button.disabled = false; button.textContent = 'Submit review'; }
  }
  function waitForResolvedCatalogue(timeoutMs = 20000) {
    if (window.SHOPSEY_CATALOG_READY) return Promise.resolve(true);
    const readyPromise = window.SHOPSEY_FIREBASE_READY;
    if (readyPromise) return new Promise(resolve => {
      let settled = false;
      const finish = value => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(Boolean(value));
      };
      const timer = setTimeout(() => finish(false), timeoutMs);
      Promise.resolve(readyPromise).then(
        () => finish(window.SHOPSEY_CATALOG_READY),
        () => finish(false)
      );
    });
    return new Promise(resolve => {
      let settled = false;
      const done = ok => {
        if (settled) return;
        settled = true;
        window.removeEventListener('shopsey-catalog-ready', onReady);
        clearTimeout(timer);
        resolve(Boolean(ok));
      };
      const onReady = () => done(true);
      const timer = setTimeout(() => done(false), timeoutMs);
      window.addEventListener('shopsey-catalog-ready', onReady, { once: true });
      if (window.SHOPSEY_CATALOG_READY) done(true);
    });
  }
  async function fetchExactProduct(id) {
    // The server has already filtered the catalogue according to the signed-in customer's role.
    // Do not bypass that access check with a direct browser Firestore read.
    return window.SHOPSEY?.getProduct(id) || null;
  }
  function registerResolvedProduct(product) {
    const rows = Array.isArray(window.SHOPSEY_PRODUCTS) ? window.SHOPSEY_PRODUCTS : [];
    const next = rows.filter(item => item.id !== product.id);
    next.push(product);
    window.SHOPSEY_PRODUCTS = next;
  }
  document.addEventListener('DOMContentLoaded', async () => {
    const detail = $('product-detail');
    if (detail) detail.innerHTML = '<div class="product-loading-state"><span class="product-loading-mark"></span><p>Loading this piece…</p></div>';
    $('breadcrumb-product').textContent = '';
    const id = new URLSearchParams(location.search).get('id');
    if (!id) { showNotFound('Choose a product from the shop to view its details.'); return; }
    const catalogueReady = await waitForResolvedCatalogue();
    if (!catalogueReady) {
      showNotFound('The product catalogue is taking longer than expected. Please refresh the page and try again.');
      return;
    }
    if (!window.SHOPSEY) { showNotFound('The shop catalogue could not be loaded. Please refresh the page.'); return; }
    try {
      // Fetch the exact Firestore document requested by the URL. This prevents a sample product
      // or the first product in the catalogue from flashing while the live product is resolving.
      const product = await fetchExactProduct(id);
      if (!product) { showNotFound('This product is not available. It may have been removed or is no longer listed.'); return; }
      registerResolvedProduct(product);
      render(product);
    } catch (error) {
      console.error('[SHOP SEY] Could not load the requested product:', error);
      showNotFound('We could not load this product right now. Please refresh the page and try again.');
      return;
    }
    document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => {
      document.querySelectorAll('[data-tab]').forEach(tab => tab.classList.toggle('active', tab === button));
      document.querySelectorAll('.tab-panel').forEach(panel => { const active = panel.id === `tab-${button.dataset.tab}`; panel.hidden = !active; panel.classList.toggle('active', active); });
    }));
  });
})();
