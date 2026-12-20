(() => {
  const CART_KEY = 'shopsey_wholesale_cart_v1';
  const $ = id => document.getElementById(id);
  const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = value => `GH₵${Number(value || 0).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const readCart = () => { try { return JSON.parse(localStorage.getItem(CART_KEY) || '[]').filter(row => row && row.id); } catch { return []; } };
  const imageUrl = value => typeof value === 'string' ? value : (value?.url || value?.src || '');
  const numberOf = value => Math.max(0, Math.floor(Number(value || 0)));
  const availableOf = product => Math.max(0, numberOf(product.wholesaleStock) - numberOf(product.wholesaleReservedStock));
  const isEnabled = product => product && (product.wholesaleEnabled === true || product.wholesaleOnly === true);
  let products = [];
  let searchTerm = '';
  let category = 'all';
  let sort = 'newest';

  function updateBagCount() {
    const count = readCart().reduce((sum, line) => sum + numberOf(line.quantity), 0);
    document.querySelectorAll('[data-wholesale-bag-count]').forEach(node => node.textContent = String(count));
  }
  function timestamp(value) {
    if (!value) return 0;
    if (typeof value.toDate === 'function') return value.toDate().getTime();
    if (value.seconds) return Number(value.seconds) * 1000;
    if (value._seconds) return Number(value._seconds) * 1000;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 0 : date.getTime();
  }
  function visibleProducts() {
    let list = products.filter(isEnabled);
    if (category !== 'all') list = list.filter(product => String(product.category || '').toLowerCase() === category.toLowerCase());
    if (searchTerm) list = list.filter(product => `${product.name} ${product.category} ${product.description} ${product.wholesalePackDescription}`.toLowerCase().includes(searchTerm));
    if (sort === 'price-low') list.sort((a,b) => Number(a.wholesalePrice) - Number(b.wholesalePrice));
    else if (sort === 'price-high') list.sort((a,b) => Number(b.wholesalePrice) - Number(a.wholesalePrice));
    else if (sort === 'name') list.sort((a,b) => String(a.name).localeCompare(String(b.name)));
    else list.sort((a,b) => timestamp(b.createdAt) - timestamp(a.createdAt));
    return list;
  }
  function cardImage(product) {
    const variant = (product.variants || []).find(row => row.storefront) || product.variants?.[0];
    const image = variant?.images?.[variant.thumbnailIndex || 0] || variant?.images?.[0] || product.images?.[0] || '';
    return imageUrl(image);
  }
  function render() {
    const list = visibleProducts();
    const grid = $('wholesale-product-grid');
    if (!grid) return;
    grid.innerHTML = list.map(product => {
      const image = cardImage(product);
      const available = availableOf(product);
      const moq = Math.max(1, numberOf(product.wholesaleMOQ) || 1);
      const soldOut = available < moq;
      const href = `wholesale-product.html?id=${encodeURIComponent(product.id)}`;
      return `<article class="product-card wholesale-product-card" data-wholesale-card="${safe(product.id)}">
        <a class="product-card-image" href="${href}"><img src="${safe(image)}" alt="${safe(product.name)}" loading="lazy"><span class="product-image-availability ${soldOut ? 'availability-out' : 'availability-ready'}">${soldOut ? 'Out of stock' : 'Wholesale'}</span></a>
        <div class="product-card-info"><h3 class="product-card-name"><a href="${href}">${safe(product.name)}</a></h3>
          <div class="product-card-price wholesale-product-card-prices"><span class="product-card-current-price">${money(product.wholesalePrice)}</span><small class="wholesale-price-unit">per piece</small><s>Retail ${money(product.retailPrice)}</s></div>
          <p class="product-card-meta">${safe(product.category || 'SHOP SEY')}</p>
          <div class="wholesale-product-card-meta"><span>Minimum order: <strong>${moq} pieces</strong></span><span>${soldOut ? 'Currently unavailable' : `${available} pieces available`}</span></div>
          <a class="button button-dark button-full wholesale-product-card-button" href="${href}">${soldOut ? 'View details' : 'View wholesale details'} <i class="fa-solid fa-arrow-right"></i></a>
        </div>
      </article>`;
    }).join('');
    const count = $('wholesale-result-count');
    if (count) count.textContent = `${list.length} ${list.length === 1 ? 'product' : 'products'} in the wholesale collection`;
    $('wholesale-empty').hidden = list.length > 0;
  }
  function populateCategories() {
    const select = $('wholesale-category');
    if (!select) return;
    const previous = category;
    const values = [...new Set(products.filter(isEnabled).map(product => String(product.category || '').trim()).filter(Boolean))].sort((a,b) => a.localeCompare(b));
    select.innerHTML = '<option value="all">All categories</option>' + values.map(value => `<option value="${safe(value)}">${safe(value)}</option>`).join('');
    select.value = values.find(value => value.toLowerCase() === previous.toLowerCase()) || 'all';
    category = select.value;
  }
  async function init() {
    document.querySelectorAll('[data-year],#year').forEach(node => node.textContent = new Date().getFullYear());
    updateBagCount();
    try { await Promise.resolve(window.SHOPSEY_FIREBASE_READY); } catch {}
    products = Array.isArray(window.SHOPSEY_PRODUCTS) ? window.SHOPSEY_PRODUCTS.filter(isEnabled) : [];
    const params = new URLSearchParams(location.search);
    searchTerm = (params.get('q') || '').trim().toLowerCase();
    category = params.get('category') || 'all';
    if ($('wholesale-search')) $('wholesale-search').value = params.get('q') || '';
    populateCategories();
    if (category !== 'all' && !$('wholesale-category').value) category = 'all';
    if ($('wholesale-category')) $('wholesale-category').value = category;
    render();
    if (!products.length && window.SHOPSEY_CATALOG_SOURCE === 'wholesale-error') {
      $('wholesale-result-count').textContent = 'The wholesale collection could not be loaded. Please refresh and try again.';
    }
    $('wholesale-search')?.addEventListener('input', event => { searchTerm = event.target.value.trim().toLowerCase(); render(); });
    $('wholesale-category')?.addEventListener('change', event => { category = event.target.value; render(); });
    $('wholesale-sort')?.addEventListener('change', event => { sort = event.target.value; render(); });
    $('wholesale-clear-filters')?.addEventListener('click', () => { searchTerm=''; category='all'; sort='newest'; if ($('wholesale-search')) $('wholesale-search').value=''; if ($('wholesale-category')) $('wholesale-category').value='all'; if ($('wholesale-sort')) $('wholesale-sort').value='newest'; history.replaceState({}, '', location.pathname); render(); });
    window.addEventListener('shopsey-catalog-ready', () => { products = Array.isArray(window.SHOPSEY_PRODUCTS) ? window.SHOPSEY_PRODUCTS.filter(isEnabled) : []; populateCategories(); render(); });
  }
  document.addEventListener('DOMContentLoaded', init);
})();
