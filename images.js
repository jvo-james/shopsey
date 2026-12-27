/* SHOP SEY central image registry. Replace image paths here to update images site-wide. */
window.SHOPSEY_IMAGES = {
  "brandSocialCard": "images/shopsey-social.jpg",
  "brandFavicon": "images/shopsey-favicon.png",
  "welcomeModalPhoto": "images/welcomeModalPhoto.jpg",
  "homeHero": "images/homeHero.jpg",
  "homeHeroDesktop": "images/homeHeroDesktop.jpg",
  "categoryDressesBackground": "images/categoryDressesBackground.jpg",
  "categoryTopsBackground": "images/categoryTopsBackground.jpg",
  "categorySetsBackground": "images/categorySetsBackground.jpg",
  "categoryAccessoriesBackground": "images/categoryAccessoriesBackground.jpg",
  "homeDeliveryBackground": "images/homeDeliveryBackground.jpg",
  "homeEditorial": "images/homeEditorial.jpg",
  "contactHero": "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1400&q=85",
  "shippingHero": "https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1800&q=86",
  "homeBag": "images/bags-01-front.webp",
  "categoryKitchenBackground": "images/categoryKitchenBackground.jpg",
  "navDeals": "images/navDeals.jpg",
  "navClothing": "images/navClothing.jpg",
  "navAccessories": "images/navAccessories.jpg",
  "navLifestyle": "images/navLifestyle.jpg",
  "departmentClothing": "images/departmentClothing.jpg",
  "departmentShoes": "images/departmentShoes.jpg",
  "departmentHome": "images/departmentHome.jpg",
  "departmentWholesale": "images/departmentWholesale.jpg",
  "dealCard3For50": "images/dealCard3For50.jpg",
  "dealCard4For100": "images/dealCard4For100.jpg",
  "dealCard3For100": "images/dealCard3For100.jpg",
  "dealCard3For120": "images/dealCard3For120.jpg",
  "dealCard5For100": "images/dealCard5For100.jpg",
  "dealCard2For150": "images/dealCard2For150.jpg",
  "dealCard2For180": "images/dealCard2For180.jpg",
  "dealCard2For250": "images/dealCard2For250.jpg",
  "dealCard2For100": "images/dealCard2For100.jpg",
  "dealCard2For120": "images/dealCard2For120.jpg",
  "fallbackFashion": "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=900&q=80"
};
(function(){
  const defaults = { ...(window.SHOPSEY_IMAGES || {}) };
  window.SHOPSEY_IMAGE_DEFAULTS = defaults;
  const cssImages = {
    categoryTopsBackground: '--shopsey-category-tops',
    categoryDressesBackground: '--shopsey-category-dresses',
    categorySetsBackground: '--shopsey-category-sets',
    categoryAccessoriesBackground: '--shopsey-category-accessories',
    categoryKitchenBackground: '--shopsey-category-kitchen',
    contactHero: '--shopsey-contact-image',
    shippingHero: '--shopsey-shipping-image',
    homeDeliveryBackground: '--shopsey-home-delivery-image',
    homeHeroDesktop: '--shopsey-home-hero-desktop'
  };

  function validImageSource(value) {
    const source = String(value || '').trim();
    if (!source || /^(?:javascript|data|vbscript):/i.test(source)) return '';
    if (/^https:\/\//i.test(source) || /^\/(?!\/)/.test(source) || /^images\//i.test(source)) return source;
    return '';
  }

  function applyImages(root = document) {
    const images = window.SHOPSEY_IMAGES || defaults;
    const nodes = [];
    if (root?.matches?.('[data-shopsey-image]')) nodes.push(root);
    root?.querySelectorAll?.('[data-shopsey-image]')?.forEach(node => nodes.push(node));
    nodes.forEach(el => {
      const source = validImageSource(images[el.dataset.shopseyImage]);
      if (!source) return;
      if (el.tagName === 'IMG') {
        if (el.getAttribute('src') !== source) el.src = source;
      } else {
        el.style.setProperty('--shopsey-image', `url("${source.replace(/"/g, '%22')}")`);
      }
    });
    Object.entries(cssImages).forEach(([key, property]) => {
      const source = validImageSource(images[key]);
      if (source) document.documentElement.style.setProperty(property, `url("${source.replace(/"/g, '%22')}")`);
    });
    const favicon = validImageSource(images.brandFavicon);
    if (favicon) document.querySelectorAll('link[rel~=\"icon\"]').forEach(link => link.setAttribute('href', favicon));
    const social = validImageSource(images.brandSocialCard);
    if (social) {
      document.querySelectorAll('meta[property="og:image"],meta[property="og:image:secure_url"],meta[name="twitter:image"],meta[name="twitter:img:src"]').forEach(meta => meta.setAttribute('content', social));
    }
  }

  window.SHOPSEY_APPLY_IMAGES = applyImages;
  applyImages(document);

  // Marketing images can be changed in the admin dashboard. The public endpoint
  // returns only approved image URLs, never administrator or customer data.
  window.SHOPSEY_IMAGES_READY = fetch('/.netlify/functions/public-site-images', { headers: { Accept: 'application/json' }, cache: 'no-store' })
    .then(response => response.ok ? response.json() : null)
    .then(payload => {
      const overrides = payload?.assets && typeof payload.assets === 'object' ? payload.assets : {};
      const clean = {};
      Object.entries(overrides).forEach(([key, value]) => {
        if (Object.prototype.hasOwnProperty.call(defaults, key) && typeof value === 'string') {
          const source = validImageSource(value);
          if (source) clean[key] = source;
        }
      });
      window.SHOPSEY_IMAGES = { ...defaults, ...clean };
      applyImages(document);
      window.dispatchEvent(new CustomEvent('shopsey-images-ready'));
      return window.SHOPSEY_IMAGES;
    })
    .catch(() => window.SHOPSEY_IMAGES || defaults);

  if ('MutationObserver' in window) {
    const observer = new MutationObserver(records => {
      records.forEach(record => record.addedNodes.forEach(node => {
        if (node.nodeType === 1) applyImages(node);
      }));
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
})();
