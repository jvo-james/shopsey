(() => {
  const CART_KEY = 'shopsey_cart_v1';
  const WISHLIST_KEY = 'shopsey_wishlist_v1';
  const ORDERS_KEY = 'shopsey_orders_v1';
  const OVERRIDES_KEY = 'shopsey_product_overrides_v1';
  const CUSTOM_KEY = 'shopsey_custom_products_v1';

  const readStore = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  };
  const writeStore = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const baseProducts = () => Array.isArray(window.SHOPSEY_PRODUCTS) ? window.SHOPSEY_PRODUCTS : [];
  const getProducts = () => {
    const overrides = readStore(OVERRIDES_KEY, {});
    const custom = readStore(CUSTOM_KEY, []);
    return [...baseProducts(), ...custom].map(product => ({ ...product, ...(overrides[product.id] || {}) }));
  };
  const getProduct = id => getProducts().find(product => product.id === id);
  const getCart = () => readStore(CART_KEY, []).filter(line => getProducts().some(product => product.id === line.id));
  const saveCart = cart => { writeStore(CART_KEY, cart); updateCartUI(); };
  const getWishlist = () => readStore(WISHLIST_KEY, []);
  const money = amount => `GH₵${Number(amount || 0).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[char]));
  const allDrawers = ['menu-drawer','cart-drawer','search-drawer'];

  function openSurface(id) {
    closeSurfaces(false);
    const target = document.getElementById(id);
    const backdrop = document.getElementById('drawer-backdrop');
    if (!target || !backdrop) return;
    target.classList.add('is-open');
    target.setAttribute('aria-hidden', 'false');
    backdrop.classList.add('is-active');
    document.body.classList.add('no-scroll');
    if (id === 'menu-drawer') document.getElementById('menu-toggle')?.setAttribute('aria-expanded','true');
    if (id === 'search-drawer') setTimeout(() => document.getElementById('site-search-input')?.focus(), 250);
  }
  function closeSurfaces(clearBody = true) {
    allDrawers.forEach(id => {
      const drawer = document.getElementById(id);
      drawer?.classList.remove('is-open');
      drawer?.setAttribute('aria-hidden', 'true');
    });
    document.getElementById('drawer-backdrop')?.classList.remove('is-active');
    document.getElementById('menu-toggle')?.setAttribute('aria-expanded','false');
    if (clearBody) document.body.classList.remove('no-scroll');
    else document.body.classList.remove('no-scroll');
  }
  function showModal(html) {
    const modal = document.getElementById('modal-backdrop');
    const content = document.getElementById('modal-content');
    if (!modal || !content) return;
    content.innerHTML = html;
    modal.classList.add('is-active');
    document.body.classList.add('no-scroll');
  }
  function closeModal() {
    document.getElementById('modal-backdrop')?.classList.remove('is-active');
    document.body.classList.remove('no-scroll');
  }

  function cardMarkup(product) {
    const image = product.images?.[0] || '';
    const availableUnits = Number(product.stock || 0) - Number(product.reservedStock || 0);
    const outOfStock = product.availability === 'ready' && availableUnits <= 0;
    const availability = outOfStock ? 'Out of stock' : product.availability === 'ready' ? 'Readily available' : product.availability === 'handmade' ? 'Custom made' : 'China order';
    const colour = product.colours?.length ? product.colours.slice(0,2).join(' / ') : '';
    const category = product.category || 'Clothing';
    const saved = getWishlist().includes(product.id);
    return `<article class="product-card home-editorial-card" data-product-id="${safe(product.id)}">
      <a class="product-card-image" href="product.html?id=${encodeURIComponent(product.id)}"><img loading="lazy" src="${safe(image)}" alt="${safe(product.name)}" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=900&q=80'"></a>
      <div class="product-card-info">
        <div class="home-card-kicker"><span>${safe(category)}</span><span class="home-card-availability ${outOfStock ? 'is-out-of-stock' : ''}"><i class="fa-${outOfStock ? 'solid fa-circle-exclamation' : 'regular fa-circle-check'}"></i>${availability}</span></div>
        <div class="home-card-mainline"><h3 class="product-card-name"><a href="product.html?id=${encodeURIComponent(product.id)}">${safe(product.name)}</a></h3><div class="product-card-price ${product.oldPrice ? 'is-sale' : ''}">${product.oldPrice ? `<s>${money(product.oldPrice)}</s>` : ''}<span class="product-card-current-price">${money(product.price)}</span></div></div>
        <div class="home-card-subline"><span>${colour ? safe(colour) : 'SHOP SEY collection'}</span><a href="product.html?id=${encodeURIComponent(product.id)}">View piece <i class="fa-solid fa-arrow-right"></i></a></div>
      </div>
    </article>`;
  }

  function updateBagCount() {
    const count = getCart().reduce((sum, line) => sum + Number(line.quantity || 0), 0);
    document.querySelectorAll('#bag-count').forEach(node => node.textContent = count);
    document.querySelectorAll('#drawer-bag-count').forEach(node => node.textContent = `(${count})`);
  }

  function renderCartDrawer() {
    const container = document.getElementById('cart-drawer-items');
    if (!container) return;
    const cart = getCart();
    if (!cart.length) {
      container.innerHTML = `<div class="cart-empty"><i class="fa-solid fa-bag-shopping"></i><h3>Your bag is empty</h3><p>Take a look through the latest pieces.</p><a class="button button-dark" href="shop.html">Explore the collection</a></div>`;
    } else {
      container.innerHTML = cart.map(line => {
        const product = getProduct(line.id);
        if (!product) return '';
        const outOfStock = product.availability === 'ready' && Number(product.stock || 0) - Number(product.reservedStock || 0) <= 0;
        return `<div class="cart-line"><img src="${safe(product.images?.[0] || '')}" alt="${safe(product.name)}"><div class="cart-line-info"><h3>${safe(product.name)}</h3><p>${safe(line.size || 'One size')}${line.colour ? ` · ${safe(line.colour)}` : ''}</p><p>${outOfStock ? 'Out of stock' : product.availability === 'china' ? 'China order · full payment' : product.availability === 'handmade' ? 'Custom made · full payment' : 'Readily available'}</p><div class="cart-line-actions"><div class="qty-control"><button data-cart-qty="${safe(line.id)}" data-change="-1" aria-label="Reduce quantity">−</button><span>${line.quantity}</span><button data-cart-qty="${safe(line.id)}" data-change="1" aria-label="Increase quantity">+</button></div><button class="remove-line" data-remove-line="${safe(line.id)}">Remove</button></div></div><div class="cart-line-price">${money(product.price * line.quantity)}</div></div>`;
      }).join('');
    }
    const subtotal = cart.reduce((sum, line) => sum + ((getProduct(line.id)?.price || 0) * line.quantity), 0);
    const subtotalNode = document.getElementById('drawer-subtotal');
    if (subtotalNode) subtotalNode.textContent = money(subtotal);
    const checkout = document.getElementById('drawer-checkout');
    if (checkout) { checkout.style.opacity = cart.length ? '1' : '.45'; checkout.setAttribute('aria-disabled', cart.length ? 'false' : 'true'); checkout.style.pointerEvents = cart.length ? 'auto' : 'none'; }
    updateBagCount();
  }

  function updateCartUI() { renderCartDrawer(); updateBagCount(); }

  function addToCart(id, size, colour, quantity = 1) {
    const product = getProduct(id);
    if (!product) return;
    const cart = getCart();
    if (product.availability === 'ready') {
      const alreadyInBag = cart.filter(line => line.id === id).reduce((sum, line) => sum + Number(line.quantity || 0), 0);
      const availableUnits = Math.max(0, Number(product.stock || 0) - Number(product.reservedStock || 0));
      if (alreadyInBag + Number(quantity || 1) > availableUnits) {
        showModal(`<p class="eyebrow">Stock update</p><h2>${safe(product.name)}</h2><p>There ${availableUnits === 1 ? 'is' : 'are'} only ${availableUnits} ${availableUnits === 1 ? 'piece' : 'pieces'} available right now. Please adjust the quantity before adding this item.</p><button type="button" class="button button-dark" data-close-stock-modal>Continue</button>`);
        document.querySelector('[data-close-stock-modal]')?.addEventListener('click', closeModal);
        return;
      }
    }
    const chinaItems = cart.map(line => getProduct(line.id)).filter(item => item?.availability === 'china');
    if (product.availability === 'china' && chinaItems.some(item => item.preorderWindow !== product.preorderWindow)) {
      showModal(`<p class="eyebrow">China order timing</p><h2>Separate arrival windows</h2><p>This item has a different estimated arrival window from the China orders already in your bag. Please place it as a separate order so the delivery timing stays clear.</p><a href="shop.html" class="button button-dark">Continue shopping</a>`);
      return;
    }
    const match = cart.find(line => line.id === id && line.size === size && line.colour === colour);
    if (match) match.quantity += quantity;
    else cart.push({ id, size: size || product.sizes?.[0] || 'One size', colour: colour || product.colours?.[0] || '', quantity });
    saveCart(cart);
    openSurface('cart-drawer');
  }

  function toggleWishlist(id) {
    const wishlist = getWishlist();
    const index = wishlist.indexOf(id);
    if (index > -1) wishlist.splice(index, 1); else wishlist.push(id);
    writeStore(WISHLIST_KEY, wishlist);
    document.querySelectorAll(`[data-wishlist="${CSS.escape(id)}"]`).forEach(button => {
      button.innerHTML = `<i class="${wishlist.includes(id) ? 'fa-solid' : 'fa-regular'} fa-heart"></i>`;
      button.setAttribute('aria-label', wishlist.includes(id) ? 'Remove from wishlist' : 'Add to wishlist');
    });
  }

  function searchMarkup(query) {
    const results = getProducts().filter(product => `${product.name} ${product.category} ${product.colours?.join(' ')}`.toLowerCase().includes(query.toLowerCase())).slice(0,5);
    const container = document.getElementById('search-results');
    if (!container) return;
    container.innerHTML = results.length ? results.map(product => `<a class="search-result" href="product.html?id=${encodeURIComponent(product.id)}"><img src="${safe(product.images?.[0] || '')}" alt=""><span><strong>${safe(product.name)}</strong><span>${money(product.price)}</span></span></a>`).join('') : (query ? '<p class="search-hint">No pieces found. Try another search.</p>' : '');
  }

  function setupHeader() {
    const header = document.getElementById('site-header');
    if (!header) return;
    const isHome = document.body.classList.contains('home-page');
    let previousY = window.scrollY;
    let ticking = false;
    if (!isHome) header.classList.add('is-scrolled');
    window.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const currentY = window.scrollY;
        if (isHome && currentY <= 24) {
          header.classList.remove('is-scrolled','is-hidden');
        } else {
          header.classList.add('is-scrolled');
          if (currentY > previousY + 3 && currentY > 105) header.classList.add('is-hidden');
          else if (currentY < previousY - 3) header.classList.remove('is-hidden');
        }
        previousY = currentY;
        ticking = false;
      });
    }, { passive:true });
  }
  function setupEvents() {
    document.getElementById('menu-toggle')?.addEventListener('click', () => {
      const drawer = document.getElementById('menu-drawer');
      if (drawer?.classList.contains('is-open')) closeSurfaces(); else openSurface('menu-drawer');
    });
    document.getElementById('cart-trigger')?.addEventListener('click', () => openSurface('cart-drawer'));
    document.getElementById('search-trigger')?.addEventListener('click', () => openSurface('search-drawer'));
    document.getElementById('drawer-backdrop')?.addEventListener('click', closeSurfaces);
    document.querySelectorAll('[data-close-drawers]').forEach(button => button.addEventListener('click', closeSurfaces));
    document.getElementById('site-search-form')?.addEventListener('submit', event => {
      event.preventDefault();
      const query = document.getElementById('site-search-input')?.value.trim() || '';
      if (query) window.location.href = `shop.html?q=${encodeURIComponent(query)}`;
    });
    document.getElementById('site-search-input')?.addEventListener('input', event => searchMarkup(event.target.value.trim()));
    document.getElementById('modal-close')?.addEventListener('click', closeModal);
    document.getElementById('modal-backdrop')?.addEventListener('click', event => { if (event.target.id === 'modal-backdrop') closeModal(); });
    document.getElementById('byline-trigger')?.addEventListener('click', () => showModal(`<p class="eyebrow">Website design & development</p><h2>JVO_WEB</h2><p>For website enquiries and project details, reach out through either of the contacts below.</p><div class="developer-details"><a href="https://www.snapchat.com/add/jvo_james" target="_blank" rel="noreferrer"><i class="fa-brands fa-snapchat"></i> Snapchat: jvo_james</a><a href="https://wa.me/233594121246" target="_blank" rel="noreferrer"><i class="fa-brands fa-whatsapp"></i> WhatsApp: 059 412 1246</a></div>`));
    document.addEventListener('click', event => {
      const addButton = event.target.closest('[data-quick-add]');
      if (addButton) addToCart(addButton.dataset.quickAdd, addButton.dataset.size, addButton.dataset.colour);
      const wishButton = event.target.closest('[data-wishlist]');
      if (wishButton) toggleWishlist(wishButton.dataset.wishlist);
      const qtyButton = event.target.closest('[data-cart-qty]');
      if (qtyButton) {
        const cart = getCart();
        const line = cart.find(item => item.id === qtyButton.dataset.cartQty);
        if (line) line.quantity += Number(qtyButton.dataset.change);
        saveCart(cart.filter(item => item.quantity > 0));
      }
      const removeButton = event.target.closest('[data-remove-line]');
      if (removeButton) saveCart(getCart().filter(item => item.id !== removeButton.dataset.removeLine));
    });
    document.querySelectorAll('.newsletter-form').forEach(form => form.addEventListener('submit', async event => {
      event.preventDefault();
      const feedback = document.getElementById('newsletter-feedback');
      const email = form.querySelector('input[type=email]')?.value.trim();
      if (!email) return;
      if (feedback) feedback.textContent = 'Adding your email…';
      try {
        const response = await fetch('/.netlify/functions/newsletter-subscribe', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ email }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Please try again.');
        if (feedback) feedback.textContent = 'Thank you. You are on the SHOP SEY mailing list.';
        form.reset();
      } catch (error) {
        if (feedback) feedback.textContent = error.message || 'We could not save your email just now. Please try again.';
      }
    }));
    document.addEventListener('keydown', event => { if (event.key === 'Escape') { closeSurfaces(); closeModal(); } });
  }

  function setupHomeArrivalsCarousel(container) {
    if (!container || container.dataset.carouselReady === 'true') return;
    container.dataset.carouselReady = 'true';
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer = null;
    let pauseUntil = 0;
    const isMobile = () => window.matchMedia('(max-width: 760px)').matches;
    const stop = () => { if (timer) window.clearInterval(timer); timer = null; };
    const start = () => {
      stop();
      if (!isMobile() || reducedMotion.matches || container.children.length < 2) return;
      timer = window.setInterval(() => {
        if (Date.now() < pauseUntil || document.visibilityState !== 'visible') return;
        const firstCard = container.querySelector('.product-card');
        if (!firstCard) return;
        const gap = parseFloat(getComputedStyle(container).columnGap || getComputedStyle(container).gap) || 16;
        const step = firstCard.getBoundingClientRect().width + gap;
        const atEnd = container.scrollLeft + container.clientWidth >= container.scrollWidth - step * .45;
        container.scrollTo({ left: atEnd ? 0 : container.scrollLeft + step, behavior: 'smooth' });
      }, 3200);
    };
    const pause = () => { pauseUntil = Date.now() + 5500; };
    container.addEventListener('touchstart', pause, { passive: true });
    container.addEventListener('pointerdown', pause);
    container.addEventListener('focusin', pause);
    container.addEventListener('mouseenter', pause);
    reducedMotion.addEventListener?.('change', start);
    window.addEventListener('resize', start, { passive: true });
    start();
  }

  function renderHomeProducts() {
    const all = getProducts();
    const container = document.getElementById('home-products');
    const featured = all.filter(product => product.featured).slice(0,6);
    if (container) container.innerHTML = (featured.length ? featured : all.slice(0,4)).map(cardMarkup).join('');
    const bestsellerContainer = document.getElementById('bestseller-products');
    if (bestsellerContainer) {
      const bestsellers = all.filter(product => product.bestseller).slice(0,4);
      bestsellerContainer.innerHTML = (bestsellers.length ? bestsellers : all.slice(4,8)).map(cardMarkup).join('');
    }
    if (container) setupHomeArrivalsCarousel(container);
  }

  document.addEventListener('DOMContentLoaded', () => {
    setupHeader(); setupEvents(); updateCartUI(); renderHomeProducts();
    document.querySelectorAll('#year').forEach(node => node.textContent = new Date().getFullYear());
  });

  window.SHOPSEY = { getProducts, getProduct, getCart, saveCart, getWishlist, money, cardMarkup, addToCart, toggleWishlist, renderHomeProducts, readStore, writeStore, ORDERS_KEY, OVERRIDES_KEY, CUSTOM_KEY };

  // Replace the local fallback cards as soon as the live Firebase catalogue arrives.
  window.addEventListener('shopsey-firebase-ready', () => {
    updateCartUI();
    renderHomeProducts();
  });
})();
