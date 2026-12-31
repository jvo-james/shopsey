/* SHOP SEY public catalogue loader.
   Firebase remains the source of truth. A short browser cache avoids a Firestore collection
   read on every page navigation while keeping product changes fresh shortly after saves. */
(() => {
  const CATALOG_MODE = document.body?.dataset.catalogMode === 'wholesale' ? 'wholesale' : 'retail';
  const CATALOG_ENDPOINT = CATALOG_MODE === 'wholesale' ? '/.netlify/functions/wholesale-catalog' : '/.netlify/functions/public-catalog';
  const CACHE_KEY = CATALOG_MODE === 'wholesale' ? 'shopsey_wholesale_catalog_cache_v2' : 'shopsey_catalog_cache_v8';
  const CACHE_TTL = 300000;      // 5 minutes; reuse the saved catalogue across page visits
  const MAX_STALE = 21600000;    // 6 hours for temporary offline fallback
  const fallback = []; // No demo products are bundled with the storefront.
  window.SHOPSEY_CATALOG_SOURCE = 'loading';
  window.SHOPSEY_CATALOG_ACCESS = 'retail';
  window.SHOPSEY_CATALOG_READY = false;

  function readCache() {
    try {
      const value = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (!value || !Array.isArray(value.products) || !Number.isFinite(value.savedAt)) return null;
      return value;
    } catch { return null; }
  }
  function writeCache(products) {
    try {
      const payload = JSON.stringify({ savedAt: Date.now(), products });
      // Avoid filling browser storage when a large catalogue contains many large records.
      if (payload.length <= 3 * 1024 * 1024) localStorage.setItem(CACHE_KEY, payload);
    } catch (error) {
      console.info('[SHOP SEY] Catalogue cache was skipped:', error.message);
    }
  }
  function normalizeProduct(id, raw = {}) {
    const variants = Array.isArray(raw.variants) ? raw.variants : [];
    const stockRows = variants.flatMap(variant => Array.isArray(variant.sizes) ? variant.sizes : []);
    const hasVariantQuantities = stockRows.some(row => row && typeof row === 'object' && ('stock' in row || 'reservedStock' in row));
    const variantStock = stockRows.reduce((sum, row) => sum + (row && typeof row === 'object' ? Math.max(0, Number(row.stock || 0)) : 0), 0);
    const variantReserved = stockRows.reduce((sum, row) => sum + (row && typeof row === 'object' ? Math.max(0, Number(row.reservedStock || 0)) : 0), 0);
    const stock = Number(raw.stock ?? (hasVariantQuantities ? variantStock : 0));
    const reservedStock = Number(raw.reservedStock ?? (hasVariantQuantities ? variantReserved : 0));
    const rawAvailability = String(raw.availability || 'ready').trim().toLowerCase().replace(/[_-]+/g, ' ');
    const availability = ['ready', 'readily available', 'in stock', 'available'].includes(rawAvailability) ? 'ready'
      : ['handmade', 'custom made', 'made to order'].includes(rawAvailability) ? 'handmade'
      : ['china', 'china order', 'preorder china', 'china pre order'].includes(rawAvailability) ? 'china'
      : raw.availability || 'ready';
    const stockStatus = String(raw.stockStatus || raw.inventoryStatus || raw.status || '').trim().toLowerCase().replace(/[_\s]+/g, '-');
    const explicitOut = raw.outOfStock === true || raw.outOfStock === 'true' || raw.isOutOfStock === true ||
      ['out', 'soldout', 'sold-out', 'out-of-stock', 'unavailable'].includes(stockStatus);
    const available = hasVariantQuantities ? Math.max(0, variantStock - variantReserved) : Math.max(0, stock - reservedStock);
    return {
      ...raw,
      id,
      availability,
      stock: Number.isFinite(stock) ? stock : 0,
      reservedStock: Number.isFinite(reservedStock) ? reservedStock : 0,
      outOfStock: availability === 'ready' && (explicitOut || available <= 0),
      stockStatus: availability === 'ready' && (explicitOut || available <= 0) ? 'out-of-stock' : (raw.stockStatus || 'available'),
      video: raw.video || raw.videoUrl || ''
    };
  }
  // Hydrate the last successful public catalogue synchronously, before public-config,
  // Firebase SDK downloads, auth persistence, or any network request can delay rendering.
  // This is a display cache only: the server remains authoritative and the refresh below
  // still runs whenever the browser cache is older than CACHE_TTL.
  const initialCachedCatalogue = readCache();
  if (initialCachedCatalogue && Date.now() - initialCachedCatalogue.savedAt <= MAX_STALE) {
    window.SHOPSEY_PRODUCTS = initialCachedCatalogue.products.map(product => normalizeProduct(product.id, product));
    window.SHOPSEY_REMOTE_CATALOG = true;
    window.SHOPSEY_CATALOG_SOURCE = CATALOG_MODE === 'wholesale' ? 'firebase-wholesale-cache' : 'firebase-cache';
    window.SHOPSEY_CATALOG_ACCESS = CATALOG_MODE === 'wholesale' ? 'wholesale' : 'retail';
  }

  window.SHOPSEY_NORMALIZE_PRODUCT = normalizeProduct;
  window.SHOPSEY_INVALIDATE_CATALOG_CACHE = () => {
    try { localStorage.removeItem(CACHE_KEY); } catch {}
  };


  let catalogueRequestVersion = 0;
  async function loadAuthorisedCatalogue({ allowStale = true } = {}) {
    const requestVersion = ++catalogueRequestVersion;
    const response = await fetch(CATALOG_ENDPOINT, { headers: { Accept: 'application/json' }, cache: 'no-store' });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'The product catalogue could not be loaded.');
    if (requestVersion !== catalogueRequestVersion) return { superseded: true };
    const products = Array.isArray(result.products) ? result.products.map(product => normalizeProduct(product.id, product)) : [];
    window.SHOPSEY_PRODUCTS = products;
    window.SHOPSEY_REMOTE_CATALOG = true;
    window.SHOPSEY_CATALOG_SOURCE = result.access === 'wholesale' ? 'firebase-wholesale' : 'firebase';
    window.SHOPSEY_CATALOG_ACCESS = result.access === 'wholesale' ? 'wholesale' : 'retail';
    writeCache(products);
    return { configured: true, cached: false, productCount: products.length, access: result.access };
  }

  const ready = (async () => {
    const cached = readCache();
    let customerAuth = null;
    try {
      const response = await fetch('/.netlify/functions/public-config', { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('Public configuration is not available yet.');
      const config = await response.json();
      if (!config.firebase?.apiKey || !config.firebase?.projectId) throw new Error('Firebase has not been configured.');

      // Public catalogue data does not need Firebase browser SDKs or customer auth.
      // Start the CDN-backed request while SDK modules and auth persistence initialize.
      const cataloguePromise = cached && Date.now() - cached.savedAt <= CACHE_TTL
        ? Promise.resolve({ configured:true, cached:true, productCount:cached.products.length, access:CATALOG_MODE })
        : loadAuthorisedCatalogue().catch(catalogueError => ({ catalogueError }));
      const [appSdk, dbSdk, authSdk] = await Promise.all([
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js'),
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js')
      ]);
      const app = appSdk.getApps().find(item => item.name === '[DEFAULT]') || appSdk.initializeApp(config.firebase);
      const db = dbSdk.getFirestore(app);
      const customerApp = appSdk.getApps().find(item => item.name === 'shopsey-customer-auth') || appSdk.initializeApp(config.firebase, 'shopsey-customer-auth');
      const auth = authSdk.getAuth(app);
      customerAuth = authSdk.getAuth(customerApp);
      await authSdk.setPersistence(customerAuth, authSdk.browserLocalPersistence);
      window.SHOPSEY_FIREBASE = { app, db, auth, customerApp, customerAuth, firestore: dbSdk, authSdk };
      // Public catalogue endpoints do not require customer authentication. Avoid delaying
      // the shop for auth restoration, and reuse a recent local catalogue without reading Firestore.
      if (cached && Date.now() - cached.savedAt <= CACHE_TTL) {
        window.SHOPSEY_PRODUCTS = cached.products.map(product => normalizeProduct(product.id, product));
        window.SHOPSEY_REMOTE_CATALOG = true;
        window.SHOPSEY_CATALOG_SOURCE = CATALOG_MODE === 'wholesale' ? 'firebase-wholesale-cache' : 'firebase-cache';
        window.SHOPSEY_CATALOG_ACCESS = CATALOG_MODE === 'wholesale' ? 'wholesale' : 'retail';
        return { configured: true, cached: true, productCount: window.SHOPSEY_PRODUCTS.length, access: window.SHOPSEY_CATALOG_ACCESS };
      }

      try {
        const result = await cataloguePromise;
        if (result.catalogueError) throw result.catalogueError;
        if (result.superseded) return { configured: true, superseded: true };
        if (result.cached) {
          window.SHOPSEY_PRODUCTS = cached.products.map(product => normalizeProduct(product.id, product));
          window.SHOPSEY_REMOTE_CATALOG = true;
          window.SHOPSEY_CATALOG_SOURCE = CATALOG_MODE === 'wholesale' ? 'firebase-wholesale-cache' : 'firebase-cache';
          window.SHOPSEY_CATALOG_ACCESS = CATALOG_MODE === 'wholesale' ? 'wholesale' : 'retail';
        }
        return result;
      } catch (catalogueError) {
        console.info('[SHOP SEY] Secure catalogue endpoint unavailable:', catalogueError.message);
        if (CATALOG_MODE === 'wholesale') {
          if (cached && Date.now() - cached.savedAt <= MAX_STALE) {
            window.SHOPSEY_PRODUCTS = cached.products;
            window.SHOPSEY_CATALOG_SOURCE = 'firebase-wholesale-cache';
            window.SHOPSEY_CATALOG_ACCESS = 'wholesale';
            window.SHOPSEY_REMOTE_CATALOG = true;
            return { configured: true, cached: true, stale: true, productCount: cached.products.length, access: 'wholesale', error: catalogueError.message };
          }
          window.SHOPSEY_PRODUCTS = [];
          window.SHOPSEY_CATALOG_SOURCE = 'wholesale-error';
          window.SHOPSEY_CATALOG_ACCESS = 'wholesale';
          window.SHOPSEY_REMOTE_CATALOG = true;
          return { configured: true, productCount: 0, access: 'wholesale', error: catalogueError.message };
        }
        // Public catalogue data is identical for signed-in and signed-out shoppers.
        // Never discard a valid public cache just because customer authentication exists.
        if (cached && Date.now() - cached.savedAt <= MAX_STALE) {
          window.SHOPSEY_PRODUCTS = cached.products;
          window.SHOPSEY_CATALOG_SOURCE = 'firebase-stale-cache';
          window.SHOPSEY_CATALOG_ACCESS = 'retail';
          window.SHOPSEY_REMOTE_CATALOG = true;
          return { configured: false, cached: true, stale: true, productCount: cached.products.length, error: catalogueError.message };
        }
        window.SHOPSEY_CATALOG_SOURCE = 'local';
        window.SHOPSEY_CATALOG_ACCESS = 'retail';
        window.SHOPSEY_REMOTE_CATALOG = false;
        window.SHOPSEY_PRODUCTS = fallback;
        return { configured: false, productCount: fallback.length, error: catalogueError.message };
      }
    } catch (error) {
      console.info('[SHOP SEY] Catalogue loading used a local fallback:', error.message);
      window.SHOPSEY_FIREBASE = window.SHOPSEY_FIREBASE || null;
      window.SHOPSEY_REMOTE_CATALOG = false;
      if (CATALOG_MODE === 'wholesale') {
        if (cached && Date.now() - cached.savedAt <= MAX_STALE) {
          window.SHOPSEY_PRODUCTS = cached.products;
          window.SHOPSEY_CATALOG_SOURCE = 'firebase-wholesale-cache';
          window.SHOPSEY_CATALOG_ACCESS = 'wholesale';
          window.SHOPSEY_REMOTE_CATALOG = true;
          return { configured: false, cached: true, stale: true, productCount: cached.products.length, access: 'wholesale', error: error.message };
        }
        window.SHOPSEY_PRODUCTS = [];
        window.SHOPSEY_CATALOG_SOURCE = 'wholesale-error';
        window.SHOPSEY_CATALOG_ACCESS = 'wholesale';
        window.SHOPSEY_REMOTE_CATALOG = true;
        return { configured: false, productCount: 0, access: 'wholesale', error: error.message };
      }
      if (cached && Date.now() - cached.savedAt <= MAX_STALE) {
        window.SHOPSEY_PRODUCTS = cached.products;
        window.SHOPSEY_CATALOG_SOURCE = 'firebase-stale-cache';
        window.SHOPSEY_CATALOG_ACCESS = 'retail';
        window.SHOPSEY_REMOTE_CATALOG = true;
        return { configured: false, cached: true, stale: true, productCount: cached.products.length, error: error.message };
      }
      window.SHOPSEY_CATALOG_SOURCE = 'local';
      window.SHOPSEY_CATALOG_ACCESS = 'retail';
      if (!window.SHOPSEY_FIREBASE) window.SHOPSEY_PRODUCTS = fallback;
      return { configured: false, productCount: window.SHOPSEY_PRODUCTS?.length || 0, access: 'retail', error: error.message };
    }
  })();



  window.SHOPSEY_FIREBASE_READY = ready;
  ready.finally(() => {
    window.SHOPSEY_CATALOG_READY = true;
    window.dispatchEvent(new CustomEvent('shopsey-firebase-ready'));
    window.dispatchEvent(new CustomEvent('shopsey-catalog-ready'));
  });
})();