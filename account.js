await (window.SHOPSEY_FIREBASE_READY || Promise.resolve());
await (window.SHOPSEY_CUSTOMER_READY || Promise.resolve());
const $ = id => document.getElementById(id);
const money = value => `GH₵${Number(value || 0).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let mode = 'signin';
let firebase = window.SHOPSEY_FIREBASE;
let accountData = window.SHOPSEY_CUSTOMER_DATA || { profile:{}, addresses:[], savedCart:[], wishlistIds:[] };

function feedback(message, success = false, target = 'account-feedback') {
  const el = $(target); if (!el) return;
  el.textContent = message || ''; el.classList.toggle('success', success);
}
function setMode(next) {
  mode = next;
  document.querySelectorAll('[data-account-mode]').forEach(button => button.classList.toggle('active', button.dataset.accountMode === mode));
  $('account-auth-title').textContent = mode === 'signin' ? 'Sign in' : 'Create your account';
  $('account-auth-intro').textContent = mode === 'signin' ? 'Use your email address and password to open your SHOP SEY account.' : 'Create an account and keep your favourites, cart and orders together.';
  $('account-submit').textContent = mode === 'signin' ? 'Sign in' : 'Create account';
  $('account-password').autocomplete = mode === 'signin' ? 'current-password' : 'new-password';
  feedback('');
}
function renderOrders(orders) {
  if (!orders.length) {
    $('order-history-content').innerHTML = '<div class="history-empty"><i class="fa-regular fa-clipboard"></i><h3>No paid orders yet</h3><p>Your confirmed SHOP SEY purchases will appear here. Guest purchases made with this same email will also appear when they are linked to your account.</p><a class="text-link" href="shop.html">Browse the collection</a></div>';
    return;
  }
  $('order-history-content').innerHTML = orders.map(order => {
    const items = (order.items || []).map(item => `<div class="account-order-item"><img src="${escapeHTML(item.image || '')}" alt=""><div><strong>${escapeHTML(item.name)}</strong><small>${escapeHTML(item.size || 'One size')} · ${escapeHTML(item.colour || 'Standard')} · Qty ${Number(item.quantity || 1)}</small></div><span>${money(Number(item.price || 0) * Number(item.quantity || 1))}</span></div>`).join('');
    const date = order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-GH',{day:'numeric',month:'long',year:'numeric'}) : 'Date not available';
    const query = `?order=${encodeURIComponent(order.orderNumber || '')}&email=${encodeURIComponent(firebase?.auth?.currentUser?.email || '')}`;
    return `<article class="account-order-card"><div class="account-order-header"><div><small>Order reference</small><strong>${escapeHTML(order.orderNumber || '')}</strong></div><span>${escapeHTML(order.orderStatus || 'Order received')}</span></div><div class="account-order-meta"><span>${date}</span><span>${escapeHTML(order.city || '')}${order.city ? ' · ' : ''}${escapeHTML(order.country || 'Ghana')}</span><strong>${money(order.amountPaid)}</strong></div><div class="account-order-items">${items}</div><div class="account-order-footer"><span>Paid via Paystack</span><a href="track-order.html${query}">Track order <i class="fa-solid fa-arrow-right-long"></i></a></div></article>`;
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
  host.innerHTML = `${cart.map(line => { const product = window.SHOPSEY?.getProduct?.(line.id); if (!product) return ''; return `<article class="account-saved-cart-line"><img src="${escapeHTML(product.images?.[0] || '')}" alt=""><div><strong>${escapeHTML(product.name)}</strong><small>${escapeHTML(line.size || 'One size')} · ${escapeHTML(line.colour || 'Standard')} · Qty ${Number(line.quantity || 1)}</small></div><span>${money(product.price * line.quantity)}</span></article>`; }).join('')}<div class="account-saved-cart-total"><span>Cart subtotal</span><strong>${money(cart.reduce((sum,line)=>sum+(Number(window.SHOPSEY?.getProduct?.(line.id)?.price||0)*Number(line.quantity||1)),0))}</strong></div><a href="checkout.html" class="button button-dark">Continue to checkout</a>`;
}
function renderAccountData(data) {
  accountData = data || { profile:{}, addresses:[], savedCart:[], wishlistIds:[] };
  const user = firebase?.auth?.currentUser;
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
function setSignedIn(user) {
  $('account-auth-card').hidden = true;
  $('account-benefits').hidden = true;
  $('customer-dashboard').hidden = false;
  $('account-layout').classList.add('is-signed-in');
  $('account-signout').hidden = false;
  renderAccountData(window.SHOPSEY_CUSTOMER_DATA || accountData);
  loadOrders(user).catch(error => { $('order-history-content').innerHTML = `<p class="account-auth-feedback">${escapeHTML(error.message)}</p>`; });
}
function setSignedOut() {
  $('account-auth-card').hidden = false;
  $('account-benefits').hidden = false;
  $('customer-dashboard').hidden = true;
  $('account-layout').classList.remove('is-signed-in');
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

async function init() {
  $('year').textContent = new Date().getFullYear();
  document.querySelectorAll('[data-account-mode]').forEach(button => button.addEventListener('click', () => setMode(button.dataset.accountMode)));
  const requestedMode = new URLSearchParams(location.search).get('mode');
  if (requestedMode === 'signup') setMode('signup');

  if (!firebase?.auth || !firebase?.authSdk) {
    feedback('Customer accounts are not connected yet. Please contact SHOP SEY or track a guest order.');
    $('account-submit').disabled = true;
  } else {
    firebase.authSdk.onAuthStateChanged(firebase.auth, user => user ? setSignedIn(user) : setSignedOut());
  }

  $('account-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (!firebase?.auth) return feedback('Customer accounts are not connected yet.');
    const button = $('account-submit'); button.disabled = true; button.textContent = mode === 'signin' ? 'Signing in…' : 'Creating account…';
    try {
      const email = $('account-email').value.trim().toLowerCase();
      const password = $('account-password').value;
      if (mode === 'signin') await firebase.authSdk.signInWithEmailAndPassword(firebase.auth, email, password);
      else await firebase.authSdk.createUserWithEmailAndPassword(firebase.auth, email, password);
      const user = firebase.auth.currentUser;
      if (user) {
        const token = await user.getIdToken();
        await fetch('/.netlify/functions/account-welcome', {method:'POST',headers:{Authorization:`Bearer ${token}`}}).catch(() => {});
      }
      feedback(mode === 'signin' ? 'You are signed in.' : 'Your account has been created.', true);
    } catch (error) {
      const messages = {
        'auth/invalid-credential':'The email address or password is incorrect.',
        'auth/email-already-in-use':'An account already exists with this email. Please sign in.',
        'auth/weak-password':'Use a password with at least 6 characters.',
        'auth/invalid-email':'Enter a valid email address.'
      };
      feedback(messages[error.code] || error.message || 'We could not sign you in. Please try again.');
    } finally { button.disabled = false; button.textContent = mode === 'signin' ? 'Sign in' : 'Create account'; }
  });

  $('account-reset').addEventListener('click', async () => {
    if (!firebase?.auth) return feedback('Customer accounts are not connected yet.');
    const email = $('account-email').value.trim().toLowerCase();
    if (!email) return feedback('Enter your email address first.');
    try { await firebase.authSdk.sendPasswordResetEmail(firebase.auth, email); feedback('Password reset instructions have been sent to your email.', true); }
    catch (error) { feedback(error.message || 'We could not send the reset email.'); }
  });
  $('account-signout').addEventListener('click', async () => {
    try { await firebase.authSdk.signOut(firebase.auth); feedback('You have signed out.', true); }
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
