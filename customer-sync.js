/* Customer-owned account data. The Firebase Admin SDK endpoint is the only writer;
   this keeps customer documents private from other signed-in customers. */
const CART_KEY = 'shopsey_cart_v1';
const WISHLIST_KEY = 'shopsey_wishlist_v1';
const CACHE_PREFIX = 'shopsey_customer_cache_v2_';
const CACHE_TTL = 5 * 60 * 1000;
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
let currentUser = null;
let applyingCloudData = false;
let syncTimer = null;
let activeData = null;
let readyResolve;
window.SHOPSEY_CUSTOMER_READY = new Promise(resolve => { readyResolve = resolve; });

function mergeCart(localCart, cloudCart) {
  const map = new Map();
  [...(cloudCart || []), ...(localCart || [])].forEach(line => {
    if (!line?.id) return;
    const key = [line.id, line.size || 'One size', line.colour || ''].join('::');
    const current = map.get(key);
    const quantity = Math.max(1, Math.min(20, Number(line.quantity || 1)));
    if (!current) map.set(key, { id: line.id, size: line.size || 'One size', colour: line.colour || '', quantity });
    else current.quantity = Math.max(current.quantity, quantity);
  });
  return [...map.values()].slice(0, 100);
}
function normalizeData(data = {}) {
  return {
    profile: data.profile || { firstName: '', lastName: '', phone: '' },
    addresses: Array.isArray(data.addresses) ? data.addresses : [],
    savedCart: Array.isArray(data.savedCart) ? data.savedCart : [],
    wishlistIds: Array.isArray(data.wishlistIds) ? data.wishlistIds : [],
    email: data.email || currentUser?.email || ''
  };
}
function cacheKey(uid) { return `${CACHE_PREFIX}${uid}`; }
async function request(method = 'GET', payload = null) {
  if (!currentUser) throw new Error('Sign in to use your SHOP SEY account.');
  const token = await currentUser.getIdToken();
  const response = await fetch('/.netlify/functions/customer-account', {
    method,
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, ...(payload ? { 'Content-Type': 'application/json' } : {}) },
    ...(payload ? { body: JSON.stringify(payload) } : {})
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Your account details could not be saved.');
  return result;
}
function expose(data) {
  activeData = normalizeData(data);
  window.SHOPSEY_CUSTOMER_DATA = activeData;
  window.dispatchEvent(new CustomEvent('shopsey-customer-data', { detail: activeData }));
  return activeData;
}
async function loadAccount(user) {
  currentUser = user;
  if (!user) {
    activeData = null;
    window.SHOPSEY_CUSTOMER_DATA = null;
    window.SHOPSEY_CUSTOMER_ACCOUNT = null;
    window.dispatchEvent(new CustomEvent('shopsey-customer-data', { detail: null }));
    return null;
  }

  let data = null;
  try {
    const cached = read(cacheKey(user.uid), null);
    if (cached && Number(cached.savedAt) && Date.now() - Number(cached.savedAt) < CACHE_TTL) {
      data = cached.data;
    } else {
      data = await request('GET');
      write(cacheKey(user.uid), { savedAt: Date.now(), data });
    }
  } catch (error) {
    console.warn('[SHOP SEY] Customer account sync unavailable:', error.message);
    const cached = read(cacheKey(user.uid), null);
    data = cached?.data || { email: user.email };
  }

  data = normalizeData(data);
  const localCart = read(CART_KEY, []);
  const localWishlist = read(WISHLIST_KEY, []);
  const mergedCart = mergeCart(localCart, data.savedCart);
  const mergedWishlist = [...new Set([...(data.wishlistIds || []), ...(localWishlist || [])])].slice(0, 200);
  applyingCloudData = true;
  try {
    if (window.SHOPSEY?.saveCart) window.SHOPSEY.saveCart(mergedCart);
    else write(CART_KEY, mergedCart);
    write(WISHLIST_KEY, mergedWishlist);
  } finally { applyingCloudData = false; }
  data.savedCart = mergedCart;
  data.wishlistIds = mergedWishlist;
  expose(data);

  window.SHOPSEY_CUSTOMER_ACCOUNT = {
    get: () => activeData,
    refresh: async () => { const fresh = await request('GET'); write(cacheKey(user.uid), { savedAt: Date.now(), data: fresh }); return expose(fresh); },
    save: async patch => {
      const result = await request('POST', patch);
      activeData = { ...activeData, ...Object.fromEntries(Object.entries(result).filter(([key]) => ['profile','addresses','savedCart','wishlistIds'].includes(key))) };
      write(cacheKey(user.uid), { savedAt: Date.now(), data: activeData });
      expose(activeData);
      return activeData;
    },
    syncNow: async () => {
      if (!currentUser) return;
      const payload = { savedCart: read(CART_KEY, []), wishlistIds: read(WISHLIST_KEY, []) };
      const result = await request('POST', payload);
      activeData = { ...activeData, savedCart: result.savedCart || payload.savedCart, wishlistIds: result.wishlistIds || payload.wishlistIds };
      write(cacheKey(user.uid), { savedAt: Date.now(), data: activeData });
      expose(activeData);
    }
  };
  // A single merge write keeps the remote account in step with items saved before sign-in.
  if (JSON.stringify(data.savedCart) !== JSON.stringify(normalizeData(read(cacheKey(user.uid), {}).data).savedCart) ||
      JSON.stringify(data.wishlistIds) !== JSON.stringify(normalizeData(read(cacheKey(user.uid), {}).data).wishlistIds)) {
    scheduleSync();
  }
  return activeData;
}
function scheduleSync() {
  if (!currentUser || applyingCloudData || !window.SHOPSEY_CUSTOMER_ACCOUNT) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => window.SHOPSEY_CUSTOMER_ACCOUNT?.syncNow().catch(error => console.warn('[SHOP SEY] Could not sync saved cart:', error.message)), 900);
}
window.addEventListener('shopsey-cart-changed', scheduleSync);
window.addEventListener('shopsey-wishlist-changed', scheduleSync);

try { await window.SHOPSEY_FIREBASE_READY; } catch {}
const firebase = window.SHOPSEY_FIREBASE;
if (!firebase?.auth || !firebase?.authSdk) {
  readyResolve(null);
} else {
  let resolved = false;
  firebase.authSdk.onAuthStateChanged(firebase.auth, async user => {
    try { await loadAccount(user); }
    finally { if (!resolved) { resolved = true; readyResolve(activeData); } }
  });
}
