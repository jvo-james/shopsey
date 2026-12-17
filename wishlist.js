(() => {
  function renderWishlist() {
    const api = window.SHOPSEY;
    const container = document.getElementById('wishlist-products');
    const empty = document.getElementById('wishlist-empty');
    if (!api || !container || !empty) return;
    const ids = api.getWishlist();
    const items = ids.map(id => api.getProduct(id)).filter(Boolean);
    container.innerHTML = items.map(api.cardMarkup).join('');
    empty.hidden = items.length > 0;
  }
  document.addEventListener('DOMContentLoaded', renderWishlist);
  window.addEventListener('shopsey-firebase-ready', renderWishlist);
})();
