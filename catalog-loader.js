/* SHOP SEY public catalogue loader.
   Firebase remains the source of truth. A short browser cache avoids a Firestore collection
   read on every page navigation while keeping product changes fresh shortly after saves. */
(() => {
  const CACHE_KEY = 'shopsey_catalog_cache_v3';
  const CACHE_TTL = 180000;      // 3 minutes
  const MAX_STALE = 21600000;    // 6 hours for temporary offline fallback
  const fallback = Array.isArray(window.SHOPSEY_PRODUCTS) ? window.SHOPSEY_PRODUCTS : [];
  window.SHOPSEY_CATALOG_SOURCE = 'loading';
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
  window.SHOPSEY_INVALIDATE_CATALOG_CACHE = () => {
    try { localStorage.removeItem(CACHE_KEY); } catch {}
  };

  const ready = (async () => {
    let cached = readCache();
    try {
      const response = await fetch('/.netlify/functions/public-config', { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('Public configuration is not available yet.');
      const config = await response.json();
      if (!config.firebase?.apiKey || !config.firebase?.projectId) throw new Error('Firebase has not been configured.');

      const [appSdk, dbSdk, authSdk] = await Promise.all([
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js'),
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js')
      ]);
      const app = appSdk.getApps().length ? appSdk.getApp() : appSdk.initializeApp(config.firebase);
      const db = dbSdk.getFirestore(app);
      const auth = authSdk.getAuth(app);
      window.SHOPSEY_FIREBASE = { app, db, auth, firestore: dbSdk, authSdk };

      if (cached && Date.now() - cached.savedAt <= CACHE_TTL) {
        window.SHOPSEY_PRODUCTS = cached.products;
        window.SHOPSEY_REMOTE_CATALOG = true;
        window.SHOPSEY_CATALOG_SOURCE = 'firebase-cache';
        return { configured: true, cached: true, productCount: cached.products.length };
      }

      const snapshot = await dbSdk.getDocs(
        dbSdk.query(dbSdk.collection(db, 'products'), dbSdk.where('active', '==', true))
      );
      const remoteProducts = snapshot.docs.map(doc => {
        const product = doc.data();
        return { id: doc.id, ...product, video: product.video || product.videoUrl || '' };
      });
      // Successful Firebase query is authoritative, including an intentionally empty catalogue.
      window.SHOPSEY_PRODUCTS = remoteProducts;
      window.SHOPSEY_REMOTE_CATALOG = true;
      window.SHOPSEY_CATALOG_SOURCE = 'firebase';
      writeCache(remoteProducts);
      return { configured: true, cached: false, productCount: remoteProducts.length };
    } catch (error) {
      console.info('[SHOP SEY] Catalogue loading used a local fallback:', error.message);
      window.SHOPSEY_FIREBASE = window.SHOPSEY_FIREBASE || null;
      window.SHOPSEY_REMOTE_CATALOG = false;
      if (cached && Date.now() - cached.savedAt <= MAX_STALE) {
        window.SHOPSEY_PRODUCTS = cached.products;
        window.SHOPSEY_CATALOG_SOURCE = 'firebase-stale-cache';
        window.SHOPSEY_REMOTE_CATALOG = true;
        return { configured: false, cached: true, stale: true, productCount: cached.products.length, error: error.message };
      }
      window.SHOPSEY_CATALOG_SOURCE = window.SHOPSEY_FIREBASE ? 'firebase-error' : 'local';
      if (!window.SHOPSEY_FIREBASE) window.SHOPSEY_PRODUCTS = fallback;
      return { configured: false, productCount: window.SHOPSEY_PRODUCTS?.length || 0, error: error.message };
    }
  })();

  window.SHOPSEY_FIREBASE_READY = ready;
  ready.finally(() => {
    window.SHOPSEY_CATALOG_READY = true;
    window.dispatchEvent(new CustomEvent('shopsey-firebase-ready'));
    window.dispatchEvent(new CustomEvent('shopsey-catalog-ready'));
  });
})();