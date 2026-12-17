(() => {
  const byId = id => document.getElementById(id);
  function renderShop() {
    const products = window.SHOPSEY?.getProducts() || [];
    const container = byId('shop-products');
    if (!container) return;
    const params = new URLSearchParams(location.search);
    const categoryParam = params.get('category');
    const searchParam = params.get('q') || '';
    const category = byId('category-filter');
    const availability = byId('availability-filter');
    const sort = byId('sort-filter');
    if (categoryParam && category) {
      const valid = [...category.options].some(option => option.value === categoryParam || option.textContent === categoryParam);
      if (valid) category.value = categoryParam;
      else if (categoryParam === 'Clothing' || categoryParam === 'New In') category.value = 'all';
    }
    if (params.get('sort') && sort) sort.value = params.get('sort');
    let filtered = products.filter(product => {
      const categoryValue = category?.value || 'all';
      const availValue = availability?.value || 'all';
      const matchesCategory = categoryValue === 'all' || product.category === categoryValue || categoryValue === 'Clothing';
      const availableUnits = Number(product.stock || 0) - Number(product.reservedStock || 0);
      const isOutOfStock = product.availability === 'ready' && availableUnits <= 0;
      const matchesAvailability = availValue === 'all' || (availValue === 'ready' ? product.availability === 'ready' && !isOutOfStock : availValue === 'out' ? isOutOfStock : product.availability === availValue);
      const searchText = `${product.name} ${product.category} ${product.colours?.join(' ') || ''}`.toLowerCase();
      const matchesSearch = !searchParam || searchText.includes(searchParam.toLowerCase());
      return matchesCategory && matchesAvailability && matchesSearch;
    });
    const sortValue = sort?.value || 'featured';
    if (sortValue === 'price-low') filtered.sort((a,b) => a.price-b.price);
    if (sortValue === 'price-high') filtered.sort((a,b) => b.price-a.price);
    if (sortValue === 'popular') filtered.sort((a,b) => (b.reviews || 0)-(a.reviews || 0));
    if (sortValue === 'newest') filtered.reverse();
    container.innerHTML = filtered.map(window.SHOPSEY.cardMarkup).join('');
    const count = byId('shop-count');
    if (count) count.textContent = `${filtered.length} ${filtered.length === 1 ? 'piece' : 'pieces'} to discover`;
    byId('shop-empty').hidden = filtered.length > 0;
  }
  document.addEventListener('DOMContentLoaded', () => {
    ['category-filter','availability-filter','sort-filter'].forEach(id => byId(id)?.addEventListener('change', renderShop));
    byId('clear-filters')?.addEventListener('click', () => {
      byId('category-filter').value = 'all'; byId('availability-filter').value = 'all'; byId('sort-filter').value = 'featured';
      history.replaceState({}, '', 'shop.html'); renderShop();
    });
    renderShop();
  });
  window.addEventListener('shopsey-firebase-ready', renderShop);
})();
