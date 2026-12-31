/* SHOP SEY central image registry. Replace image paths here to update images site-wide. */
window.SHOPSEY_IMAGES = {
  "brandSocialCard": "images/shopsey-social.jpg",
  "brandFavicon": "images/shopsey-favicon.png",
  "welcomeModalPhoto": "images/find-dresses.jpeg",
  "homeHero": "images/homeHero.jpg",
  "categoryDressesBackground": "images/find-dresses.jpeg",
  "categoryTopsBackground": "images/find-shapewear.jpeg",
  "categorySetsBackground": "images/find-two-piece.jpeg",
  "categoryAccessoriesBackground": "images/find-bags.jpeg",
  "homeDeliveryBackground": "images/homeDeliveryBackground.jpeg",
  "homeEditorial": "images/find-dresses.jpeg",
  "contactHero": "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1400&q=85",
  "shippingHero": "https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1800&q=86",
  "homeBag": "images/homeBag.jpeg",
  "categoryFootwearBackground": "images/find-footwear.jpeg",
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
    categoryFootwearBackground: '--shopsey-category-footwear',
    contactHero: '--shopsey-contact-image',
    shippingHero: '--shopsey-shipping-image',
    homeDeliveryBackground: '--shopsey-home-delivery-image'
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

  // Public marketing image overrides are identical for every visitor. Keep a
  // short browser-side cache so navigating between storefront pages does not
  // trigger another Firestore-backed settings request on every page load.
  const IMAGE_CACHE_KEY = 'shopsey_public_site_images_v1';
  const IMAGE_CACHE_TTL = 5 * 60 * 1000;
  let cachedImages = null;
  let cachedAt = 0;
  try {
    const cached = JSON.parse(localStorage.getItem(IMAGE_CACHE_KEY) || 'null');
    if (cached && cached.assets && typeof cached.assets === 'object' && !Array.isArray(cached.assets)) {
      cachedAt = Number(cached.savedAt) || 0;
      cachedImages = {};
      Object.entries(cached.assets).forEach(([key, value]) => {
        if (Object.prototype.hasOwnProperty.call(defaults, key) && typeof value === 'string') {
          const source = validImageSource(value);
          if (source) cachedImages[key] = source;
        }
      });
      window.SHOPSEY_IMAGES = { ...defaults, ...cachedImages };
    }
  } catch {}

  applyImages(document);

  function loadPublicImages() {
    return fetch('/.netlify/functions/public-site-images', { headers: { Accept: 'application/json' } })
      .then(response => response.ok ? response.json() : null)
      .then(payload => {
        if (!payload || !payload.assets || typeof payload.assets !== 'object' || Array.isArray(payload.assets)) {
          return window.SHOPSEY_IMAGES || defaults;
        }
        const clean = {};
        Object.entries(payload.assets).forEach(([key, value]) => {
          if (Object.prototype.hasOwnProperty.call(defaults, key) && typeof value === 'string') {
            const source = validImageSource(value);
            if (source) clean[key] = source;
          }
        });
        window.SHOPSEY_IMAGES = { ...defaults, ...clean };
        try { localStorage.setItem(IMAGE_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), assets: clean })); } catch {}
        applyImages(document);
        window.dispatchEvent(new CustomEvent('shopsey-images-ready'));
        return window.SHOPSEY_IMAGES;
      })
      .catch(() => window.SHOPSEY_IMAGES || defaults);
  }

  // A fresh local cache avoids the request entirely. Stale cached images are
  // still shown immediately while a background refresh keeps admin changes
  // reasonably current. If storage is unavailable, fetch normally.
  if (cachedImages && cachedAt && Date.now() - cachedAt < IMAGE_CACHE_TTL) {
    window.SHOPSEY_IMAGES_READY = Promise.resolve(window.SHOPSEY_IMAGES);
  } else {
    window.SHOPSEY_IMAGES_READY = loadPublicImages();
  }

  if ('MutationObserver' in window) {
    const observer = new MutationObserver(records => {
      records.forEach(record => record.addedNodes.forEach(node => {
        if (node.nodeType === 1) applyImages(node);
      }));
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
})();
