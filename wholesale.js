(() => {
  const CART_KEY = 'shopsey_wholesale_cart_v1';
  const $ = id => document.getElementById(id);
  const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = value => `GH₵${Number(value || 0).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
  const readCart = () => { try { return JSON.parse(localStorage.getItem(CART_KEY) || '[]').filter(row => row && row.id); } catch { return []; } };
  const saveCart = rows => { localStorage.setItem(CART_KEY, JSON.stringify(rows)); updateBagCount(); };
  const imageOf = product => {
    const chosen = (product.variants || []).find(variant => variant.storefront) || product.variants?.[0];
    const image = chosen?.images?.[chosen.thumbnailIndex || 0] || chosen?.images?.[0] || product.images?.[0] || '';
    return typeof image === 'string' ? image : image?.url || image?.src || '';
  };
  const numberOf = value => Math.max(0, Math.floor(Number(value || 0)));
  const availableOf = product => Math.max(0, numberOf(product.wholesaleStock) - numberOf(product.wholesaleReservedStock));
  const isEnabled = product => product && (product.wholesaleEnabled === true || product.wholesaleOnly === true);
  let products = [];
  let authorised = false;
  let searchTerm = '';
  let category = 'all';
  let sort = 'newest';

  function updateBagCount() {
    const count = readCart().reduce((sum, line) => sum + numberOf(line.quantity), 0);
    document.querySelectorAll('[data-wholesale-bag-count]').forEach(node => node.textContent = String(count));
  }
  function setAccess(ok, message = '') {
    authorised = ok;
    document.body.classList.toggle('is-locked', !ok);
    $('wholesale-content')?.toggleAttribute('hidden', !ok);
    $('wholesale-access-gate')?.classList.toggle('is-visible', !ok);
    if (message && $('wholesale-access-message')) $('wholesale-access-message').textContent = message;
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
    if (category !== 'all') list = list.filter(product => product.category === category);
    if (searchTerm) list = list.filter(product => `${product.name} ${product.category} ${product.description}`.toLowerCase().includes(searchTerm));
    if (sort === 'price-low') list.sort((a,b) => Number(a.wholesalePrice) - Number(b.wholesalePrice));
    else if (sort === 'price-high') list.sort((a,b) => Number(b.wholesalePrice) - Number(a.wholesalePrice));
    else if (sort === 'name') list.sort((a,b) => String(a.name).localeCompare(String(b.name)));
    else list.sort((a,b) => timestamp(b.createdAt) - timestamp(a.createdAt));
    return list;
  }
  function render() {
    if (!authorised) return;
    const list = visibleProducts();
    const grid = $('wholesale-product-grid');
    if (!grid) return;
    grid.innerHTML = list.map(product => {
      const image = imageOf(product);
      const available = availableOf(product);
      const moq = Math.max(1, numberOf(product.wholesaleMOQ) || 1);
      const soldOut = available < moq;
      return `<article class="wholesale-card" data-wholesale-card="${safe(product.id)}"><a class="wholesale-card-image" href="wholesale-product.html?id=${encodeURIComponent(product.id)}"><img src="${safe(image)}" alt="${safe(product.name)}" loading="lazy"><span class="wholesale-card-flag">${soldOut ? 'Currently unavailable' : 'Wholesale available'}</span></a><div class="wholesale-card-copy"><h3 class="wholesale-card-name">${safe(product.name)}</h3><p class="wholesale-card-category">${safe(product.category || 'SHOP SEY')}</p><div class="wholesale-card-prices"><strong class="wholesale-card-price">${money(product.wholesalePrice)} <small>/ unit</small></strong><span class="wholesale-card-retail">Retail <s>${money(product.retailPrice)}</s></span></div><div class="wholesale-card-meta"><span class="wholesale-card-moq">Minimum ${moq} units</span><span>${soldOut ? 'Out of stock' : `${available} units available`}</span></div><a class="wholesale-card-link" href="wholesale-product.html?id=${encodeURIComponent(product.id)}">${soldOut ? 'View details' : 'View wholesale details'} <i class="fa-solid fa-arrow-right"></i></a></div></article>`;
    }).join('');
    $('wholesale-result-count').textContent = `${list.length} ${list.length === 1 ? 'product' : 'products'} available in the wholesale collection`;
    $('wholesale-empty').hidden = list.length > 0;
  }
  function populateCategories() {
    const select = $('wholesale-category');
    if (!select) return;
    const previous = select.value || 'all';
    const values = [...new Set(products.filter(isEnabled).map(product => String(product.category || '').trim()).filter(Boolean))].sort((a,b) => a.localeCompare(b));
    select.innerHTML = '<option value="all">All categories</option>' + values.map(value => `<option value="${safe(value)}">${safe(value)}</option>`).join('');
    select.value = values.includes(previous) ? previous : 'all';
    category = select.value;
  }
  async function init() {
    document.querySelectorAll('[data-year]').forEach(node => node.textContent = new Date().getFullYear());
    updateBagCount();
    try { await Promise.all([window.SHOPSEY_FIREBASE_READY, window.SHOPSEY_CUSTOMER_READY, window.SHOPSEY_CATALOG_READY].filter(Boolean)); } catch {}
    if (window.SHOPSEY_CATALOG_ACCESS !== 'wholesale' || window.SHOPSEY_CATALOG_SOURCE === 'wholesale-locked') {
      setAccess(false, window.SHOPSEY_FIREBASE?.customerAuth?.currentUser ? 'This account has not been approved for wholesale shopping yet. Please contact SHOP SEY if you would like wholesale access.' : 'Sign in with an approved SHOP SEY wholesale account to view wholesale prices and place bulk orders.');
      return;
    }
    products = Array.isArray(window.SHOPSEY_PRODUCTS) ? window.SHOPSEY_PRODUCTS.filter(isEnabled) : [];
    setAccess(true);
    populateCategories();
    render();
    $('wholesale-search')?.addEventListener('input', event => { searchTerm = event.target.value.trim().toLowerCase(); render(); });
    $('wholesale-category')?.addEventListener('change', event => { category = event.target.value; render(); });
    $('wholesale-sort')?.addEventListener('change', event => { sort = event.target.value; render(); });
    $('wholesale-clear-filters')?.addEventListener('click', () => { searchTerm='';category='all';sort='newest';$('wholesale-search').value='';$('wholesale-category').value='all';$('wholesale-sort').value='newest';render(); });
  }
  window.addEventListener('shopsey-catalog-ready', () => {
    if (window.SHOPSEY_CATALOG_ACCESS === 'wholesale') { products = (window.SHOPSEY_PRODUCTS || []).filter(isEnabled); setAccess(true); populateCategories(); render(); }
  });
  document.addEventListener('DOMContentLoaded', init);
})();
