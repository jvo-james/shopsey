(() => {
  function renderWishlist(){
    const ids=window.SHOPSEY.getWishlist();
    const items=ids.map(id=>window.SHOPSEY.getProduct(id)).filter(Boolean);
    document.getElementById('wishlist-products').innerHTML=items.map(window.SHOPSEY.cardMarkup).join('');
    document.getElementById('wishlist-empty').hidden=items.length>0;
  }
  document.addEventListener('DOMContentLoaded',async()=>{try{await window.SHOPSEY_FIREBASE_READY;}catch{}renderWishlist();window.addEventListener('shopsey-catalog-ready',renderWishlist);});
})();
