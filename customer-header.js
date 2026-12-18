/* Customer-only header identity. It deliberately uses the named customerAuth app,
   never the default Firebase auth session used by the administrator dashboard. */
(() => {
  const link = document.querySelector('[data-customer-header]');
  if (!link) return;
  const nameNode = link.querySelector('[data-customer-header-name]');
  let unsubscribe = null;

  function firstName(user, data) {
    const saved = String(data?.profile?.firstName || '').trim();
    if (saved) return saved.split(/\s+/)[0];
    const display = String(user?.displayName || '').trim();
    if (display) return display.split(/\s+/)[0];
    return 'My account';
  }
  function show(user) {
    if (!user) {
      link.hidden = true;
      link.setAttribute('aria-hidden', 'true');
      if (nameNode) nameNode.textContent = '';
      return;
    }
    if (nameNode) nameNode.textContent = firstName(user, window.SHOPSEY_CUSTOMER_DATA);
    link.hidden = false;
    link.setAttribute('aria-hidden', 'false');
    link.setAttribute('aria-label', `Your account, ${firstName(user, window.SHOPSEY_CUSTOMER_DATA)}`);
  }

  window.addEventListener('shopsey-customer-data', event => {
    const user = window.SHOPSEY_FIREBASE?.customerAuth?.currentUser || null;
    show(user);
  });

  async function initialise() {
    if (!window.SHOPSEY_FIREBASE && window.SHOPSEY_FIREBASE_READY) await window.SHOPSEY_FIREBASE_READY.catch(() => {});
    if (!window.SHOPSEY_FIREBASE) {
      await Promise.race([
        new Promise(resolve => window.addEventListener('shopsey-firebase-ready', resolve, { once: true })),
        new Promise(resolve => setTimeout(resolve, 9000))
      ]);
    }
    const firebase = window.SHOPSEY_FIREBASE;
    if (!firebase?.customerAuth || !firebase?.authSdk) return show(null);
    unsubscribe?.();
    unsubscribe = firebase.authSdk.onAuthStateChanged(firebase.customerAuth, user => show(user));
    show(firebase.customerAuth.currentUser);
  }
  initialise().catch(() => show(null));
})();
