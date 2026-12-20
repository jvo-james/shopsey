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
    if (id === 'search-drawer') { searchMarkup(document.getElementById('site-search-input')?.value || ''); setTimeout(() => document.getElementById('site-search-input')?.focus(), 180); }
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
    window.SHOPSEY_APPLY_IMAGES?.(content);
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
    const deal = (window.SHOPSEY_DEALS || []).find(item => item.id === product.dealId);
    return `<article class="product-card" data-product-id="${safe(product.id)}">
      <a class="product-card-image" href="product.html?id=${encodeURIComponent(product.id)}"><img loading="lazy" src="${safe(image)}" alt="${safe(product.name)}" onerror="this.onerror=null;this.src=window.SHOPSEY_IMAGES?.fallbackFashion||''"><span class="product-image-availability ${availabilityClass}">${availability}</span>${deal ? `<span class="product-card-deal"><i class="fa-solid fa-tag"></i>${safe(deal.label)}</span>` : ''}</a>
      <div class="product-card-info"><h3 class="product-card-name"><a href="product.html?id=${encodeURIComponent(product.id)}">${safe(product.name)}</a></h3><div class="product-card-price ${product.oldPrice ? 'is-sale' : ''}">${product.oldPrice ? `<s>${money(product.oldPrice)}</s>` : ''}<span class="product-card-current-price">${money(product.price)}</span></div><p class="product-card-meta">${safe(product.category)}${product.colours?.length ? ` · ${safe(product.colours.join(', '))}` : ''}</p><div class="product-card-bottom"><div class="product-card-actions"><button class="wishlist-button" data-wishlist="${safe(product.id)}" aria-label="${saved ? 'Remove from' : 'Add to'} wishlist"><i class="${saved ? 'fa-solid' : 'fa-regular'} fa-heart"></i></button><button class="quick-add" data-quick-add="${safe(product.id)}" data-size="${safe(firstSize)}" data-colour="${safe(firstColour)}" ${quickAddUnavailable ? 'disabled aria-disabled="true"' : ''}>${quickAddUnavailable ? 'Sold out' : 'Add to cart'}</button></div></div></div>
    </article>`;
  }

  function updateBagCount() {
    const count = getCart().reduce((sum, line) => sum + Number(line.quantity || 0), 0);
    document.querySelectorAll('#bag-count').forEach(node => node.textContent = count);
    document.querySelectorAll('#drawer-bag-count').forEach(node => node.textContent = `(${count})`);
  }

  function calculateCartDeals(cart) {
    return typeof window.SHOPSEY_CALCULATE_DEALS === 'function'
      ? window.SHOPSEY_CALCULATE_DEALS(cart, getProduct)
      : { subtotal: cart.reduce((sum, line) => sum + Number(getProduct(line.id)?.price || 0) * Number(line.quantity || 1), 0), lineTotals: cart.map(line => Number(getProduct(line.id)?.price || 0) * Number(line.quantity || 1)), deals: [] };
  }

  function renderCartDealProgress(deals) {
    return deals.filter(deal => deal.quantity > 0).map(deal => {
      const pending = deal.quantity % deal.required;
      const complete = deal.bundles > 0 && pending === 0;
      const statusText = complete
        ? `${deal.label} deal applied. You saved ${money(deal.savings)}.`
        : deal.bundles > 0
          ? `${deal.bundles} ${deal.bundles === 1 ? 'bundle' : 'bundles'} of ${deal.label} applied. Add ${deal.remaining} more ${deal.remaining === 1 ? 'item' : 'items'} for the next bundle.`
          : `Add ${deal.remaining} more ${deal.remaining === 1 ? 'item' : 'items'} for ${deal.label}.${deal.potentialSavings > 0 ? ` Save ${money(deal.potentialSavings)} when you complete it.` : ''}`;
      const priceCompare = deal.bundles > 0
        ? `<div class="cart-deal-price-compare"><span>Bundle total</span><s>${money(deal.retailBundleTotal)}</s><strong>${money(deal.dealTotal)}</strong></div>`
        : '';
      return `<section class="cart-deal-progress ${deal.bundles > 0 ? 'is-applied' : ''}"><div class="cart-deal-progress-top"><span class="cart-deal-icon"><i class="fa-solid ${deal.bundles > 0 ? 'fa-circle-check' : 'fa-tag'}"></i></span><div><strong>${safe(statusText)}</strong><a href="shop.html?deal=${encodeURIComponent(deal.id)}">View eligible items</a></div></div>${priceCompare}<div class="cart-deal-track"><span style="width:${Math.max(0, Math.min(100, deal.progress))}%"></span></div><div class="cart-deal-progress-foot"><span>${pending || (deal.bundles ? 0 : deal.quantity)} of ${deal.required} pieces towards next bundle</span><span>${deal.label}</span></div></section>`;
    }).join('');
  }

  function renderCartDrawer() {
    const container = document.getElementById('cart-drawer-items');
    if (!container) return;
    const cart = getCart();
    const pricing = calculateCartDeals(cart);
    if (!cart.length) {
      container.innerHTML = `<div class="cart-empty"><i class="fa-solid fa-cart-shopping"></i><h3>Your cart is empty</h3><p>Take a look through the latest pieces.</p><a class="button button-dark" href="shop.html">Explore the collection</a></div>`;
    } else {
      const progress = renderCartDealProgress(pricing.deals);
      const lines = cart.map((line, index) => {
        const product = getProduct(line.id);
        if (!product) return '';
        const retailTotal = Number(product.price || 0) * Number(line.quantity || 1);
        const lineTotal = Number(pricing.lineTotals[index] ?? retailTotal);
        const variant = (product.variants || []).find(item => String(item.name || '').toLowerCase() === String(line.colour || '').toLowerCase());
        const legacyMulti = variant && (variant.isColorSet || variant.colorSetId || variant.breakdown || (Array.isArray(variant.setColors) && variant.setColors.length));
        const optionLabel = variant?.displayName || (legacyMulti ? `Multicolour ${(product.variants || []).indexOf(variant) + 1}` : line.colour) || '';
        const optionImage = variant?.images?.[0]?.url || variant?.images?.[0] || product.images?.[0] || '';
        return `<div class="cart-line"><img src="${safe(optionImage)}" alt="${safe(product.name)}"><div class="cart-line-info"><h3>${safe(product.name)}</h3><p>${safe(line.size || 'One size')}${optionLabel ? ` · ${safe(optionLabel)}` : ''}</p><p>${product.availability === 'china' ? 'China order · full payment' : product.availability === 'handmade' ? 'Custom made · full payment' : 'Readily available'}</p><div class="cart-line-actions"><div class="qty-control"><button data-cart-qty="${safe(line.id)}" data-change="-1" aria-label="Reduce quantity">−</button><span>${line.quantity}</span><button data-cart-qty="${safe(line.id)}" data-change="1" aria-label="Increase quantity">+</button></div><button class="remove-line" data-remove-line="${safe(line.id)}">Remove</button></div></div><div class="cart-line-price">${lineTotal < retailTotal ? `<s>${money(retailTotal)}</s>` : ''}<strong>${money(lineTotal)}</strong></div></div>`;
      }).join('');
      container.innerHTML = `${progress}${lines}`;
    }
    const subtotalNode = document.getElementById('drawer-subtotal');
    if (subtotalNode) subtotalNode.textContent = money(pricing.subtotal);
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

  function normaliseSearchText(value) {
    return String(value ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9₵ ]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function productSearchIndex(product) {
    const deal = (window.SHOPSEY_DEALS || []).find(item => item.id === product.dealId);
    const variantWords = (product.variants || []).flatMap(variant => [
      variant.name, variant.displayName, variant.label, variant.value, variant.colour, variant.color,
      ...(variant.colours || []), ...(variant.colors || []),
      ...(variant.sizes || []).map(size => typeof size === 'string' ? size : size.size)
    ]);
    return normaliseSearchText([
      product.name, product.category, product.description, product.shortDescription, product.sku,
      product.availability, product.statusText, product.delivery, product.brand,
      ...(product.colours || []), ...(product.colors || []), ...(product.sizes || []),
      ...(product.tags || []), ...variantWords, deal?.label, ...(deal ? ['cedi', 'cedis', 'ghana cedis', 'ghs'] : [])
    ].flat().filter(Boolean).join(' '));
  }
  function searchWordDistanceAtMostOne(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    if (a === b) return true;
    let i = 0, j = 0, edits = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++edits > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else { i++; j++; }
    }
    if (i < a.length || j < b.length) edits++;
    return edits <= 1;
  }
  function searchTokenScore(token, words) {
    const singular = token.length > 4 && token.endsWith('ies') ? `${token.slice(0, -3)}y`
      : token.length > 3 && token.endsWith('s') && !token.endsWith('ss') ? token.slice(0, -1) : token;
    const forms = new Set([token, singular]);
    if (['colour', 'colours'].includes(token)) forms.add('color');
    if (['color', 'colors'].includes(token)) forms.add('colour');
    let best = 0;
    for (const form of forms) {
      for (const word of words) {
        if (word === form) best = Math.max(best, 12);
        else if (form.length >= 3 && word.includes(form)) best = Math.max(best, 8);
        else if (word.length >= 4 && form.length >= 4 && form.includes(word)) best = Math.max(best, 5);
        else if (form.length >= 4 && word.length >= 4 && searchWordDistanceAtMostOne(form, word)) best = Math.max(best, 3);
      }
    }
    return best;
  }
  function searchScore(product, rawQuery) {
    const query = normaliseSearchText(rawQuery);
    const name = normaliseSearchText(product.name);
    const category = normaliseSearchText(product.category);
    const index = productSearchIndex(product);
    const deal = Boolean(product.dealId);
    const rawTokens = query.split(' ').filter(Boolean);
    const tokens = rawTokens.filter(token => !['the', 'a', 'an', 'for', 'with', 'and', 'of', 'in', 'find', 'me', 'please', 'colour', 'colours', 'color', 'colors', 'set', 'sets', 'size', 'sizes'].includes(token));
    const searchableTokens = tokens.filter(token => !['deal', 'deals'].includes(token));
    if (!tokens.length) return rawTokens.some(token => ['deal', 'deals'].includes(token)) && deal ? 55 : 0;
    if (tokens.every(token => ['deal', 'deals'].includes(token))) return deal ? 55 : 0;
    const words = index.split(' ');
    const scores = searchableTokens.map(token => searchTokenScore(token, words));
    if (scores.some(score => score === 0)) return 0;
    let score = scores.reduce((total, value) => total + value, 0);
    if (name === query) score += 160;
    else if (name.startsWith(query)) score += 110;
    else if (name.includes(query)) score += 82;
    if (category === query) score += 78;
    else if (category.includes(query)) score += 52;
    if (normaliseSearchText(product.sku) === query) score += 130;
    if (rawTokens.includes('deal') || rawTokens.includes('deals')) score += deal ? 28 : -25;
    if (deal && query.includes('₵')) score += 12;
    return score;
  }

  function searchMarkup(rawQuery = '') {
    const query = String(rawQuery || '').toLowerCase().trim().replace(/\s+/g, ' ');
    const discovery = document.getElementById('search-discovery');
    const resultsShell = document.getElementById('search-results-shell');
    const container = document.getElementById('search-results');
    const count = document.getElementById('search-results-count');
    const viewAll = document.getElementById('search-view-all');
    if (!container || !resultsShell || !discovery) return;
    discovery.hidden = Boolean(query);
    resultsShell.hidden = !query;
    if (!query) { container.innerHTML = ''; return; }
    const ranked = getProducts().map(product => ({ product, score: searchScore(product, query) }))
      .filter(row => row.score > 0)
      .sort((a, b) => b.score - a.score || String(a.product.name || '').localeCompare(String(b.product.name || '')));
    const products = ranked.slice(0, 8).map(row => row.product);
    if (count) count.textContent = `${ranked.length} ${ranked.length === 1 ? 'piece' : 'pieces'} found for “${rawQuery}”`;
    if (viewAll) viewAll.href = `shop.html?q=${encodeURIComponent(rawQuery)}`;
    container.innerHTML = products.length ? products.map(product => {
      const image = product.images?.[0] || window.SHOPSEY_IMAGES?.fallbackFashion || '';
      const deal = (window.SHOPSEY_DEALS || []).find(item => item.id === product.dealId);
      return `<a class="search-product" href="product.html?id=${encodeURIComponent(product.id)}">
        <span class="search-product-image"><img src="${safe(image)}" alt="${safe(product.name)}" loading="lazy">${deal ? `<small>${safe(deal.label)}</small>` : ''}</span>
        <span class="search-product-copy"><small>${safe(product.category || 'SHOP SEY')}</small><strong>${safe(product.name)}</strong><b>${money(product.price)}</b></span>
      </a>`;
    }).join('') : `<div class="search-no-results"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i><strong>No pieces found just yet.</strong><p>Try a broader term, another colour or browse a department below.</p><div><a href="shop.html?category=Dresses">Dresses</a><a href="shop.html?category=Tops">Tops</a><a href="shop.html?category=Bags">Bags</a></div></div>`;
  }

  function updateAccountHeader(user = window.SHOPSEY_FIREBASE?.customerAuth?.currentUser || null, data = window.SHOPSEY_CUSTOMER_DATA || null) {
    const trigger = document.getElementById('header-account-trigger');
    const name = document.getElementById('header-account-name');
    const signedIn = Boolean(user);
    const firstName = String(data?.profile?.firstName || user?.displayName?.trim().split(/\s+/)[0] || '').trim();
    if (name) {
      name.textContent = firstName;
      name.hidden = !signedIn || !firstName;
    }
    if (trigger) trigger.setAttribute('aria-label', signedIn ? (firstName ? `My account, ${firstName}` : 'My account') : 'Sign in to your account');
    const activeRole = window.SHOPSEY_CATALOG_ACCESS || data?.role || 'customer';
    const wholesale = signedIn && String(activeRole).toLowerCase() === 'wholesale';
    document.querySelectorAll('[data-wholesale-nav]').forEach(node => { node.hidden = !wholesale; });
  }

  function setupAccountHeader() {
    const current = window.SHOPSEY_FIREBASE?.customerAuth?.currentUser || null;
    updateAccountHeader(current, window.SHOPSEY_CUSTOMER_DATA || null);
    window.addEventListener('shopsey-customer-data', event => {
      updateAccountHeader(window.SHOPSEY_FIREBASE?.customerAuth?.currentUser || null, event.detail || null);
    });
    window.addEventListener('shopsey-catalog-ready', () => {
      updateAccountHeader(window.SHOPSEY_FIREBASE?.customerAuth?.currentUser || null, window.SHOPSEY_CUSTOMER_DATA || null);
    });
    const attachAuthListener = () => {
      const firebase = window.SHOPSEY_FIREBASE;
      if (!firebase?.customerAuth || !firebase?.authSdk || setupAccountHeader.authAttached) return;
      setupAccountHeader.authAttached = true;
      firebase.authSdk.onAuthStateChanged(firebase.customerAuth, user => updateAccountHeader(user, window.SHOPSEY_CUSTOMER_DATA || null));
    };
    attachAuthListener();
    window.addEventListener('shopsey-firebase-ready', attachAuthListener);
    Promise.resolve(window.SHOPSEY_FIREBASE_READY).then(attachAuthListener).catch(() => updateAccountHeader(null, null));
  }


  function setupMegaMenus() {
    const menus = [...document.querySelectorAll('.nav-mega-dropdown')];
    if (!menus.length) return;
    menus.forEach(menu => {
      menu.querySelector('summary')?.addEventListener('click', event => {
        if (!window.matchMedia('(min-width: 1321px) and (hover: hover)').matches) return;
        event.preventDefault();
        menus.forEach(other => { if (other !== menu) other.removeAttribute('open'); });
        menu.setAttribute('open', '');
      });
      menu.addEventListener('pointerenter', event => {
        if (event.pointerType === 'mouse' && window.matchMedia('(min-width: 1321px) and (hover: hover)').matches) {
          menus.forEach(other => { if (other !== menu) other.removeAttribute('open'); });
          menu.setAttribute('open', '');
        }
      });
      menu.addEventListener('pointerleave', event => {
        if (event.pointerType === 'mouse' && !menu.contains(document.activeElement)) menu.removeAttribute('open');
      });
      menu.addEventListener('focusin', () => menu.setAttribute('open', ''));
      menu.addEventListener('focusout', event => {
        if (!menu.contains(event.relatedTarget)) menu.removeAttribute('open');
      });
    });
    document.addEventListener('pointerdown', event => {
      if (!event.target.closest('.desktop-nav')) menus.forEach(menu => menu.removeAttribute('open'));
    });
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
    window.addEventListener('shopsey-catalog-ready', () => searchMarkup(document.getElementById('site-search-input')?.value || ''));
    window.addEventListener('shopsey-customer-data', () => searchMarkup(document.getElementById('site-search-input')?.value || ''));
    document.addEventListener('click', event => {
      const suggestion = event.target.closest('[data-search-term]');
      if (!suggestion) return;
      const input = document.getElementById('site-search-input');
      if (!input) return;
      input.value = suggestion.dataset.searchTerm || '';
      searchMarkup(input.value);
      input.focus();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        closeSurfaces();
        document.querySelectorAll('.nav-mega-dropdown[open]').forEach(item => item.removeAttribute('open'));
      }
    });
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
    const key = 'shopsey_account_invitation_seen_v4';
    const legacyKey = 'shopsey_account_invitation_seen_v3';
    try {
      if (localStorage.getItem(key) === '1' || localStorage.getItem(legacyKey) === '1') return;
    } catch { return; }
    (async () => {
      // The catalogue loader resolves only after Firebase has restored the saved session.
      try { await Promise.race([Promise.resolve(window.SHOPSEY_FIREBASE_READY), new Promise(resolve => setTimeout(resolve, 12000))]); } catch {}
      const user = window.SHOPSEY_FIREBASE?.customerAuth?.currentUser || null;
      try {
        if (localStorage.getItem(key) === '1' || localStorage.getItem(legacyKey) === '1') return;
        // Record both signed-in and signed-out first visits so the invitation never returns later.
        localStorage.setItem(key, '1');
      } catch { return; }
      if (user) return;
      await new Promise(resolve => setTimeout(resolve, 1100));
      if (window.SHOPSEY_FIREBASE?.customerAuth?.currentUser) return;
      showModal(`<div class="account-invite-modal"><div class="account-invite-photo"><img data-shopsey-image="welcomeModalPhoto" src="https://images.unsplash.com/photo-1791232776282-99cdff31cc23?auto=format&fit=crop&crop=faces&w=1400&h=1050&q=88" alt="Model wearing a bright pink dress" loading="eager" decoding="async"></div><div class="account-invite-copy"><p class="account-invite-eyebrow">SHOP SEY</p><p class="account-invite-tagline">All your girly needs, <em>in one place.</em></p><h2>Welcome to <em>SHOP SEY</em></h2><p class="account-invite-lead">Create an account to save your favourite pieces and keep up with your orders.</p><div class="account-invite-benefits"><div><span class="account-invite-icon"><i class="fa-regular fa-heart" aria-hidden="true"></i></span><span><strong>Save your favourites</strong><small>Keep the pieces you love close.</small></span></div><div><span class="account-invite-icon"><i class="fa-solid fa-bag-shopping" aria-hidden="true"></i></span><span><strong>Your bag stays ready</strong><small>Pick up where you left off.</small></span></div><div><span class="account-invite-icon"><i class="fa-solid fa-truck-fast" aria-hidden="true"></i></span><span><strong>Follow your orders</strong><small>See your delivery updates.</small></span></div></div><a class="button button-dark button-full" href="account.html?mode=signup">Create your account <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a><div class="account-invite-bottom"><span>Already have an account? <a href="account.html?mode=signin">Sign in</a></span><button type="button" data-dismiss-account-invite>Maybe later</button></div></div></div>`);
      document.querySelector('[data-dismiss-account-invite]')?.addEventListener('click', closeModal, { once: true });
    })();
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
    if (container) setupHomeArrivalsCarousel(container);
  }

  window.addEventListener('shopsey-catalog-ready', () => {
    renderHomeProducts();
  });

  document.addEventListener('DOMContentLoaded', () => {
    setupHeader(); setupAccountHeader(); setupMegaMenus(); setupEvents(); updateCartUI(); renderHomeProducts(); setupAccountInvitation();
    document.querySelectorAll('#year').forEach(node => node.textContent = new Date().getFullYear());
  });

  window.SHOPSEY = { getProducts, getProduct, getCart, saveCart, getWishlist, money, cardMarkup, addToCart, toggleWishlist, renderHomeProducts, updateCartUI, readStore, writeStore, ORDERS_KEY, OVERRIDES_KEY, CUSTOM_KEY };
})();
