const $ = id => document.getElementById(id);
const money = value => `GH₵${Number(value || 0).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let mode = 'signin';
let signupCodeRequested = false;
let signupEmail = '';
let authStateVersion = 0;
let firebase = window.SHOPSEY_FIREBASE;
let customerAuth = firebase?.customerAuth;
let accountData = window.SHOPSEY_CUSTOMER_DATA || { profile:{}, addresses:[], savedCart:[], wishlistIds:[] };

function feedback(message, success = false, target = 'account-feedback') {
  const el = $(target); if (!el) return;
  el.textContent = message || ''; el.classList.toggle('success', success);
}
function setMode(next) {
  mode = next === 'signup' ? 'signup' : 'signin';
  signupCodeRequested = false;
  signupEmail = '';
  const signup = mode === 'signup';
  document.querySelectorAll('[data-account-mode]').forEach(button => button.classList.toggle('active', button.dataset.accountMode === mode));
  $('account-auth-title').textContent = signup ? 'Create your account' : 'Sign in';
  $('account-auth-intro').textContent = signup ? 'Create an account to save your cart, addresses and orders.' : 'Welcome back. Enter your details below.';
  $('account-signup-fields').hidden = !signup;
  $('account-confirm-password-wrap').hidden = !signup;
  $('account-verification-wrap').hidden = true;
  $('account-signin-links').hidden = signup;
  $('account-signup-links').hidden = !signup;
  $('account-submit').textContent = signup ? 'Send verification code' : 'Sign in';
  $('account-password').autocomplete = signup ? 'new-password' : 'current-password';
  $('account-email').autocomplete = signup ? 'off' : 'username';
  $('account-reset').hidden = signup;
  $('account-verification-code').value = '';
  $('account-resend-code').hidden = true;
  feedback('');
}
function showSignupCodeStep() {
  signupCodeRequested = true;
  signupEmail = $('account-email').value.trim().toLowerCase();
  $('account-verification-wrap').hidden = false;
  $('account-verification-code').focus();
  $('account-submit').textContent = 'Verify & create account';
  $('account-resend-code').hidden = false;
}
async function postAccountFunction(path, body) {
  const response = await fetch(`/.netlify/functions/${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'We could not complete that request. Please try again.');
  return result;
}
async function validateCustomerSession(user) {
  const token = await user.getIdToken();
  const response = await fetch('/.netlify/functions/customer-account', {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || 'This account cannot be used for customer sign-in.');
    error.status = response.status;
    throw error;
  }
  return result;
}
function renderOrders(orders) {
  if (!orders.length) {
    $('order-history-content').innerHTML = '<div class="history-empty"><i class="fa-regular fa-clipboard"></i><h3>No paid orders yet</h3><p>Your confirmed SHOP SEY purchases will appear here. Guest purchases made with this same email will also appear when they are linked to your account.</p><a class="text-link" href="shop.html">Browse the collection</a></div>';
    return;
  }
  $('order-history-content').innerHTML = orders.map(order => {
    const items = (order.items || []).map(item => `<div class="account-order-item"><img src="${escapeHTML(item.image || '')}" alt=""><div><strong>${escapeHTML(item.name)}</strong><small>${order.orderType === 'wholesale' ? 'Wholesale supply' : escapeHTML(item.size || 'One size')} · ${escapeHTML(item.colourLabel || item.colour || (order.orderType === 'wholesale' ? 'SHOP SEY selected assortment' : 'Standard'))} · Qty ${Number(item.quantity || 1)}</small>${item.wholesalePackDescription ? `<small>${escapeHTML(item.wholesalePackDescription)}</small>` : ''}</div><span>${money(Number(item.price || 0) * Number(item.quantity || 1))}</span></div>`).join('');
    const date = order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-GH',{day:'numeric',month:'long',year:'numeric'}) : 'Date not available';
    const query = `?order=${encodeURIComponent(order.orderNumber || '')}&email=${encodeURIComponent(customerAuth?.currentUser?.email || '')}`;
    return `<article class="account-order-card"><div class="account-order-header"><div><small>${order.orderType === 'wholesale' ? 'Wholesale order' : 'Order reference'}</small><strong>${escapeHTML(order.orderNumber || '')}</strong></div><span>${escapeHTML(order.orderStatus || 'Order received')}</span></div><div class="account-order-meta"><span>${date}</span><span>${escapeHTML(order.city || '')}${order.city ? ' · ' : ''}${escapeHTML(order.country || 'Ghana')}</span><strong>${money(order.amountPaid)}</strong></div><div class="account-order-items">${items}</div><div class="account-order-footer"><span>Paid via Paystack</span><a href="track-order.html${query}">Track order <i class="fa-solid fa-arrow-right-long"></i></a></div></article>`;
  }).join('');
}
async function loadOrders(user) {
  $('order-history-content').innerHTML = '<p class="account-loading">Loading your orders…</p>';
  const token = await user.getIdToken();
  const response = await fetch('/.netlify/functions/customer-orders', {headers:{Authorization:`Bearer ${token}`,Accept:'application/json'}});
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Your order history could not be loaded.');
  renderOrders(result.orders || []);
}
function currentAccountApi() {
  if (!window.SHOPSEY_CUSTOMER_ACCOUNT) throw new Error('Your account is still loading. Please try again in a moment.');
  return window.SHOPSEY_CUSTOMER_ACCOUNT;
}
function renderWishlist() {
  const host = $('account-wishlist-products'); if (!host) return;
  const ids = window.SHOPSEY?.getWishlist?.() || accountData.wishlistIds || [];
  const items = ids.map(id => window.SHOPSEY?.getProduct?.(id)).filter(Boolean);
  host.innerHTML = items.map(item => window.SHOPSEY.cardMarkup(item)).join('');
  $('account-wishlist-empty').hidden = items.length > 0;
}
function renderAddresses() {
  const host = $('account-address-list'); if (!host) return;
  const addresses = accountData.addresses || [];
  if (!addresses.length) {
    host.innerHTML = '<div class="account-list-empty"><i class="fa-solid fa-location-dot"></i><div><strong>No saved addresses</strong><p>Add a delivery address to make your next checkout quicker.</p></div></div>';
    return;
  }
  host.innerHTML = addresses.map(address => `<article class="account-address-card"><div class="account-address-card-main"><div class="account-address-card-title"><strong>${escapeHTML(address.label || 'Address')}</strong>${address.isDefault ? '<span class="account-default-badge">Default</span>' : ''}</div><strong>${escapeHTML(address.firstName || '')} ${escapeHTML(address.lastName || '')}</strong><p>${escapeHTML(address.address || '')}<br>${escapeHTML(address.city || '')}, ${escapeHTML(address.region || '')}<br>${escapeHTML(address.phone || '')}</p></div><div class="account-address-actions"><button type="button" data-address-edit="${escapeHTML(address.id)}">Edit</button><button type="button" data-address-delete="${escapeHTML(address.id)}">Remove</button>${!address.isDefault ? `<button type="button" data-address-default="${escapeHTML(address.id)}">Make default</button>` : ''}</div></article>`).join('');
}
function renderSavedCart() {
  const host = $('account-saved-cart'); if (!host) return;
  const cart = window.SHOPSEY?.getCart?.() || accountData.savedCart || [];
  if (!cart.length) {
    host.innerHTML = '<div class="account-list-empty"><i class="fa-solid fa-cart-shopping"></i><div><strong>Your saved cart is empty</strong><p>Add something you love and it will be kept with your account.</p><a class="text-link" href="shop.html">Shop the collection</a></div></div>';
    return;
  }
  host.innerHTML = `${cart.map(line => { const product = window.SHOPSEY?.getProduct?.(line.id); if (!product) return ''; const variant = (product.variants || []).find(item => String(item.name || '').toLowerCase() === String(line.colour || '').toLowerCase()); const legacyMulti = variant && (variant.isColorSet || variant.colorSetId || variant.breakdown || (Array.isArray(variant.setColors) && variant.setColors.length)); const optionLabel = variant?.displayName || (legacyMulti ? `Multicolour ${(product.variants || []).indexOf(variant) + 1}` : line.colour) || 'Standard'; const optionImage = variant?.images?.[0]?.url || variant?.images?.[0] || product.images?.[0] || ''; return `<article class="account-saved-cart-line"><img src="${escapeHTML(optionImage)}" alt=""><div><strong>${escapeHTML(product.name)}</strong><small>${escapeHTML(line.size || 'One size')} · ${escapeHTML(optionLabel)} · Qty ${Number(line.quantity || 1)}</small></div><span>${money(product.price * line.quantity)}</span></article>`; }).join('')}<div class="account-saved-cart-total"><span>Cart subtotal</span><strong>${money(cart.reduce((sum,line)=>sum+(Number(window.SHOPSEY?.getProduct?.(line.id)?.price||0)*Number(line.quantity||1)),0))}</strong></div><a href="checkout.html" class="button button-dark">Continue to checkout</a>`;
}
function renderAccountData(data) {
  accountData = data || { profile:{}, addresses:[], savedCart:[], wishlistIds:[] };
  const user = customerAuth?.currentUser;
  const name = [accountData.profile?.firstName, accountData.profile?.lastName].filter(Boolean).join(' ');
  $('customer-welcome-name').textContent = name ? `Hello, ${name}` : 'Welcome to your account';
  $('customer-welcome-email').textContent = user?.email || accountData.email || '';
  $('account-profile-email').value = user?.email || accountData.email || '';
  const profileForm = $('account-profile-form');
  if (profileForm) {
    profileForm.elements.firstName.value = accountData.profile?.firstName || '';
    profileForm.elements.lastName.value = accountData.profile?.lastName || '';
    profileForm.elements.phone.value = accountData.profile?.phone || '';
  }
  renderAddresses(); renderWishlist(); renderSavedCart();
}
function setSignedIn(user, serverData = null) {
  $('account-session-loading').hidden = true;
  $('account-auth-card').hidden = true;
  $('account-benefits').hidden = true;
  $('customer-dashboard').hidden = false;
  $('account-layout').classList.add('is-signed-in');
  $('account-signout').hidden = false;
  renderAccountData(serverData || window.SHOPSEY_CUSTOMER_DATA || accountData);
  loadOrders(user).catch(error => { $('order-history-content').innerHTML = `<p class="account-auth-feedback">We couldn't load your order history right now. Please refresh this page and try again. ${escapeHTML(error.message || '')}</p>`; });
}
function setSignedOut() {
  $('account-session-loading').hidden = true;
  $('account-auth-card').hidden = false;
  $('account-benefits').hidden = false;
  $('customer-dashboard').hidden = true;
  $('account-layout').classList.remove('is-signed-in');
  $('account-signout').hidden = true;
  $('order-history-content')?.replaceChildren();
}
function showAccountTab(tab) {
  document.querySelectorAll('[data-customer-tab]').forEach(button => button.classList.toggle('active', button.dataset.customerTab === tab));
  document.querySelectorAll('.customer-account-panel').forEach(panel => {
    const active = panel.id === `customer-panel-${tab}`;
    panel.hidden = !active; panel.classList.toggle('active', active);
  });
}
function resetAddressForm() {
  const form = $('account-address-form'); form.reset(); form.elements.id.value = '';
  $('address-form-title').textContent = 'Add a new address';
  $('cancel-address-edit').hidden = true;
  feedback('', false, 'address-feedback');
}

async function waitForCustomerAuth() {
  if (window.SHOPSEY_FIREBASE?.customerAuth) {
    firebase = window.SHOPSEY_FIREBASE;
    customerAuth = firebase.customerAuth;
    return customerAuth;
  }
  const readyEvent = new Promise(resolve => window.addEventListener('shopsey-firebase-ready', resolve, { once: true }));
  const waiters = [readyEvent, new Promise(resolve => window.setTimeout(resolve, 8000))];
  if (window.SHOPSEY_FIREBASE_READY && typeof window.SHOPSEY_FIREBASE_READY.then === 'function') {
    waiters.push(window.SHOPSEY_FIREBASE_READY.catch(() => null));
  }
  await Promise.race(waiters);
  firebase = window.SHOPSEY_FIREBASE;
  customerAuth = firebase?.customerAuth || null;
  if (!customerAuth || !firebase?.authSdk) throw new Error('Customer accounts are temporarily unavailable. Please refresh and try again.');
  return customerAuth;
}

async function init() {
  $('year').textContent = new Date().getFullYear();
  const authReady = waitForCustomerAuth();
  document.querySelectorAll('[data-account-mode]').forEach(button => button.addEventListener('click', () => setMode(button.dataset.accountMode)));
  const requestedMode = new URLSearchParams(location.search).get('mode');
  if (requestedMode === 'signup') setMode('signup');

  // Attach the account UI immediately. Do not wait for customer profile sync or a
  // Firestore request before enabling the sign-in/create-account controls.
  authReady.then(() => {
    firebase.authSdk.onAuthStateChanged(customerAuth, async user => {
      const run = ++authStateVersion;
      if (!user) { setSignedOut(); return; }
      $('account-auth-card').hidden = true;
      $('account-benefits').hidden = true;
      $('customer-dashboard').hidden = true;
      $('account-session-loading').hidden = false;
      try {
        const customerData = await validateCustomerSession(user);
        if (run !== authStateVersion) return;
        setSignedIn(user, customerData);
      } catch (error) {
        if (run !== authStateVersion) return;
        if (error.status === 403) {
          await firebase.authSdk.signOut(customerAuth).catch(() => {});
          setSignedOut();
          feedback('This email is reserved for SHOP SEY administration. Please use a customer email address here.');
        } else {
          setSignedOut();
          feedback(error.message || 'We could not verify your account. Please try again.');
        }
      }
    });
  }).catch(error => {
    $('account-session-loading').hidden = true;
    $('account-auth-card').hidden = false;
    $('account-benefits').hidden = false;
    feedback(error.message || 'Customer accounts are temporarily unavailable. Please try again later.');
    $('account-submit').disabled = true;
  });

  $('account-email').addEventListener('input', () => {
    if (mode === 'signup' && signupCodeRequested && $('account-email').value.trim().toLowerCase() !== signupEmail) {
      signupCodeRequested = false;
      $('account-verification-wrap').hidden = true;
      $('account-verification-code').value = '';
      $('account-submit').textContent = 'Send verification code';
      feedback('Email changed. Send a new verification code to this address.');
    }
  });

  async function sendSignupCode(button) {
    const email = $('account-email').value.trim().toLowerCase();
    const firstName = $('account-first-name').value.trim();
    const lastName = $('account-last-name').value.trim();
    if (!firstName || !lastName) throw new Error('Please enter your first and last name.');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
    if ($('account-password').value.length < 6) throw new Error('Your password must contain at least 6 characters.');
    if ($('account-password').value !== $('account-password-confirm').value) throw new Error('Your passwords do not match.');
    button.disabled = true; button.textContent = 'Sending code…';
    try {
      const result = await postAccountFunction('customer-signup-code', { email, firstName, lastName });
      showSignupCodeStep();
      feedback(result.message || 'A six-digit code has been sent to your email. Enter it below to finish creating your account.', true);
    } finally { button.disabled = false; button.textContent = signupCodeRequested ? 'Verify & create account' : 'Send verification code'; }
  }

  $('account-form').addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('account-submit');
    const email = $('account-email').value.trim().toLowerCase();
    const password = $('account-password').value;
    try {
      await authReady;
      if (mode === 'signin') {
        button.disabled = true; button.textContent = 'Signing in…';
        await firebase.authSdk.signInWithEmailAndPassword(customerAuth, email, password);
        // The auth-state listener validates that this is a customer identity, not an admin identity.
      } else if (!signupCodeRequested) {
        await sendSignupCode(button);
        return;
      } else {
        if (email !== signupEmail) throw new Error('The email address changed. Please request a new verification code.');
        const code = $('account-verification-code').value.trim();
        if (!/^\d{6}$/.test(code)) throw new Error('Enter the six-digit code sent to your email.');
        if (password !== $('account-password-confirm').value) throw new Error('Your passwords do not match.');
        button.disabled = true; button.textContent = 'Verifying…';
        const result = await postAccountFunction('customer-verify-signup', {
          email, code, password,
          firstName: $('account-first-name').value.trim(),
          lastName: $('account-last-name').value.trim()
        });
        await firebase.authSdk.signInWithCustomToken(customerAuth, result.customToken);
        feedback('Your email is verified. Your SHOP SEY account is ready.', true);
      }
    } catch (error) {
      const messages = {
        'auth/invalid-credential': "We couldn't sign you in. If you haven't created an account yet, choose Create account. Otherwise, check your email address and password.",
        'auth/user-not-found': 'No customer account was found with this email. Please choose Create account to register first.',
        'auth/wrong-password': 'That password does not match this email address. Check it or use Forgot password.',
        'auth/weak-password': 'Your password is too short. Use at least 6 characters.',
        'auth/invalid-email': 'That email address is not valid. Check the spelling and try again.',
        'auth/too-many-requests': 'Too many attempts. Please wait a little and try again.'
      };
      feedback(messages[error.code] || (mode === 'signup' ? (error.message || 'We could not create your account. Check the details and try again.') : (error.message || 'We could not sign you in. Check your details and try again.')));
    } finally {
      button.disabled = false;
      button.textContent = mode === 'signin' ? 'Sign in' : signupCodeRequested ? 'Verify & create account' : 'Send verification code';
    }
  });

  $('account-resend-code').addEventListener('click', async () => {
    const button = $('account-resend-code');
    const email = $('account-email').value.trim().toLowerCase();
    if (email !== signupEmail) return feedback('Email changed. Please request a new code.');
    button.disabled = true; button.textContent = 'Sending…';
    try {
      const result = await postAccountFunction('customer-signup-code', {
        email, firstName: $('account-first-name').value.trim(), lastName: $('account-last-name').value.trim()
      });
      feedback(result.message || 'A new code has been sent.', true);
    } catch (error) { feedback(error.message); }
    finally { button.disabled = false; button.textContent = 'Send a new code'; }
  });

  $('account-reset').addEventListener('click', async () => {
    try { await authReady; } catch (error) { return feedback(error.message); }
    const email = $('account-email').value.trim().toLowerCase();
    if (!email) return feedback('Enter your customer account email address first.');
    try { await firebase.authSdk.sendPasswordResetEmail(customerAuth, email); feedback('Password reset instructions have been sent to your email.', true); }
    catch (error) { feedback(error.message || 'We could not send the reset email.'); }
  });
  $('account-signout').addEventListener('click', async () => {
    try { await authReady; await firebase.authSdk.signOut(customerAuth); feedback('You have signed out.', true); }
    catch (error) { feedback(error.message || 'Could not sign out.'); }
  });

  document.querySelectorAll('[data-customer-tab]').forEach(button => button.addEventListener('click', () => showAccountTab(button.dataset.customerTab)));
  $('account-profile-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget, button = form.querySelector('button[type="submit"]'); button.disabled = true; button.textContent = 'Saving…';
    try {
      const profile = { firstName: form.elements.firstName.value.trim(), lastName: form.elements.lastName.value.trim(), phone: form.elements.phone.value.trim() };
      accountData = await currentAccountApi().save({ profile });
      renderAccountData(accountData); feedback('Your personal details have been saved.', true, 'profile-feedback');
    } catch (error) { feedback(error.message, false, 'profile-feedback'); }
    finally { button.disabled = false; button.textContent = 'Save personal details'; }
  });
  $('account-address-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget, data = new FormData(form), button = form.querySelector('button[type="submit"]');
    button.disabled = true; button.textContent = 'Saving…';
    try {
      const addresses = [...(accountData.addresses || [])];
      const id = String(data.get('id') || (crypto.randomUUID ? crypto.randomUUID() : `address-${Date.now()}`));
      const address = { id, label:data.get('label'), firstName:data.get('firstName'), lastName:data.get('lastName'), phone:data.get('phone'), address:data.get('address'), city:data.get('city'), region:data.get('region'), country:'Ghana', isDefault:data.get('isDefault') === 'on' || addresses.length === 0 };
      if (address.isDefault) addresses.forEach(item => item.isDefault = false);
      const index = addresses.findIndex(item => item.id === id);
      if (index >= 0) addresses[index] = address; else addresses.push(address);
      accountData = await currentAccountApi().save({ addresses });
      renderAddresses(); resetAddressForm(); feedback('Your delivery address has been saved.', true, 'address-feedback');
    } catch (error) { feedback(error.message, false, 'address-feedback'); }
    finally { button.disabled = false; button.textContent = 'Save address'; }
  });
  $('cancel-address-edit').addEventListener('click', resetAddressForm);
  $('account-address-list').addEventListener('click', async event => {
    const edit = event.target.closest('[data-address-edit]'), remove = event.target.closest('[data-address-delete]'), setDefault = event.target.closest('[data-address-default]');
    const id = edit?.dataset.addressEdit || remove?.dataset.addressDelete || setDefault?.dataset.addressDefault;
    if (!id) return;
    const addresses = [...(accountData.addresses || [])];
    const index = addresses.findIndex(item => item.id === id); if (index < 0) return;
    if (edit) {
      const address = addresses[index], form = $('account-address-form');
      Object.entries(address).forEach(([key,value]) => { if (form.elements[key]) { if (form.elements[key].type === 'checkbox') form.elements[key].checked = Boolean(value); else form.elements[key].value = value || ''; } });
      $('address-form-title').textContent = 'Edit delivery address'; $('cancel-address-edit').hidden = false;
      form.scrollIntoView({ behavior:'smooth', block:'start' }); return;
    }
    if (remove && !confirm('Remove this saved address?')) return;
    if (remove) addresses.splice(index, 1);
    if (setDefault) addresses.forEach((item, i) => item.isDefault = i === index);
    if (addresses.length && !addresses.some(item => item.isDefault)) addresses[0].isDefault = true;
    try { accountData = await currentAccountApi().save({ addresses }); renderAddresses(); }
    catch (error) { feedback(error.message, false, 'address-feedback'); }
  });
  window.addEventListener('shopsey-customer-data', event => {
    if (!event.detail) return;
    renderAccountData(event.detail);
  });
  window.addEventListener('shopsey-catalog-ready', () => { renderWishlist(); renderSavedCart(); });
  window.addEventListener('shopsey-wishlist-changed', () => renderWishlist());
  window.addEventListener('shopsey-cart-changed', () => renderSavedCart());
}
document.addEventListener('DOMContentLoaded', init);
