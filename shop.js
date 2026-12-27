(() => {
  const byId = id => document.getElementById(id);
  const PAGE_SIZE = 24;
  const categories = window.SHOPSEY_CATEGORIES || [];
  let searchParam = '';
  let dealParam = '';
  let dealsOnly = false;
  let visibleCount = PAGE_SIZE;
  let lastFilteredCount = 0;
  // Do not show the empty state while the remote catalogue is still loading.
  let catalogReady = false;

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
  }
  function getCatalog() { return window.SHOPSEY?.getProducts() || []; }
  function renderCategoryChips() {
    const container = byId('shop-category-chips');
    if (!container) return;
    const current = byId('category-filter')?.value || 'all';
    const names = ['all', ...categories.filter(name => !name.toLowerCase().startsWith('wholesale'))];
    container.innerHTML = names.map(name => {
      const active = name.toLowerCase() === current.toLowerCase();
      const label = name === 'all' ? 'All pieces' : name;
      return `<button type="button" class="shop-category-chip${active ? ' is-active' : ''}" data-shop-category="${escapeHtml(name)}" aria-pressed="${active ? 'true' : 'false'}">${escapeHtml(label)}</button>`;
    }).join('');
  }
  function populateCategoryChoices() {
    const category = byId('category-filter');
    if (category) {
      const current = category.value || 'all';
      const allowed = categories.filter(name => !name.toLowerCase().startsWith('wholesale'));
      category.innerHTML = `<option value="all">All categories</option>${allowed.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('')}`;
      category.value = allowed.includes(current) ? current : 'all';
    }
    renderCategoryChips();
  }
  function renderDealJumps() {
    const nav = byId('shop-deal-jumps');
    if (!nav) return;
    const deals = window.SHOPSEY_DEALS || [];
    nav.hidden = !(dealParam || dealsOnly) || !deals.length;
    if (nav.hidden) return;
    nav.innerHTML = `<div class="shop-deal-jumps-heading"><div><span>FIND YOUR DEAL</span><small>Choose an offer to see eligible pieces</small></div><a href="shop.html?deals=1">All offers</a></div><div class="shop-deal-jumps-list">${deals.map(deal => `<a class="shop-deal-jump${deal.id === dealParam ? ' is-active' : ''}" href="shop.html?deal=${encodeURIComponent(deal.id)}"${deal.id === dealParam ? ' aria-current="page"' : ''}>${escapeHtml(deal.label)}</a>`).join('')}</div>`;
  }
  function initialiseFiltersFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const category = byId('category-filter');
    const availability = byId('availability-filter');
    const sort = byId('sort-filter');
    const requestedCategory = params.get('category');
    searchParam = params.get('q') || '';
    const searchInput = byId('shop-search-input');
    if (searchInput && searchInput.value !== searchParam) searchInput.value = searchParam;
    dealParam = params.get('deal') || '';
    dealsOnly = params.get('deals') === '1';
    if (category && requestedCategory) {
      const normalized = requestedCategory.toLowerCase();
      const matched = categories.find(name => name.toLowerCase() === normalized || false);
      if (matched && !matched.toLowerCase().startsWith('wholesale')) category.value = matched;
    }
    if (availability && params.get('availability')) availability.value = params.get('availability');
    if (sort && params.get('sort')) {
      const allowedSort = [...sort.options].map(option => option.value);
      if (allowedSort.includes(params.get('sort'))) sort.value = params.get('sort');
    }
    renderDealJumps();
  }
  function syncFiltersToUrl() {
    const params = new URLSearchParams(window.location.search);
    const category = byId('category-filter')?.value || 'all';
    const availability = byId('availability-filter')?.value || 'all';
    const sort = byId('sort-filter')?.value || 'featured';
    if (category === 'all') params.delete('category'); else params.set('category', category);
    if (availability === 'all') params.delete('availability'); else params.set('availability', availability);
    if (sort === 'featured') params.delete('sort'); else params.set('sort', sort);
    if (searchParam) params.set('q', searchParam); else params.delete('q');
    if (dealParam) params.set('deal', dealParam); else params.delete('deal');
    if (dealsOnly) params.set('deals', '1'); else params.delete('deals');
    const query = params.toString();
    history.replaceState({}, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
  }
  function updatePageHeading() {
    const title = document.querySelector('.shop-page-heading h1');
    const eyebrow = document.querySelector('.shop-page-heading .eyebrow');
    const intro = document.querySelector('.shop-intro');
    const activeDeal = (window.SHOPSEY_DEALS || []).find(item => item.id === dealParam);
    if (activeDeal) {
      if (title) title.textContent = activeDeal.label;
      if (eyebrow) eyebrow.textContent = 'SHOP BY DEAL';
      if (intro) intro.textContent = 'Choose from the pieces included in this offer. Add the required number of eligible items and the bundle price is applied automatically.';
    } else if (dealsOnly) {
      if (title) title.textContent = 'Shop by deals';
      if (eyebrow) eyebrow.textContent = 'MORE FOR LESS';
      if (intro) intro.textContent = 'Browse every bundle offer in one place. Pick your favourites and let the cart keep track of your progress.';
    } else if (searchParam) {
      if (title) title.textContent = 'Search results';
      if (eyebrow) eyebrow.textContent = 'YOUR SEARCH';
      if (intro) intro.textContent = `Showing matches for “${searchParam}”. Browse the results below.`;
    } else if ((byId('category-filter')?.value || 'all') !== 'all') {
      const category = byId('category-filter').value;
      if (title) title.textContent = category;
      if (eyebrow) eyebrow.textContent = 'SHOP BY CATEGORY';
      if (intro) intro.textContent = `Browse ${category.toLowerCase()} available at SHOP SEY.`;
    } else {
      if (title) title.textContent = 'Shop all';
      if (eyebrow) eyebrow.textContent = 'SHOP SEY';
      if (intro) intro.textContent = 'Browse the full SHOP SEY collection. Prices are shown before delivery.';
    }
  }
  function productSearchText(product) {
    const variantText = (product.variants || []).flatMap(variant => [variant.name, variant.displayName, variant.label, variant.value, variant.colour, variant.color, ...(variant.colours || []), ...(variant.colors || []), ...(variant.sizes || []).map(size => typeof size === 'string' ? size : size.size)]);
    const deal = (window.SHOPSEY_DEALS || []).find(item => item.id === product.dealId);
    return [product.name, product.category, product.description, product.shortDescription, product.sku, product.availability, ...(product.colours || []), ...(product.colors || []), ...(product.sizes || []), ...(product.tags || []), ...variantText, deal?.label, ...(deal ? ['cedi', 'cedis', 'ghana cedis', 'ghs'] : [])].flat().filter(Boolean).join(' ').toLowerCase();
  }
  function normaliseSearchText(value) {
    return String(value ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9₵ ]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function searchDistanceAtMostOne(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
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
  function matchesSearch(product) {
    if (!searchParam) return true;
    const query = normaliseSearchText(searchParam);
    const ignored = ['the','a','an','for','with','and','of','in','find','me','please','colour','colours','color','colors','set','sets','size','sizes'];
    const tokens = query.split(' ').filter(token => token && !ignored.includes(token));
    const index = normaliseSearchText(productSearchText(product));
    if (!tokens.length) return false;
    const words = index.split(' ');
    return tokens.every(token => {
      const singular = token.length > 4 && token.endsWith('ies') ? `${token.slice(0,-3)}y`
        : token.length > 3 && token.endsWith('s') && !token.endsWith('ss') ? token.slice(0,-1) : token;
      const forms = [token, singular];
      if (['color','colours'].includes(token)) forms.push('colour');
      if (['colour','colors'].includes(token)) forms.push('color');
      return forms.some(form => words.some(word => word === form || (form.length >= 3 && word.includes(form)) ||
        (form.length >= 4 && word.length >= 4 && searchDistanceAtMostOne(form, word))));
    });
  }

  function mixCategories(products) {
    // Keep the products in each category in their existing order, but alternate
    // categories so a large upload batch never fills the first screen by itself.
    const buckets = new Map();
    products.forEach(product => {
      const key = String(product.category || 'Other').trim() || 'Other';
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(product);
    });
    const rows = [...buckets.values()];
    const mixed = [];
    let remaining = products.length;
    while (remaining) {
      for (const bucket of rows) {
        if (bucket.length) { mixed.push(bucket.shift()); remaining--; }
      }
    }
    return mixed;
  }

  function renderShop() {
    const products = getCatalog();
    const container = byId('shop-products');
    if (!container) return;
    const category = byId('category-filter');
    const availability = byId('availability-filter');
    const sort = byId('sort-filter');
    const categoryValue = category?.value || 'all';
    const availValue = availability?.value || 'all';
    let filtered = products.filter(product => {
      const matchesCategory = categoryValue === 'all' || product.category?.toLowerCase() === categoryValue.toLowerCase();
      const matchesAvailability = availValue === 'all' || product.availability === availValue;
      const matchesDeal = dealParam ? product.dealId === dealParam : !dealsOnly || Boolean(product.dealId);
      return matchesCategory && matchesAvailability && matchesDeal && matchesSearch(product);
    });
    const sortValue = sort?.value || 'featured';
    if (sortValue === 'featured') filtered = mixCategories(filtered);
    if (sortValue === 'price-low') filtered.sort((a,b) => Number(a.price || 0)-Number(b.price || 0));
    if (sortValue === 'price-high') filtered.sort((a,b) => Number(b.price || 0)-Number(a.price || 0));
    if (sortValue === 'popular') filtered.sort((a,b) => Number(b.reviews || 0)-Number(a.reviews || 0));
    if (sortValue === 'newest') filtered.reverse();
    lastFilteredCount = filtered.length;
    const visible = filtered.slice(0, visibleCount);
    container.innerHTML = visible.map(product => window.SHOPSEY.cardMarkup(product, { showSwatches: true })).join('');
    window.SHOPSEY.startShopVariantShowcase?.(container);
    const visibleCountNode = byId('shop-visible-count');
    const loadWrap = byId('shop-load-more-wrap');
    if (visibleCountNode) visibleCountNode.textContent = `Showing ${visible.length} of ${filtered.length} pieces`;
    if (loadWrap) loadWrap.hidden = filtered.length <= visible.length;
    const empty = byId('shop-empty');
    if (empty) empty.hidden = !catalogReady || filtered.length > 0;
    renderCategoryChips();
    const clearButton = byId('shop-clear-filters');
    if (clearButton) clearButton.hidden = !(categoryValue !== 'all' || availValue !== 'all' || sortValue !== 'featured' || searchParam || dealParam || dealsOnly);
    updatePageHeading();
  }
  // shop.js is loaded at the end of shop.html, after the page markup. Initialise
  // synchronously so a requested search, category or deal is visible immediately.
  const initialiseShop = async () => {
    populateCategoryChoices();
    initialiseFiltersFromUrl();
    // Render the requested destination immediately using the local/cache catalogue.
    // The secure Firebase catalogue replaces it as soon as it is ready.
    renderShop();
    ['category-filter','availability-filter','sort-filter'].forEach(id => {
      byId(id)?.addEventListener('change', () => { visibleCount = PAGE_SIZE; syncFiltersToUrl(); renderShop(); });
    });
    byId('shop-category-chips')?.addEventListener('click', event => {
      const chip = event.target.closest('[data-shop-category]');
      if (!chip) return;
      const category = byId('category-filter');
      if (category) category.value = chip.dataset.shopCategory || 'all';
      visibleCount = PAGE_SIZE; syncFiltersToUrl(); renderShop();
    });
    let searchTimer;
    byId('shop-search-input')?.addEventListener('input', event => {
      searchParam = event.target.value.trim();
      visibleCount = PAGE_SIZE;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { syncFiltersToUrl(); renderShop(); }, 140);
    });
    const clearAllFilters = () => {
      if (byId('category-filter')) byId('category-filter').value = 'all';
      if (byId('availability-filter')) byId('availability-filter').value = 'all';
      if (byId('sort-filter')) byId('sort-filter').value = 'featured';
      if (byId('shop-search-input')) byId('shop-search-input').value = '';
      searchParam = ''; dealParam = ''; dealsOnly = false; visibleCount = PAGE_SIZE;
      history.replaceState({}, '', window.location.pathname);
      renderDealJumps(); renderShop();
    };
    byId('shop-clear-filters')?.addEventListener('click', clearAllFilters);
    byId('clear-filters')?.addEventListener('click', clearAllFilters);
    byId('shop-load-more')?.addEventListener('click', () => { visibleCount = Math.min(visibleCount + PAGE_SIZE, lastFilteredCount); renderShop(); });
    window.addEventListener('shopsey-catalog-ready', () => {
      catalogReady = true;
      populateCategoryChoices();
      renderShop();
    });
    window.addEventListener('shopsey-customer-data', () => {
      populateCategoryChoices();
      renderShop();
    });
    try { await window.SHOPSEY_FIREBASE_READY; } catch {}
    catalogReady = true;
    populateCategoryChoices();
    initialiseFiltersFromUrl();
    renderShop();
  };
  initialiseShop();
})();
