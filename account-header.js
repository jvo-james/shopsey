(() => {
  const update = (user = window.SHOPSEY_FIREBASE?.customerAuth?.currentUser || null, data = window.SHOPSEY_CUSTOMER_DATA || null) => {
    const trigger = document.getElementById('checkout-account-trigger');
    const name = document.getElementById('checkout-account-name');
    if (!trigger) return;
    const signedIn = Boolean(user);
    const firstName = String(data?.profile?.firstName || user?.displayName?.trim().split(/\s+/)[0] || '').trim();
    if (name) {
      name.textContent = firstName;
      name.hidden = !signedIn || !firstName;
    }
    trigger.setAttribute('aria-label', signedIn ? (firstName ? `My account, ${firstName}` : 'My account') : 'Sign in to your account');
  };
  const attach = () => {
    const firebase = window.SHOPSEY_FIREBASE;
    if (!firebase?.customerAuth || !firebase?.authSdk || attach.done) return;
    attach.done = true;
    firebase.authSdk.onAuthStateChanged(firebase.customerAuth, user => update(user));
  };
  update();
  window.addEventListener('shopsey-customer-data', event => update(window.SHOPSEY_FIREBASE?.customerAuth?.currentUser || null, event.detail || null));
  window.addEventListener('shopsey-firebase-ready', attach);
  Promise.resolve(window.SHOPSEY_FIREBASE_READY).then(attach).catch(() => update(null, null));
})();
