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
    const merged = [...baseProducts(), ...custom].map(product => ({ ...product, ...(overrides[product.id] || {}) }));
    const wholesaleAccess = window.SHOPSEY_CATALOG_WHOLESALE_ACCESS === true || window.SHOPSEY_CUSTOMER_DATA?.wholesaleApproved === true;
    return merged.filter(product => !(product.wholesaleOnly === true || product.category === 'Wholesale category') || wholesaleAccess);
  };
  const getProduct = id => getProducts().find(product => product.id === id);
  const getCart = () => readStore(CART_KEY, []).filter(line => getProducts().some(product => product.id === line.id));
  const saveCart = cart => { writeStore(CART_KEY, cart); updateCartUI(); window.dispatchEvent(new CustomEvent('shopsey-cart-changed', { detail: cart })); };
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
    const image = product.images?.[0] || window.SHOPSEY_IMAGES?.fallbackFashion || '';
    const firstVariant = product.variants?.find(v => v.storefront) || product.variants?.[0];
    const firstSizeRecord = firstVariant?.sizes?.[0];
    const firstSize = firstSizeRecord?.size || product.sizes?.[0] || 'One size';
    const firstColour = firstVariant?.name || product.colours?.[0] || '';
    const firstSizeAvailable = firstSizeRecord
      ? Number(firstSizeRecord.stock || 0) - Number(firstSizeRecord.reservedStock || 0)
      : Number(product.stock || 0) - Number(product.reservedStock || 0);
    const variantStockRows = (product.variants || []).flatMap(variant => variant.sizes || []);
    const totalAvailable = variantStockRows.length
      ? variantStockRows.reduce((sum, row) => sum + Math.max(0, Number(typeof row === 'string' ? 0 : row.stock || 0) - Number(typeof row === 'string' ? 0 : row.reservedStock || 0)), 0)
      : Number(product.stock || 0) - Number(product.reservedStock || 0);
    const fullProductSoldOut = product.availability === 'ready' && (product.outOfStock === true || totalAvailable <= 0);
    const quickAddUnavailable = product.availability === 'ready' && (fullProductSoldOut || firstSizeAvailable <= 0);
    const availability = fullProductSoldOut ? 'Out of stock' : product.availability === 'ready' ? 'Readily available' : product.availability === 'handmade' ? 'Custom made' : 'China order';
    const availabilityClass = availability === 'Out of stock' ? 'availability-out' : product.availability === 'ready' ? 'availability-ready' : product.availability === 'handmade' ? 'availability-custom' : 'availability-china';
    const saved = getWishlist().includes(product.id);
    return `<article class="product-card" data-product-id="${safe(product.id)}">
      <a class="product-card-image" href="product.html?id=${encodeURIComponent(product.id)}"><img loading="lazy" src="${safe(image)}" alt="${safe(product.name)}" onerror="this.onerror=null;this.src=window.SHOPSEY_IMAGES?.fallbackFashion||''"><span class="product-image-availability ${availabilityClass}">${availability}</span></a>
      <div class="product-card-info"><h3 class="product-card-name"><a href="product.html?id=${encodeURIComponent(product.id)}">${safe(product.name)}</a></h3><div class="product-card-price ${product.oldPrice ? 'is-sale' : ''}">${product.oldPrice ? `<s>${money(product.oldPrice)}</s>` : ''}<span class="product-card-current-price">${money(product.price)}</span></div><p class="product-card-meta">${safe(product.category)}${product.colours?.length ? ` · ${safe(product.colours.join(', '))}` : ''}</p>${window.SHOPSEY_TAXONOMY?.getDealTerms(product) ? `<p class="product-card-deal"><i class="fa-solid fa-tags"></i> ${window.SHOPSEY_TAXONOMY.getDealTerms(product).quantity} for ${money(window.SHOPSEY_TAXONOMY.getDealTerms(product).price)}</p>` : ''}<div class="product-card-bottom"><div class="product-card-actions"><button class="wishlist-button" data-wishlist="${safe(product.id)}" aria-label="${saved ? 'Remove from' : 'Add to'} wishlist"><i class="${saved ? 'fa-solid' : 'fa-regular'} fa-heart"></i></button><button class="quick-add" data-quick-add="${safe(product.id)}" data-size="${safe(firstSize)}" data-colour="${safe(firstColour)}" ${quickAddUnavailable ? 'disabled aria-disabled="true"' : ''}>${quickAddUnavailable ? 'Sold out' : 'Add to cart'}</button></div></div></div>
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
      container.innerHTML = `<div class="cart-empty"><i class="fa-solid fa-cart-shopping"></i><h3>Your cart is empty</h3><p>Take a look through the latest pieces.</p><a class="button button-dark" href="shop.html">Explore the collection</a></div>`;
    } else {
      const pricing = window.SHOPSEY_TAXONOMY?.calculateCartPricing(cart, getProduct) || { lineTotals: cart.map(line => (getProduct(line.id)?.price || 0) * line.quantity), subtotal: cart.reduce((sum, line) => sum + ((getProduct(line.id)?.price || 0) * line.quantity), 0) };
      container.innerHTML = cart.map((line, lineIndex) => {
        const product = getProduct(line.id);
        if (!product) return '';
        return `<div class="cart-line"><img src="${safe(product.images?.[0] || '')}" alt="${safe(product.name)}"><div class="cart-line-info"><h3>${safe(product.name)}</h3><p>${safe(line.size || 'One size')}${line.colour ? ` · ${safe(line.colour)}` : ''}</p><p>${product.availability === 'china' ? 'China order · full payment' : product.availability === 'handmade' ? 'Custom made · full payment' : 'Readily available'}</p><div class="cart-line-actions"><div class="qty-control"><button data-cart-qty="${safe(line.id)}" data-change="-1" aria-label="Reduce quantity">−</button><span>${line.quantity}</span><button data-cart-qty="${safe(line.id)}" data-change="1" aria-label="Increase quantity">+</button></div><button class="remove-line" data-remove-line="${safe(line.id)}">Remove</button></div></div><div class="cart-line-price">${money(pricing.lineTotals[lineIndex] ?? product.price * line.quantity)}</div></div>`;
      }).join('');
    }
    const subtotal = window.SHOPSEY_TAXONOMY?.calculateCartPricing(cart, getProduct).subtotal ?? cart.reduce((sum, line) => sum + ((getProduct(line.id)?.price || 0) * line.quantity), 0);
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
    if (product.availability === 'ready') {
      if (product.outOfStock === true) {
        showModal(`<p class="eyebrow">SHOP SEY</p><h2>This piece has sold out.</h2><p>It isn't available to order right now. You can save it to your wishlist or ask us about a restock.</p><a class="button button-dark" href="https://wa.me/233249001690?text=${encodeURIComponent(`Hello SHOP SEY, will ${product.name} be restocked?`)}" target="_blank" rel="noreferrer">Ask about a restock</a>`);
        return;
      }
      const variant = (product.variants || []).find(row => String(row.name || '').toLowerCase() === String(colour || '').toLowerCase()) || product.variants?.find(row => row.storefront) || product.variants?.[0];
      const sizeRow = variant?.sizes?.find(row => String(typeof row === 'string' ? row : row.size).toLowerCase() === String(size || 'One size').toLowerCase());
      const available = variant ? Number(typeof sizeRow === 'string' ? 0 : sizeRow?.stock || 0) - Number(typeof sizeRow === 'string' ? 0 : sizeRow?.reservedStock || 0) : Number(product.stock || 0) - Number(product.reservedStock || 0);
      if (available <= 0) {
        showModal(`<p class="eyebrow">SHOP SEY</p><h2>This option is unavailable.</h2><p>Please open the product page to choose another colour or size.</p><a class="button button-dark" href="product.html?id=${encodeURIComponent(product.id)}">View available options</a>`);
        return;
      }
    }
    const cart = getCart();
    const chinaItems = cart.map(line => getProduct(line.id)).filter(item => item?.availability === 'china');
    if (product.availability === 'china' && chinaItems.some(item => item.preorderWindow !== product.preorderWindow)) {
      showModal(`<p class="eyebrow">China order timing</p><h2>Separate arrival windows</h2><p>This item has a different estimated arrival window from the China orders already in your cart. Please place it as a separate order so the delivery timing stays clear.</p><a href="shop.html" class="button button-dark">Continue shopping</a>`);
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
    window.dispatchEvent(new CustomEvent('shopsey-wishlist-changed', { detail: wishlist }));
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
      const feedback = form.querySelector('.form-feedback') || document.getElementById('newsletter-feedback');
      const email = form.querySelector('input[type="email"]')?.value.trim();
      if (!email) return;
      if (feedback) feedback.textContent = 'Adding your email…';
      try {
        const response = await fetch('/.netlify/functions/newsletter-subscribe', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ email }) });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Please try again.');
        if (feedback) feedback.textContent = 'Thank you. You are on the SHOP SEY mailing list.';
        form.reset();
      } catch (error) { if (feedback) feedback.textContent = error.message || 'Please try again later.'; }
    }));
    document.addEventListener('keydown', event => { if (event.key === 'Escape') { closeSurfaces(); closeModal(); } });
  }


  function setupAccountInvitation() {
    if (!document.body.classList.contains('home-page')) return;
    const key = 'shopsey_account_invitation_seen_v3';
    try { if (localStorage.getItem(key) === '1') return; } catch { return; }
    window.setTimeout(async () => {
      // Wait until Firebase has restored the persisted session. This prevents signed-in
      // customers seeing the invitation while auth is still initialising.
      try {
        await Promise.race([
          Promise.resolve(window.SHOPSEY_FIREBASE_READY),
          new Promise(resolve => window.setTimeout(resolve, 5000))
        ]);
      } catch {}
      if (window.SHOPSEY_FIREBASE?.customerAuth?.currentUser) return;
      try {
        if (localStorage.getItem(key) === '1') return;
        // Set the one-time flag before showing so a refresh cannot reopen the invitation.
        localStorage.setItem(key, '1');
      } catch { return; }
      showModal(`<div class="account-invite-modal"><p class="eyebrow">A little more SHOP SEY</p><h2>Make room for your favourites.</h2><p>Create an account to keep your cart and wishlist with you, save delivery addresses, see your order history and track purchases from one place.</p><ul><li><i class="fa-solid fa-bag-shopping"></i> Pick up your saved cart on another device</li><li><i class="fa-regular fa-heart"></i> Keep your favourite pieces together</li><li><i class="fa-solid fa-location-dot"></i> Save addresses for a quicker checkout</li><li><i class="fa-solid fa-truck-fast"></i> Follow your orders and delivery updates</li><li><i class="fa-solid fa-tag"></i> Hear about member offers when available</li></ul><a class="button button-dark button-full" href="account.html?mode=signup">Create your account</a><a class="account-invite-signin" href="account.html?mode=signin">I already have an account</a><button class="account-invite-later" type="button" data-dismiss-account-invite>Maybe later</button></div>`);
      document.querySelector('[data-dismiss-account-invite]')?.addEventListener('click', closeModal, { once: true });
    }, 8500);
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

  function renderHomeTaxonomy() {
    const taxonomy = window.SHOPSEY_TAXONOMY;
    if (!taxonomy) return;
    const dealHost = document.getElementById('home-deal-categories');
    if (dealHost) dealHost.innerHTML = Object.entries(taxonomy.dealCategories).map(([name, deal]) => `<a class="home-deal-link" href="shop.html?category=${encodeURIComponent(name)}"><span>${safe(name)}</span><strong>${money(deal.price)}</strong></a>`).join('');
    const moreHost = document.getElementById('home-more-categories');
    if (moreHost) {
      const excluded = new Set(['Tops','Dresses','Pants','Shoes','Bags','Essentials', ...Object.keys(taxonomy.dealCategories)]);
      const categories = taxonomy.categories.filter(name => !excluded.has(name) && (name !== 'Wholesale category' || window.SHOPSEY_CATALOG_WHOLESALE_ACCESS === true || window.SHOPSEY_CUSTOMER_DATA?.wholesaleApproved === true));
      moreHost.innerHTML = categories.map(name => `<a href="shop.html?category=${encodeURIComponent(name)}">${safe(name)}</a>`).join('');
    }
    const mobileHost = document.getElementById('mobile-extra-categories');
    if (mobileHost) {
      const core = new Set(['Tops','Dresses','Pants','Shoes','Bags','Essentials']);
      const categories = taxonomy.categories.filter(name => !core.has(name) && (name !== 'Wholesale category' || window.SHOPSEY_CATALOG_WHOLESALE_ACCESS === true || window.SHOPSEY_CUSTOMER_DATA?.wholesaleApproved === true));
      mobileHost.innerHTML = categories.map(name => `<a href="shop.html?category=${encodeURIComponent(name)}">${safe(name)}</a>`).join('');
    }
  }

  function renderHomeProducts() {
    const all = getProducts();
    const container = document.getElementById('home-products');
    const featured = all.filter(product => product.featured).slice(0,6);
    if (container) container.innerHTML = (featured.length ? featured : all.slice(0,4)).map(cardMarkup).join('');
    if (container) setupHomeArrivalsCarousel(container);
  }

  window.addEventListener('shopsey-catalog-ready', () => {
    renderHomeProducts(); renderHomeTaxonomy();
  });
  window.addEventListener('shopsey-customer-data', () => { renderHomeProducts(); renderHomeTaxonomy(); });

  document.addEventListener('DOMContentLoaded', () => {
    setupHeader(); setupEvents(); updateCartUI(); renderHomeProducts(); renderHomeTaxonomy(); setupAccountInvitation();
    document.querySelectorAll('#year').forEach(node => node.textContent = new Date().getFullYear());
  });

  window.SHOPSEY = { getProducts, getProduct, getCart, saveCart, getWishlist, money, cardMarkup, addToCart, toggleWishlist, renderHomeProducts, renderHomeTaxonomy, updateCartUI, readStore, writeStore, ORDERS_KEY, OVERRIDES_KEY, CUSTOM_KEY };
})();
