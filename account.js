await (window.SHOPSEY_FIREBASE_READY || Promise.resolve());
const $ = id => document.getElementById(id);
const money = value => `GH₵${Number(value || 0).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let mode = 'signin';
let firebase = window.SHOPSEY_FIREBASE;

function feedback(message, success = false) {
  const el = $('account-feedback');
  if (!el) return;
  el.textContent = message || '';
  el.classList.toggle('success', success);
}
function setMode(next) {
  mode = next;
  document.querySelectorAll('[data-account-mode]').forEach(button => button.classList.toggle('active', button.dataset.accountMode === mode));
  $('account-auth-title').textContent = mode === 'signin' ? 'Sign in' : 'Create your account';
  $('account-auth-intro').textContent = mode === 'signin' ? 'Use the email address and password linked to your account.' : 'Create an account to keep your SHOP SEY orders together.';
  $('account-submit').textContent = mode === 'signin' ? 'Sign in' : 'Create account';
  $('account-password').autocomplete = mode === 'signin' ? 'current-password' : 'new-password';
  feedback('');
}
function renderOrders(orders) {
  if (!orders.length) {
    $('order-history-content').innerHTML = '<div class="history-empty"><i class="fa-regular fa-clipboard"></i><h3>No paid orders yet</h3><p>Your confirmed SHOP SEY purchases will appear here.</p><a class="text-link" href="shop.html">Browse the collection</a></div>';
    return;
  }
  $('order-history-content').innerHTML = orders.map(order => {
    const items = (order.items || []).map(item => `<div class="account-order-item"><img src="${escapeHTML(item.image || '')}" alt=""><div><strong>${escapeHTML(item.name)}</strong><small>${escapeHTML(item.size || 'One size')} · ${escapeHTML(item.colour || 'Standard')} · Qty ${Number(item.quantity || 1)}</small></div><span>${money(Number(item.price || 0) * Number(item.quantity || 1))}</span></div>`).join('');
    const date = order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-GH',{day:'numeric',month:'long',year:'numeric'}) : 'Date not available';
    return `<article class="account-order-card"><div class="account-order-header"><div><small>Order reference</small><strong>${escapeHTML(order.orderNumber || '')}</strong></div><span>${escapeHTML(order.orderStatus || 'Order received')}</span></div><div class="account-order-meta"><span>${date}</span><span>${escapeHTML(order.city || '')}${order.city ? ' · ' : ''}${escapeHTML(order.country || 'Ghana')}</span><strong>${money(order.amountPaid)}</strong></div><div class="account-order-items">${items}</div><div class="account-order-footer"><span>Paid via Paystack</span><a href="track-order.html">Track order <i class="fa-solid fa-arrow-right-long"></i></a></div></article>`;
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
function setSignedIn(user) {
  $('account-auth-card').hidden = true;
  $('account-signout').hidden = false;
  $('order-history-panel').classList.add('is-authenticated');
  $('account-auth-intro').textContent = `Signed in as ${user.email || 'your SHOP SEY account'}.`;
  loadOrders(user).catch(error => { $('order-history-content').innerHTML = `<p class="account-auth-feedback">${escapeHTML(error.message)}</p>`; });
}
function setSignedOut() {
  $('account-auth-card').hidden = false;
  $('account-signout').hidden = true;
  $('order-history-panel').classList.remove('is-authenticated');
  $('order-history-content').innerHTML = '<div class="history-empty"><i class="fa-regular fa-clipboard"></i><h3>Sign in to see your purchases</h3><p>Your confirmed SHOP SEY orders will appear here.</p><a class="text-link" href="shop.html">Browse the collection</a></div>';
}

document.addEventListener('DOMContentLoaded', () => {
  $('year').textContent = new Date().getFullYear();
  document.querySelectorAll('[data-account-mode]').forEach(button => button.addEventListener('click', () => setMode(button.dataset.accountMode)));
  if (!firebase?.auth || !firebase?.authSdk) {
    feedback('Customer accounts are not connected yet. Please contact SHOP SEY or track a guest order.');
    $('account-submit').disabled = true;
  } else {
    const sdk = firebase.authSdk;
    sdk.onAuthStateChanged(firebase.auth, user => user ? setSignedIn(user) : setSignedOut());
  }
  $('account-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (!firebase?.auth) return feedback('Customer accounts are not connected yet.');
    const button = $('account-submit');
    button.disabled = true;
    button.textContent = mode === 'signin' ? 'Signing in…' : 'Creating account…';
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
    } finally {
      button.disabled = false;
      button.textContent = mode === 'signin' ? 'Sign in' : 'Create account';
    }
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
});
