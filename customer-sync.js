/* Customer-owned account data. The Firebase Admin SDK endpoint is the only writer;
   this keeps customer documents private from other signed-in customers. */
const CART_KEY = 'shopsey_cart_v1';
const WISHLIST_KEY = 'shopsey_wishlist_v1';
const CACHE_PREFIX = 'shopsey_customer_cache_v2_';
const CART_OWNER_KEY = 'shopsey_cart_owner_uid';
const CART_TOMBSTONES_KEY = 'shopsey_cart_removed_lines_v1';
const cartLineKey = line => [line?.id || '', line?.size || 'One size', line?.colour || ''].join('::');
function removedCartKeys(uid) { const all=read(CART_TOMBSTONES_KEY, {}); return new Set(Array.isArray(all?.[uid]) ? all[uid] : []); }
function clearRemovedCartKeys(uid) { const all=read(CART_TOMBSTONES_KEY, {}); if (all && Object.hasOwn(all, uid)) { delete all[uid]; write(CART_TOMBSTONES_KEY, all); } }
const CACHE_TTL = 5 * 60 * 1000;
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
let currentUser = null;
let applyingCloudData = false;
let syncTimer = null;
let activeData = null;
let readyResolve;
window.SHOPSEY_CUSTOMER_READY = new Promise(resolve => { readyResolve = resolve; });

function mergeCart(localCart, cloudCart, uid) {
  const map = new Map();
  const removed = removedCartKeys(uid);
  [...(cloudCart || []).filter(line => !removed.has(cartLineKey(line))), ...(localCart || [])].forEach(line => {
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
    email: data.email || currentUser?.email || '',
    role: String(data.role || 'customer').toLowerCase()
  };
}
function cacheKey(uid) { return `${CACHE_PREFIX}${uid}`; }
async function request(method = 'GET', payload = null) {
  if (!currentUser) throw new Error('Sign in to use your SHOP SEY account.');
  let tokenTimer;
  const token = await Promise.race([
    currentUser.getIdToken(),
    new Promise((_, reject) => { tokenTimer = setTimeout(() => reject(new Error('Your account authentication is taking too long.')), 6000); })
  ]).finally(() => clearTimeout(tokenTimer));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  let response;
  try {
    response = await fetch('/.netlify/functions/customer-account', {
      method,
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, ...(payload ? { 'Content-Type': 'application/json' } : {}) },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
      signal: controller.signal
    });
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('Your account is taking too long to load. Please try again.');
    throw error;
  } finally { clearTimeout(timeout); }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) { const error = new Error(result.error || 'Your account details could not be saved.'); error.status = response.status; throw error; }
  return result;
}
function expose(data) {
  activeData = normalizeData(data);
  window.SHOPSEY_CUSTOMER_DATA = activeData;
  window.dispatchEvent(new CustomEvent('shopsey-customer-data', { detail: activeData }));
  return activeData;
}
async function loadAccount(user) {
  if (!user) {
    // Do not leave one customer's saved cart or wishlist on a shared device.
    // Fresh guest shopping remains available after sign-out.
    if (currentUser) {
      write(CART_KEY, []);
      write(WISHLIST_KEY, []);
      write(CART_OWNER_KEY, 'guest');
      window.dispatchEvent(new CustomEvent('shopsey-cart-changed', { detail: [] }));
      window.dispatchEvent(new CustomEvent('shopsey-wishlist-changed', { detail: [] }));
    }
    currentUser = null;
    activeData = null;
    window.SHOPSEY_CUSTOMER_DATA = null;
    window.SHOPSEY_CUSTOMER_ACCOUNT = null;
    window.dispatchEvent(new CustomEvent('shopsey-customer-data', { detail: null }));
    return null;
  }

  const previousOwner = read(CART_OWNER_KEY, 'guest');
  const canUseLocalShoppingData = previousOwner === 'guest' || previousOwner === user.uid;
  if (!canUseLocalShoppingData) {
    // A different customer was using this browser. Their local shopping data must
    // not be merged into the newly signed-in customer's account.
    write(CART_KEY, []);
    write(WISHLIST_KEY, []);
  }
  write(CART_OWNER_KEY, user.uid);
  currentUser = user;
  const userUid = user.uid;

  let data = null;
  try {
    const cached = read(cacheKey(user.uid), null);
    if (cached && Number(cached.savedAt) && Date.now() - Number(cached.savedAt) < CACHE_TTL) {
      data = cached.data;
    } else {
      data = await request('GET');
      if (currentUser?.uid !== userUid) return null;
      write(cacheKey(user.uid), { savedAt: Date.now(), data });
    }
  } catch (error) {
    if (currentUser?.uid !== userUid) return null;
    console.warn('[SHOP SEY] Customer account sync unavailable:', error.message);
    if (error.status === 403) {
      try { await window.SHOPSEY_FIREBASE?.authSdk?.signOut(window.SHOPSEY_FIREBASE?.customerAuth); } catch {}
      activeData = null; window.SHOPSEY_CUSTOMER_DATA = null; window.SHOPSEY_CUSTOMER_ACCOUNT = null;
      window.dispatchEvent(new CustomEvent('shopsey-customer-data', { detail: null }));
      return null;
    }
    const cached = read(cacheKey(user.uid), null);
    data = cached?.data || { email: user.email };
  }

  if (currentUser?.uid !== userUid) return null;
  data = normalizeData(data);
  const localCart = canUseLocalShoppingData ? read(CART_KEY, []) : [];
  const localWishlist = canUseLocalShoppingData ? read(WISHLIST_KEY, []) : [];
  const mergedCart = mergeCart(localCart, data.savedCart, user.uid);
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
    refresh: async () => { if (currentUser?.uid !== user.uid) throw new Error('Please sign in again to refresh this account.'); const fresh = await request('GET'); if (currentUser?.uid !== user.uid) throw new Error('Your account changed while loading.'); write(cacheKey(user.uid), { savedAt: Date.now(), data: fresh }); return expose(fresh); },
    save: async patch => {
      if (currentUser?.uid !== user.uid) throw new Error('Please sign in again to save these details.');
      const result = await request('POST', patch);
      if (currentUser?.uid !== user.uid) throw new Error('Your account changed while saving.');
      activeData = { ...activeData, ...Object.fromEntries(Object.entries(result).filter(([key]) => ['profile','addresses','savedCart','wishlistIds'].includes(key))) };
      write(cacheKey(user.uid), { savedAt: Date.now(), data: activeData });
      expose(activeData);
      return activeData;
    },
    syncNow: async () => {
      clearTimeout(syncTimer);
      syncTimer = null;
      if (currentUser?.uid !== user.uid) return;
      const payload = { savedCart: read(CART_KEY, []), wishlistIds: read(WISHLIST_KEY, []) };
      const result = await request('POST', payload);
      if (currentUser?.uid !== user.uid) return;
      activeData = { ...activeData, savedCart: result.savedCart || payload.savedCart, wishlistIds: result.wishlistIds || payload.wishlistIds };
      clearRemovedCartKeys(user.uid);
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

async function waitForFirebase() {
  if (window.SHOPSEY_FIREBASE) return;
  if (window.SHOPSEY_FIREBASE_READY) {
    await Promise.race([window.SHOPSEY_FIREBASE_READY, new Promise(resolve => setTimeout(resolve, 8000))]);
    return;
  }
  await Promise.race([
    new Promise(resolve => window.addEventListener('shopsey-firebase-ready', resolve, { once: true })),
    new Promise(resolve => setTimeout(resolve, 8000))
  ]);
}

waitForFirebase().then(() => {
  const firebase = window.SHOPSEY_FIREBASE;
  if (!firebase?.customerAuth || !firebase?.authSdk) {
    readyResolve(null);
    return;
  }
  let resolved = false;
  firebase.authSdk.onAuthStateChanged(firebase.customerAuth, async user => {
    try { await loadAccount(user); }
    catch (error) { console.warn('[SHOP SEY] Customer sync failed:', error.message); }
    finally {
      // Resolve account hydration independently; checkout controls no longer wait
      // for this optional profile/address request to finish.
      if (!resolved) { resolved = true; readyResolve(activeData); }
    }
  });
}).catch(error => {
  console.warn('[SHOP SEY] Customer authentication initialisation failed:', error.message);
  readyResolve(null);
});
