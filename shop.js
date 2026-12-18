(() => {
  const byId = id => document.getElementById(id);
  const taxonomy = window.SHOPSEY_TAXONOMY;
  const visibleCategories = () => (taxonomy?.categories || ['Tops','Dresses','Pants','Shoes','Bags','Essentials']).filter(name => name !== 'Wholesale category' || window.SHOPSEY_CATALOG_WHOLESALE_ACCESS === true || window.SHOPSEY_CUSTOMER_DATA?.wholesaleApproved === true);
  function populateCategoryNavigation() {
    const categories = visibleCategories();
    const links = byId('shop-category-links');
    const sidebar = byId('shop-sidebar-categories');
    const select = byId('category-filter');
    if (links) links.innerHTML = categories.map(name => `<a href="shop.html?category=${encodeURIComponent(name)}">${name}</a>`).join('');
    if (sidebar) sidebar.innerHTML = categories.map(name => `<a class="sidebar-link" href="shop.html?category=${encodeURIComponent(name)}">${name}</a>`).join('');
    if (select) {
      const previous = select.value || 'all';
      select.innerHTML = `<option value="all">All categories</option>${categories.map(name => `<option value="${name.replace(/[&<>"']/g, '')}">${name}</option>`).join('')}`;
      if ([...select.options].some(option => option.value.toLowerCase() === previous.toLowerCase())) select.value = previous;
    }
  }
  let searchParam = '';

  function initialiseFiltersFromUrl() {
    const params = new URLSearchParams(window.location.search);
    populateCategoryNavigation();
    const categories = visibleCategories();
    const category = byId('category-filter');
    const availability = byId('availability-filter');
    const sort = byId('sort-filter');
    const requestedCategory = params.get('category');
    searchParam = params.get('q') || '';

    if (category && requestedCategory) {
      const matched = categories.find(name => name.toLowerCase() === requestedCategory.toLowerCase());
      if (matched) category.value = matched;
      else if (['clothing', 'new in'].includes(requestedCategory.toLowerCase())) category.value = 'all';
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
    const query = params.toString();
    history.replaceState({}, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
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
      const searchText = `${product.name || ''} ${product.category || ''} ${product.colours?.join(' ') || ''}`.toLowerCase();
      const matchesSearch = !searchParam || searchText.includes(searchParam.toLowerCase());
      return matchesCategory && matchesAvailability && matchesSearch;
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
  }

  document.addEventListener('DOMContentLoaded', async () => {
    initialiseFiltersFromUrl();
    ['category-filter','availability-filter','sort-filter'].forEach(id => {
      byId(id)?.addEventListener('change', () => {
        syncFiltersToUrl();
        renderShop();
      });
    });
    byId('clear-filters')?.addEventListener('click', () => {
      if (byId('category-filter')) byId('category-filter').value = 'all';
      if (byId('availability-filter')) byId('availability-filter').value = 'all';
      if (byId('sort-filter')) byId('sort-filter').value = 'featured';
      searchParam = '';
      history.replaceState({}, '', window.location.pathname);
      renderShop();
    });
    // Wait for Firebase/cache resolution so local demo products never flash ahead of live stock.
    try { await window.SHOPSEY_FIREBASE_READY; } catch {}
    // Re-read the URL after Firebase resolves customer wholesale permission, so an
    // approved wholesaler can land directly on the Wholesale category.
    initialiseFiltersFromUrl();
    renderShop();
    window.addEventListener('shopsey-catalog-ready', () => { populateCategoryNavigation(); renderShop(); });
    window.addEventListener('shopsey-customer-data', () => { populateCategoryNavigation(); renderShop(); });
  });
})();
