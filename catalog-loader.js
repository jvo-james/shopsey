/* Public Firebase catalogue loader. Firebase web config is public by design; access is governed by Firestore rules. */
(async () => {
  const fallback = Array.isArray(window.SHOPSEY_PRODUCTS) ? window.SHOPSEY_PRODUCTS : [];
  window.SHOPSEY_CATALOG_SOURCE = 'loading';
  const ready = (async () => {
    try {
      const response = await fetch('/.netlify/functions/public-config', { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('Public configuration is not available yet.');
      const config = await response.json();
      if (!config.firebase || !config.firebase.apiKey || !config.firebase.projectId) throw new Error('Firebase has not been configured.');
      const [appSdk, dbSdk, authSdk] = await Promise.all([
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js'),
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js')
      ]);
      const app = appSdk.getApps().length ? appSdk.getApp() : appSdk.initializeApp(config.firebase);
      const db = dbSdk.getFirestore(app);
      const auth = authSdk.getAuth(app);
      window.SHOPSEY_FIREBASE = { app, db, auth, firestore: dbSdk, authSdk };
      const snapshot = await dbSdk.getDocs(dbSdk.query(dbSdk.collection(db, 'products'), dbSdk.where('active', '==', true)));
      const remoteProducts = snapshot.docs.map(doc => { const product = doc.data(); return { id: doc.id, ...product, video: product.video || product.videoUrl || '' }; });
      // A successful Firebase read is authoritative, including an intentionally empty catalogue.
      window.SHOPSEY_PRODUCTS = remoteProducts;
      window.SHOPSEY_REMOTE_CATALOG = true;
      window.SHOPSEY_CATALOG_SOURCE = 'firebase';
      return { configured: true, productCount: remoteProducts.length };
    } catch (error) {
      console.info('[SHOP SEY] Using the local catalogue until Firebase is configured:', error.message);
      window.SHOPSEY_FIREBASE = window.SHOPSEY_FIREBASE || null;
      window.SHOPSEY_REMOTE_CATALOG = false;
      window.SHOPSEY_CATALOG_SOURCE = window.SHOPSEY_FIREBASE ? 'firebase-error' : 'local';
      if (!window.SHOPSEY_FIREBASE) window.SHOPSEY_PRODUCTS = fallback;
      return { configured: false, productCount: fallback.length, error: error.message };
    }
  })();
  window.SHOPSEY_FIREBASE_READY = ready;
  await ready;
  window.SHOPSEY_CATALOG_READY = true;
  window.dispatchEvent(new CustomEvent('shopsey-firebase-ready'));
  window.dispatchEvent(new CustomEvent('shopsey-catalog-ready'));
})();
