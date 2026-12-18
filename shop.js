(() => {
  const byId = id => document.getElementById(id);
  const categories = window.SHOPSEY_CATEGORIES || ['Tops', 'Dresses', 'Pants', 'Shoes', 'Bags', 'Essentials'];
  let searchParam = '';
  let dealParam = '';
  let dealsOnly = false;

  function populateCategoryChoices() {
    const category = byId('category-filter');
    const links = byId('shop-category-links');
    if (category) {
      const current = category.value || 'all';
      category.innerHTML = `<option value="all">All categories</option>${categories.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('')}`;
      category.value = current;
    }
    if (links) {
      links.innerHTML = (window.SHOPSEY_CATEGORY_GROUPS || []).filter(group => group.name !== 'Wholesale').map(group => `
        <section class="shop-category-group"><h2>${escapeHtml(group.name)}</h2><div>${group.categories.map(name => `<a href="shop.html?category=${encodeURIComponent(name)}">${escapeHtml(name)}</a>`).join('')}</div></section>`).join('');
    }
  }
  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
  }
  function renderDealJumps() {
    const nav = byId('shop-deal-jumps');
    if (!nav) return;
    const deals = window.SHOPSEY_DEALS || [];
    nav.hidden = !(dealParam || dealsOnly) || !deals.length;
    if (nav.hidden) return;
    nav.innerHTML = `<div class="shop-deal-jumps-heading"><span>FIND YOUR DEAL</span><a href="shop.html?deals=1">All offers</a></div><div class="shop-deal-jumps-list">${deals.map(deal => `<a class="shop-deal-jump${deal.id === dealParam ? ' is-active' : ''}" href="shop.html?deal=${encodeURIComponent(deal.id)}"${deal.id === dealParam ? ' aria-current="page"' : ''}>${escapeHtml(deal.label)}</a>`).join('')}</div>`;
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
      const matched = categories.find(name => name.toLowerCase() === normalized || (normalized === 'wholesale' && name.toLowerCase().startsWith('wholesale')));
      if (matched) category.value = matched;
    }
    if (availability && params.get('availability')) availability.value = params.get('availability');
    if (sort && params.get('sort')) {
      const allowedSorts = [...sort.options].map(option => option.value);
      if (allowedSorts.includes(params.get('sort'))) sort.value = params.get('sort');
    }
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
    }
  }
  function renderShop() {
    const products = window.SHOPSEY?.getProducts() || [];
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
      const searchText = `${product.name || ''} ${product.category || ''} ${product.colours?.join(' ') || ''}`.toLowerCase();
      const matchesSearch = !searchParam || searchText.includes(searchParam.toLowerCase());
      return matchesCategory && matchesAvailability && matchesDeal && matchesSearch;
    });
    const sortValue = sort?.value || 'featured';
    if (sortValue === 'price-low') filtered.sort((a,b) => Number(a.price || 0)-Number(b.price || 0));
    if (sortValue === 'price-high') filtered.sort((a,b) => Number(b.price || 0)-Number(a.price || 0));
    if (sortValue === 'popular') filtered.sort((a,b) => Number(b.reviews || 0)-Number(a.reviews || 0));
    if (sortValue === 'newest') filtered.reverse();
    container.innerHTML = filtered.map(window.SHOPSEY.cardMarkup).join('');
    const count = byId('shop-count');
    if (count) count.textContent = `${filtered.length} ${filtered.length === 1 ? 'piece' : 'pieces'} to discover`;
    const empty = byId('shop-empty');
    if (empty) empty.hidden = filtered.length > 0;
    updatePageHeading();
  }
  document.addEventListener('DOMContentLoaded', async () => {
    populateCategoryChoices();
    initialiseFiltersFromUrl();
    ['category-filter','availability-filter','sort-filter'].forEach(id => {
      byId(id)?.addEventListener('change', () => { syncFiltersToUrl(); renderShop(); });
    });
    byId('clear-filters')?.addEventListener('click', () => {
      if (byId('category-filter')) byId('category-filter').value = 'all';
      if (byId('availability-filter')) byId('availability-filter').value = 'all';
      if (byId('sort-filter')) byId('sort-filter').value = 'featured';
      searchParam = ''; dealParam = ''; dealsOnly = false;
      history.replaceState({}, '', window.location.pathname);
      renderShop();
    });
    try { await window.SHOPSEY_FIREBASE_READY; } catch {}
    renderShop();
    window.addEventListener('shopsey-catalog-ready', renderShop);
  });
})();
