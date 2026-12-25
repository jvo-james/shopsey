(() => {
  const byId = id => document.getElementById(id);
  const PAGE_SIZE = 24;
  const categories = window.SHOPSEY_CATEGORIES || [];
  const departmentContent = {
    'Clothing': {
      image: 'departmentClothing',
      icon: 'fa-shirt',
      description: 'Tops, bottoms, dresses and the pieces in between.',
      groups: [
        { title: 'Tops & One-Pieces', items: ['Tops', 'Bodysuits', 'Romper', 'Jumpsuit'] },
        { title: 'Bottoms', items: ['Palazzo', 'Jeans', 'Shorts', 'Skirts', 'Pants'] },
        { title: 'Dresses & Sets', items: ['Dresses', 'Short dress', 'Two piece'] },
        { title: 'Intimates & Lounge', items: ['Underwear', 'Body shapers', 'Night wear', 'Lingerie'] }
      ]
    },
    'Shoes & Accessories': {
      image: 'departmentShoes',
      icon: 'fa-bag-shopping',
      description: 'The finishing touches, from everyday bags to footwear.',
      groups: [{ title: 'Accessories & Shoes', items: ['Footwear', 'Shoes', 'Bags', 'Girly essentials'] }]
    },
    'Home & Lifestyle': {
      image: 'departmentHome',
      icon: 'fa-house',
      description: 'Useful finds and little details for your space.',
      groups: [{ title: 'Around the Home', items: ['Decor items', 'Kitchen finds'] }]
    },
  };
  let searchParam = '';
  let dealParam = '';
  let dealsOnly = false;
  let visibleCount = PAGE_SIZE;
  let lastFilteredCount = 0;

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
  }
  function getCatalog() { return window.SHOPSEY?.getProducts() || []; }
  function renderDepartmentBrowser() {
    const links = byId('shop-category-links');
    if (!links) return;
    const products = getCatalog();
    const allGroups = window.SHOPSEY_CATEGORY_GROUPS || [];
    const order = ['Clothing', 'Shoes & Accessories', 'Home & Lifestyle'];
    const visibleGroups = order.map(name => {
      const base = allGroups.find(group => group.name === name);
      const content = departmentContent[name];
      if (!base || !content) return null;
      const groups = content.groups.map(group => ({ ...group, items: group.items.filter(item => base.categories.includes(item) || categories.includes(item)) })).filter(group => group.items.length);
      const count = products.filter(product => base.categories.some(category => category.toLowerCase() === String(product.category || '').toLowerCase())).length;
      return { name, ...content, groups, count };
    }).filter(Boolean);
    links.innerHTML = visibleGroups.map((group, index) => {
      const image = window.SHOPSEY_IMAGES?.[group.image] || window.SHOPSEY_IMAGES?.fallbackFashion || '';
      const categoryCount = group.groups.reduce((n, row) => n + row.items.length, 0);
      return `
      <details class="shop-department-card">
        <summary>
          <span class="shop-department-photo"><img src="${escapeHtml(image)}" data-shopsey-image="${escapeHtml(group.image)}" alt="${escapeHtml(group.name)} collection" loading="lazy"></span>
          <span class="shop-department-copy"><strong>${escapeHtml(group.name)}</strong><em>${escapeHtml(group.description)}</em><small>${group.count ? `${group.count} ${group.count === 1 ? 'piece' : 'pieces'} available` : `${categoryCount} categories`}</small></span>
          <span class="shop-department-toggle" aria-hidden="true"><i class="fa-solid fa-plus"></i></span>
        </summary>
        <div class="shop-department-panel">${group.groups.map(row => `<section><h3>${escapeHtml(row.title)}</h3><div>${row.items.map(item => `<a href="shop.html?category=${encodeURIComponent(item)}">${escapeHtml(item)}<i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>`).join('')}</div></section>`).join('')}</div>
      </details>`;
    }).join('');
    window.SHOPSEY_APPLY_IMAGES?.(links);
  }
  function populateCategoryChoices() {
    const category = byId('category-filter');
    if (category) {
      const current = category.value || 'all';
      const allowed = categories.filter(name => !name.toLowerCase().startsWith('wholesale'));
      category.innerHTML = `<option value="all">All categories</option>${allowed.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('')}`;
      category.value = allowed.includes(current) ? current : 'all';
    }
    renderDepartmentBrowser();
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
    const count = byId('shop-count');
    if (count) count.textContent = window.SHOPSEY_CATALOG_READY !== true && products.length === 0 ? 'Loading pieces…' : `${filtered.length} ${filtered.length === 1 ? 'piece' : 'pieces'} found`;
    const visibleCountNode = byId('shop-visible-count');
    const loadWrap = byId('shop-load-more-wrap');
    if (visibleCountNode) visibleCountNode.textContent = `Showing ${visible.length} of ${filtered.length} pieces`;
    if (loadWrap) loadWrap.hidden = filtered.length <= visible.length;
    const empty = byId('shop-empty');
    if (empty) empty.hidden = filtered.length > 0 || window.SHOPSEY_CATALOG_READY !== true;
    const browser = document.querySelector('.shop-category-browser');
    if (browser) browser.hidden = Boolean(dealParam || dealsOnly || searchParam || categoryValue !== 'all');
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
    byId('clear-filters')?.addEventListener('click', () => {
      if (byId('category-filter')) byId('category-filter').value = 'all';
      if (byId('availability-filter')) byId('availability-filter').value = 'all';
      if (byId('sort-filter')) byId('sort-filter').value = 'featured';
      searchParam = ''; dealParam = ''; dealsOnly = false; visibleCount = PAGE_SIZE;
      history.replaceState({}, '', window.location.pathname);
      renderDealJumps(); renderShop();
    });
    byId('shop-load-more')?.addEventListener('click', () => { visibleCount = Math.min(visibleCount + PAGE_SIZE, lastFilteredCount); renderShop(); });
    try { await window.SHOPSEY_FIREBASE_READY; } catch {}
    populateCategoryChoices();
    initialiseFiltersFromUrl();
    renderShop();
    window.addEventListener('shopsey-catalog-ready', () => { populateCategoryChoices(); renderShop(); });
    window.addEventListener('shopsey-customer-data', () => { populateCategoryChoices(); renderShop(); });
  };
  initialiseShop();
})();
