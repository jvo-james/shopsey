await (window.SHOPSEY_FIREBASE_READY || Promise.resolve());
const $ = id => document.getElementById(id);
const money = value => `GH₵${Number(value || 0).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const safe = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateText = value => {
  const date = value?.toDate ? value.toDate() : value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleString('en-GH',{dateStyle:'medium',timeStyle:'short'}) : '—';
};
let firebase = window.SHOPSEY_FIREBASE;
let db, auth, fs, authSdk, currentUser = null;
let orders = [], transactions = [], products = [], discounts = [], customers = [], messages = [], subscribers = [], reviews = [];
let selectedOrders = new Set(), selectedMessages = new Set(), selectedSubscribers = new Set(), activeOrder = null, toastTimer;
let productDraftVariants = [], productDraftVideos = [], removedMediaKeys = [], emailComposeMode = 'custom', emailComposeIds = [];
const sizeOptions = ['One size','XXS','XS','S','M','L','XL','XXL','XXXL','24','25','26','27','28','29','30','31','32','33','34','35','36','37','38','39','40','41','42','43','44','45','46'];
const orderStatuses = ['Order received','Preparing','Ready','Dispatched','Out for delivery','Delivered','On hold','Cancelled'];
const categories = ['Tops','Dresses','Pants','Shoes','Bags','Essentials'];
const availabilityOptions = [{value:'ready',label:'Readily available'},{value:'handmade',label:'Custom made'},{value:'china',label:'China order'}];

function toast(message) {
  const node = $('admin-toast'); node.textContent = message; node.classList.add('visible');
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>node.classList.remove('visible'),3200);
}
function showLoginError(message) { $('admin-login-error').textContent = message; }
function showApp() {
  const login = $('admin-login-screen'), app = $('admin-app');
  login.hidden = true; login.setAttribute('aria-hidden','true'); login.style.display = 'none';
  app.hidden = false; app.removeAttribute('hidden'); app.setAttribute('aria-hidden','false'); app.style.removeProperty('display');
  $('admin-signout').hidden = false; $('admin-account-label').textContent = currentUser?.email || 'Administrator';
  $('admin-sidebar-toggle').hidden = false;
}
function showLogin() {
  const login = $('admin-login-screen'), app = $('admin-app');
  app.hidden = true; app.setAttribute('aria-hidden','true'); app.style.display = 'none';
  login.hidden = false; login.setAttribute('aria-hidden','false'); login.style.removeProperty('display');
  $('admin-signout').hidden = true;
  document.querySelector('.admin-sidebar')?.classList.remove('is-open'); $('admin-sidebar-backdrop')?.classList.remove('active');
  $('admin-sidebar-toggle')?.setAttribute('aria-expanded','false'); $('admin-sidebar-toggle').hidden = true;
}
function getAuthToken() { return currentUser.getIdToken(); }
async function api(path, payload = {}) {
  const token = await getAuthToken();
  const response = await fetch(`/.netlify/functions/${path}`, { method:'POST', headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`}, body:JSON.stringify(payload) });
  const result = await response.json().catch(()=>({}));
  if (!response.ok) throw new Error(result.error || 'The request could not be completed.');
  return result;
}
async function seedInitialData() {
  const productSnap = await fs.getDocs(fs.query(fs.collection(db,'products'), fs.limit(1)));
  if (productSnap.empty && Array.isArray(window.SHOPSEY_PRODUCTS)) {
    for (const product of window.SHOPSEY_PRODUCTS) {
      await fs.setDoc(fs.doc(db,'products',product.id),{...product,active:true,updatedAt:fs.serverTimestamp(),createdAt:fs.serverTimestamp()});
    }
    toast('Sample catalogue added to Firebase. Replace sample details before opening the store.');
  }
  const sey10 = await fs.getDoc(fs.doc(db,'discounts','SEY10'));
  if (!sey10.exists()) await fs.setDoc(fs.doc(db,'discounts','SEY10'),{code:'SEY10',type:'percent',value:10,minSpend:0,maxUses:0,uses:0,active:true,expiresAt:'',createdAt:fs.serverTimestamp()});
}
async function signIn(email,password) {
  if (!firebase?.auth || !firebase?.firestore) throw new Error('Firebase is not configured. Follow SHOP_SEY_SETUP.md and add the Firebase variables to Netlify first.');
  auth = firebase.auth; db = firebase.db; fs = firebase.firestore; authSdk = firebase.authSdk;
  await authSdk.signInWithEmailAndPassword(auth,email,password);
}
const adminReadCache = new Map();
const ADMIN_READ_CACHE_TTL = 15000;
function invalidateAdminReadCache(names) {
  for (const name of names) adminReadCache.delete(name);
}
async function refreshCollection(name, force = false) {
  const cached = adminReadCache.get(name);
  if (!force && cached && Date.now() - cached.savedAt < ADMIN_READ_CACHE_TTL) return cached.value;
  const snapshot = await fs.getDocs(fs.collection(db, name));
  const value = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  adminReadCache.set(name, { savedAt: Date.now(), value });
  return value;
}
async function refreshAll(collectionNames = null, force = false) {
  toast('Refreshing store data…');
  const setters = {
    orders: value => { orders = value; },
    transactions: value => { transactions = value; },
    products: value => { products = value; },
    discounts: value => { discounts = value; },
    customers: value => { customers = value; },
    messages: value => { messages = value; },
    subscribers: value => { subscribers = value; },
    reviews: value => { reviews = value; }
  };
  const selected = collectionNames ? [...new Set(collectionNames)] : Object.keys(setters);
  const collections = selected.filter(name => setters[name]).map(name => [name, setters[name]]);
  const results = await Promise.all(collections.map(async ([name, assign]) => {
    try { assign(await refreshCollection(name, force)); return null; }
    catch (error) { console.warn(`[SHOP SEY admin] Could not load ${name}:`, error); return { name, error }; }
  }));
  orders.sort((a,b)=>(b.createdAt?.toMillis?.()||new Date(b.createdAt||0).getTime())-(a.createdAt?.toMillis?.()||new Date(a.createdAt||0).getTime()));
  transactions.sort((a,b)=>(b.createdAt?.toMillis?.()||new Date(b.createdAt||0).getTime())-(a.createdAt?.toMillis?.()||new Date(a.createdAt||0).getTime()));
  products.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||'')));
  discounts.sort((a,b)=>String(a.code||'').localeCompare(String(b.code||'')));
  messages.sort((a,b)=>(b.createdAt?.toMillis?.()||new Date(b.createdAt||0).getTime())-(a.createdAt?.toMillis?.()||new Date(a.createdAt||0).getTime()));
  subscribers.sort((a,b)=>(b.createdAt?.toMillis?.()||new Date(b.createdAt||0).getTime())-(a.createdAt?.toMillis?.()||new Date(a.createdAt||0).getTime()));
  renderAll();
  const failed = results.filter(Boolean);
  if (failed.length) toast(`Dashboard loaded with ${failed.length} section${failed.length === 1 ? '' : 's'} needing attention: ${failed.map(item => item.name).join(', ')}.`);
}
function table(headers, rows, empty = 'Nothing here yet.') {
  return `<table class="admin-table"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td class="admin-empty" colspan="${headers.length}">${empty}</td></tr>`}</tbody></table>`;
}
function statusPill(status) {
  const cls = status === 'paid' || status === 'Delivered' ? 'is-paid' : status === 'failed' || status === 'Cancelled' ? 'is-failed' : '';
  return `<span class="admin-status ${cls}">${safe(status || 'Pending')}</span>`;
}
function orderRow(order, withCheck = false) {
  const customer = order.customer || {};
  return `<tr>
    <td>${withCheck?`<input class="admin-checkbox order-check" type="checkbox" value="${safe(order.id)}" ${selectedOrders.has(order.id)?'checked':''} aria-label="Select ${safe(order.orderNumber)}">`:''}</td>
    <td><button class="admin-order-link" data-open-order="${safe(order.id)}">${safe(order.orderNumber || '—')}</button><small>${dateText(order.createdAt)}</small></td>
    <td><strong>${safe(customer.firstName||'')} ${safe(customer.lastName||'')}</strong><small>${safe(customer.email||'')}</small></td>
    <td><span class="admin-country"><i class="fa-solid fa-location-dot"></i>${safe(customer.country || 'Ghana')}</span><small>${safe(customer.city||'')} ${safe(customer.region||'')}</small></td>
    <td>${Number(order.items?.length||0)} item(s)<small>${(order.items||[]).reduce((a,x)=>a+Number(x.quantity||1),0)} pieces</small></td>
    <td><strong>${money(order.amountPaid ?? order.amountDue)}</strong></td>
    <td>${statusPill(order.orderStatus || 'Order received')}</td>
  </tr>`;
}
function renderOverview() {
  const paid = orders.filter(o=>o.paymentStatus==='paid');
  const sales = paid.reduce((sum,o)=>sum+Number(o.amountPaid||0),0);
  $('metric-sales').textContent = money(sales);
  $('metric-orders').textContent = String(paid.length);
  $('metric-products').textContent = String(products.filter(p=>p.active!==false).length);
  $('metric-low-stock').textContent = String(products.filter(p=>p.active!==false && (p.availability||'ready')==='ready' && Number(p.stock||0)<=Number(p.lowStockThreshold??3)).length);
  $('nav-orders-count').textContent = String(orders.length);
  $('nav-messages-count').textContent = String(messages.filter(m=>m.status==='new').length);
  $('overview-orders').innerHTML = table(['Order','Customer','Country','Items','Paid','Status'],orders.slice(0,6).map(o=>orderRow(o,false).replace('<td></td>','')).join(''));
  const counts = orderStatuses.map(status=>({status,count:orders.filter(o=>o.orderStatus===status).length}));
  const max = Math.max(1,...counts.map(x=>x.count));
  $('status-breakdown').innerHTML = counts.filter(x=>x.count>0).map(x=>`<div class="status-row"><span>${safe(x.status)}</span><strong>${x.count}</strong><div class="status-track"><i style="width:${x.count/max*100}%"></i></div></div>`).join('') || '<p class="admin-empty">Order status summaries will appear here.</p>';
  const recent = paid.slice(0,8).reverse();
  const chart = $('sales-chart');
  if (!recent.length) chart.innerHTML = '<p>Sales activity will appear here when orders come in.</p>';
  else {
    const maxSales = Math.max(1,...recent.map(x=>Number(x.amountPaid||0)));
    chart.innerHTML = recent.map((o,i)=>`<div class="chart-bar-group"><div class="chart-bar" style="height:${Math.max(5,Number(o.amountPaid||0)/maxSales*100)}%" title="${money(o.amountPaid)}"></div><span class="chart-bar-label">${safe(String(o.orderNumber||'').slice(-3))}</span></div>`).join('');
  }
}
function filteredOrders() {
  const q = ($('order-search')?.value||'').trim().toLowerCase();
  const status = $('order-status-filter')?.value || 'all';
  return orders.filter(o=>{
    const c=o.customer||{};
    const text=[o.orderNumber,c.firstName,c.lastName,c.email,c.country,c.city,c.phone].join(' ').toLowerCase();
    return (!q||text.includes(q)) && (status==='all'||o.orderStatus===status);
  });
}
function renderOrders() {
  const rows = filteredOrders().map(o=>orderRow(o,true)).join('');
  $('orders-table').innerHTML = table(['','Order number / date','Customer','Country / location','Items','Paid','Order status'],rows,'No orders have been received yet.');
  $('selected-orders-count').textContent = `${selectedOrders.size} selected`;
  $('bulk-update-orders').disabled = selectedOrders.size===0 || !$('bulk-order-status').value;
}
function filteredTransactions() {
  const q=($('transaction-search')?.value||'').trim().toLowerCase(), f=$('transaction-filter')?.value||'all';
  return transactions.filter(t=>(f==='all'||t.status===f)&&(!q||[t.reference,t.orderNumber,t.customerEmail,t.customerName,t.channel].join(' ').toLowerCase().includes(q)));
}
function renderTransactions() {
  const rows=filteredTransactions().map(t=>`<tr><td><strong>${safe(t.orderNumber||'—')}</strong><small>${safe(t.reference)}</small></td><td>${dateText(t.paidAt||t.createdAt)}</td><td>${safe(t.customerName||'—')}<small>${safe(t.customerEmail||'')}</small></td><td>${safe(t.channel||'—')}</td><td><strong>${money(t.amount)}</strong></td><td>${statusPill(t.status)}${t.refundStatus?`<small>Refund: ${safe(t.refundStatus)}</small>`:''}</td></tr>`).join('');
  $('transactions-table').innerHTML=table(['Order / payment reference','Date','Customer','Channel','Amount','Payment status'],rows,'No transactions have been recorded.');
}
function renderProducts() {
  const q=($('product-search')?.value||'').trim().toLowerCase(), cat=$('product-category-filter')?.value||'all', filter=$('product-visibility-filter')?.value||'all';
  const filtered=products.filter(p=>(!q||`${p.name} ${p.id} ${p.category}`.toLowerCase().includes(q))&&(cat==='all'||p.category===cat)&&(filter==='all'||(filter==='active'&&p.active!==false)||(filter==='hidden'&&p.active===false)||(filter==='out'&&p.availability==='ready'&&(p.outOfStock||Number(p.stock||0)-Number(p.reservedStock||0)<=0))));
  const rows=filtered.map(p=>{const thumb=p.variants?.find(v=>v.storefront)?.images?.[0]||p.images?.[0]||'';return `<tr data-product-row="${safe(p.id)}" tabindex="0" role="button" aria-label="Manage ${safe(p.name)}"><td><div class="admin-product-cell"><img src="${safe(thumb)}" alt=""><div><strong>${safe(p.name)}</strong><small>${safe(p.category)} · ${safe(p.id)}</small></div></div></td><td>${money(p.price)}${p.oldPrice?`<small><s>${money(p.oldPrice)}</s></small>`:''}</td><td>${Number(p.stock||0)}${Number(p.reservedStock||0)>0?`<small>${Number(p.reservedStock||0)} reserved at checkout</small>`:''}</td><td>${safe(availabilityOptions.find(a=>a.value===p.availability)?.label||p.availability||'Readily available')}</td><td>${p.active===false?statusPill('Hidden'):p.availability==='ready'&&(p.outOfStock||Number(p.stock||0)-Number(p.reservedStock||0)<=0)?statusPill('Out of stock'):statusPill('Active')}</td><td><div class="admin-product-actions"><button class="admin-small-action" data-edit-product="${safe(p.id)}">Manage</button><button class="admin-small-action danger" data-hide-product="${safe(p.id)}">${p.active===false?'Restore':'Remove'}</button></div></td></tr>`;}).join('');
  $('products-table').innerHTML=table(['Product','Price','Stock','Availability','Listing','Actions'],rows,'No products match this filter.');
}
function collectCustomers() {
  const map=new Map();
  customers.forEach(customer=>{
    const key=String(customer.email||'').toLowerCase(); if(!key)return;
    map.set(key,{uid:customer.uid||customer.id,email:key,name:`${customer.firstName||''} ${customer.lastName||''}`.trim(),phone:customer.phone||'',country:customer.country||'Ghana',orders:Number(customer.ordersCount||0),spent:Number(customer.totalSpent||0),lastOrder:customer.lastOrderAt||null,createdAt:customer.createdAt||null});
  });
  const orderTotals=new Map();
  orders.forEach(order=>{
    const c=order.customer||{},key=String(c.email||'').toLowerCase();if(!key)return;
    const existing=orderTotals.get(key)||{name:`${c.firstName||''} ${c.lastName||''}`.trim(),phone:c.phone||'',country:c.country||'Ghana',orders:0,spent:0,lastOrder:null};
    existing.orders++;existing.spent+=Number(order.amountPaid||0);if(!existing.lastOrder||dateValue(order.createdAt)>dateValue(existing.lastOrder))existing.lastOrder=order.createdAt;
    orderTotals.set(key,existing);
  });
  orderTotals.forEach((total,key)=>{
    const profile=map.get(key);
    if(profile){if(!profile.name)profile.name=total.name;if(!profile.phone)profile.phone=total.phone;if(!profile.country)profile.country=total.country;if(!profile.orders)profile.orders=total.orders;if(!profile.spent)profile.spent=total.spent;if(!profile.lastOrder)profile.lastOrder=total.lastOrder;}
    else map.set(key,{email:key,...total,uid:'',createdAt:null});
  });
  return [...map.values()].sort((a,b)=>b.spent-a.spent);
}
function dateValue(value){const d=value?.toDate?value.toDate():new Date(value||0);return d.getTime()||0;}
function renderCustomers() {
  const q=($('customer-search')?.value||'').trim().toLowerCase();
  const list=collectCustomers().filter(c=>!q||[c.name,c.email,c.phone,c.country].join(' ').toLowerCase().includes(q));
  $('customers-table').innerHTML=table(['Customer','Email / phone','Country','Orders','Total spent','Last order'],list.map(c=>`<tr><td><strong>${safe(c.name||'Customer')}</strong></td><td>${safe(c.email)}<small>${safe(c.phone)}</small></td><td>${safe(c.country)}</td><td>${c.orders}</td><td><strong>${money(c.spent)}</strong></td><td>${dateText(c.lastOrder)}</td></tr>`).join(''),'No customer records yet.');
}
function renderDiscounts() {
  $('discounts-table').innerHTML=table(['Code','Offer','Usage','Expiry','Status','Action'],discounts.map(d=>`<tr><td><strong>${safe(d.code||d.id)}</strong></td><td>${d.type==='fixed'?money(d.value):`${Number(d.value)}%`}<small>Min. spend ${money(d.minSpend)}</small></td><td>${Number(d.uses||0)}${d.maxUses?` / ${d.maxUses}`:' / ∞'}</td><td>${d.expiresAt?safe(d.expiresAt):'No expiry'}</td><td>${statusPill(d.active===false?'Inactive':'Active')}</td><td><button class="admin-small-action" data-toggle-discount="${safe(d.id)}">${d.active===false?'Activate':'Pause'}</button> <button class="admin-small-action danger" data-delete-discount="${safe(d.id)}">Delete</button></td></tr>`).join(''),'No discount codes created yet.');
}
function renderMessages() {
  const rows = messages.map(m=>`<tr><td><input class="admin-checkbox message-check" type="checkbox" value="${safe(m.id)}" ${selectedMessages.has(m.id)?'checked':''} aria-label="Select message from ${safe(m.name)}"></td><td>${dateText(m.createdAt)}</td><td><strong>${safe(m.name)}</strong><small>${safe(m.email)}${m.phone?` · ${safe(m.phone)}`:''}</small></td><td>${safe(m.subject)}</td><td>${safe(m.message).slice(0,110)}${String(m.message||'').length>110?'…':''}</td><td>${statusPill(m.status==='new'?'New':'Read')}</td><td><button class="admin-small-action" data-email-message="${safe(m.id)}">Email</button></td></tr>`).join('');
  $('messages-table').innerHTML=table(['','Received','Customer','Subject','Message','Status','Reply'],rows,'No customer messages yet.');
  $('selected-messages-count').textContent = `${selectedMessages.size} selected`;
  $('email-selected-messages').disabled = selectedMessages.size === 0;
}
function renderSubscribers() {
  const rows = subscribers.map(s=>`<tr><td><input class="admin-checkbox subscriber-check" type="checkbox" value="${safe(s.id)}" ${selectedSubscribers.has(s.id)?'checked':''} aria-label="Select subscriber ${safe(s.email)}"></td><td><strong>${safe(s.email)}</strong></td><td>${dateText(s.createdAt)}</td><td>${statusPill(s.status||'subscribed')}</td></tr>`).join('');
  $('subscribers-table').innerHTML=table(['','Email address','Joined','Status'],rows,'No subscribers yet.');
  $('selected-subscribers-count').textContent = `${selectedSubscribers.size} selected`;
  $('email-selected-subscribers').disabled = selectedSubscribers.size === 0;
}
function renderReviews() {
  const filter = $('review-status-filter')?.value || 'all';
  const list = reviews.filter(r => filter === 'all' || (r.status || 'pending') === filter);
  const rows = list.map(r => `<tr><td><strong>${safe(r.productName || r.productId)}</strong><small>${safe(r.orderNumber || '')}</small></td><td><strong>${safe(r.name || 'Customer')}</strong><small>${safe(r.location || '')}</small></td><td><span class="review-admin-stars">${'★'.repeat(Math.max(0,Math.min(5,Number(r.stars||0))))}${'☆'.repeat(5-Math.max(0,Math.min(5,Number(r.stars||0))))}</span></td><td class="review-admin-feedback">${safe(r.feedback)}</td><td>${dateText(r.createdAt)}</td><td>${statusPill(r.status || 'pending')}</td><td><div class="admin-product-actions"><button class="admin-small-action" data-review-status="approved" data-review-id="${safe(r.id)}">Publish</button><button class="admin-small-action" data-review-status="rejected" data-review-id="${safe(r.id)}">Reject</button><button class="admin-small-action danger" data-review-delete="${safe(r.id)}">Delete</button></div></td></tr>`).join('');
  $('reviews-table').innerHTML = table(['Product / order','Customer','Rating','Feedback','Submitted','Status','Actions'],rows,'No customer reviews have been submitted yet.');
}
function renderAll() { renderOverview(); renderOrders(); renderTransactions(); renderProducts(); renderCustomers(); renderDiscounts(); renderMessages(); renderSubscribers(); renderReviews(); }
function setTab(tab) {
  document.querySelectorAll('.admin-sidebar nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  document.querySelectorAll('.admin-view').forEach(v=>v.classList.toggle('active',v.id===`view-${tab}`));
  history.replaceState(null,'',`#${tab}`);
  if (window.matchMedia('(max-width: 850px)').matches) toggleMobileSidebar(false);
}
function openOrder(reference) {
  const order=orders.find(o=>o.id===reference)||orders.find(o=>o.reference===reference);
  if(!order)return;
  activeOrder=order;
  $('drawer-order-number').textContent=order.orderNumber||'Order details';
  const c=order.customer||{};
  const details=(label,value,full=false)=>`<div class="drawer-detail ${full?'full':''}"><small>${label}</small><strong>${safe(value||'Not provided')}</strong></div>`;
  const itemHtml=(order.items||[]).map(item=>`<div class="drawer-item"><img src="${safe(item.image||'')}" alt=""><div class="drawer-item-info"><strong>${safe(item.name)}</strong><small>${safe(item.category||'')}<br>Size: ${safe(item.size||'One size')} · Colour: ${safe(item.colour||'Standard')}<br>Quantity: ${Number(item.quantity||1)} · ${safe(availabilityOptions.find(a=>a.value===item.availability)?.label||item.availability||'')}</small></div><span class="drawer-item-price">${money(Number(item.price||0)*Number(item.quantity||1))}</span></div>`).join('');
  const historyHtml=(order.statusHistory||[]).slice().reverse().map(h=>`<li><strong>${safe(h.status)}</strong><small>${safe(h.at||'')}</small>${h.note?`<p>${safe(h.note)}</p>`:''}</li>`).join('');
  $('order-drawer-content').innerHTML=`
    <section class="drawer-section"><div class="drawer-section-heading"><h3>Customer details</h3><span>${safe(c.country||'Ghana')}</span></div><div class="drawer-customer-grid">
      ${details('Full name',`${c.firstName||''} ${c.lastName||''}`)}${details('Email',c.email)}${details('Phone',c.phone)}${details('Country',c.country||'Ghana')}
      ${details('Street address',c.address,true)}${details('City / town',c.city)}${details('Region / state',c.region)}${details('Postal code',c.postalCode)}
      ${details('Delivery method',c.deliveryMethod,true)}${details('Delivery notes',c.notes,true)}${details('Order received',dateText(order.createdAt),true)}
    </div></section>
    <section class="drawer-section"><div class="drawer-section-heading"><h3>Items ordered</h3><span>${(order.items||[]).reduce((n,x)=>n+Number(x.quantity||1),0)} pieces</span></div>${itemHtml||'<p>No item details recorded.</p>'}</section>
    <section class="drawer-section"><div class="drawer-section-heading"><h3>Payment summary</h3><span>${safe(order.currency||'GHS')}</span></div><div class="drawer-totals"><div class="drawer-total-line"><span>Subtotal</span><strong>${money(order.subtotal)}</strong></div><div class="drawer-total-line"><span>Discount${order.discountCode?` (${safe(order.discountCode)})`:''}</span><strong>−${money(order.discount)}</strong></div><div class="drawer-total-line total"><span>Amount paid</span><strong>${money(order.amountPaid)}</strong></div></div><div class="drawer-customer-grid" style="margin-top:16px">${details('Payment status',order.paymentStatus)}${details('Paystack channel',order.paystack?.channel)}${details('Payment reference',order.reference||order.id,true)}</div></section>
    <section class="drawer-section"><div class="drawer-section-heading"><h3>Update this order</h3><span>Customer will receive an email</span></div><form id="drawer-status-form" class="drawer-status-form"><label>Order status<select name="status">${orderStatuses.map(s=>`<option ${order.orderStatus===s?'selected':''}>${s}</option>`).join('')}</select></label><label>Message to customer (optional)<textarea name="note" placeholder="Add a short delivery or order update…"></textarea></label><button class="admin-primary-button" type="submit">Save order update</button></form></section>
    <section class="drawer-section"><div class="drawer-section-heading"><h3>Order history</h3><span>${(order.statusHistory||[]).length} updates</span></div><ol class="drawer-timeline">${historyHtml||'<li><strong>Order received</strong><small>Payment verified</small></li>'}</ol></section>`;
  $('order-drawer').classList.add('open');$('order-drawer').setAttribute('aria-hidden','false');$('order-drawer-backdrop').classList.add('active');
  $('drawer-status-form').addEventListener('submit',async event=>{
    event.preventDefault(); const data=new FormData(event.currentTarget); const btn=event.currentTarget.querySelector('button'); btn.disabled=true;
    try { await api('admin-order-status',{reference:order.id,status:data.get('status'),note:data.get('note')}); toast('Order status updated. Customer email queued.'); invalidateAdminReadCache(['orders','transactions']); await refreshAll(['orders','transactions']); openOrder(order.id); }
    catch(error){toast(error.message);} finally{btn.disabled=false;}
  });
}
function closeOrder() { $('order-drawer').classList.remove('open');$('order-drawer').setAttribute('aria-hidden','true');$('order-drawer-backdrop').classList.remove('active');activeOrder=null; }
function csvDownload(filename, rows) {
  const csv=rows.map(row=>row.map(value=>`"${String(value??'').replace(/"/g,'""')}"`).join(',')).join('\r\n');
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);
}
function exportOrders(){csvDownload('shop-sey-orders.csv',[['Order number','Date','Customer','Email','Phone','Country','Address','Items','Amount paid','Payment status','Order status'],...orders.map(o=>{const c=o.customer||{};return[o.orderNumber,dateText(o.createdAt),`${c.firstName||''} ${c.lastName||''}`,c.email,c.phone,c.country,c.address,(o.items||[]).map(i=>`${i.name} x${i.quantity}`).join('; '),o.amountPaid,o.paymentStatus,o.orderStatus];})]);}
function exportTransactions(){csvDownload('shop-sey-transactions.csv',[['Order','Reference','Date','Customer','Email','Channel','Amount','Status'],...transactions.map(t=>[t.orderNumber,t.reference,dateText(t.paidAt||t.createdAt),t.customerName,t.customerEmail,t.channel,t.amount,t.status])]);}
function exportSubscribers(){csvDownload('shop-sey-subscribers.csv',[['Email','Joined','Status'],...subscribers.map(s=>[s.email,dateText(s.createdAt),s.status])]);}
async function bulkUpdateOrders(){
  const status=$('bulk-order-status').value;if(!status||!selectedOrders.size)return;
  const btn=$('bulk-update-orders');btn.disabled=true;btn.textContent='Updating…';
  try{for(const reference of selectedOrders)await api('admin-order-status',{reference,status,note:'Order updated by SHOP SEY.'});selectedOrders.clear();invalidateAdminReadCache(['orders','transactions']); await refreshAll(['orders','transactions']);toast('Selected orders have been updated.');}
  catch(error){toast(error.message);}finally{btn.disabled=false;btn.textContent='Apply';renderOrders();}
}
const swatchDefaults = { Black:'#171717', White:'#f7f7f5', Cream:'#eee5d8', Burgundy:'#6f1d32', Red:'#9e2932', Blue:'#7997b3', Gold:'#c5a46d', Brown:'#6b4935', Pink:'#d9a5b5', Green:'#607b62', Grey:'#888888', Silver:'#bfc3c7', Tan:'#ae7d50', Beige:'#d9c7a9', Navy:'#23334d' };
function imageValue(value) { return typeof value === 'string' ? value : (value?.url || value?.src || ''); }
function createDraftVariants(product) {
  if (Array.isArray(product?.variants) && product.variants.length) return product.variants.map((variant, index) => {
    const images = (variant.images || []).map(imageValue).filter(Boolean);
    const imageKeys = variant.imageKeys || (variant.images || []).map(image => typeof image === 'object' ? image.key || '' : '');
    return { name: variant.name || `Colour ${index + 1}`, hex: variant.hex || swatchDefaults[variant.name] || '#9c8b80', storefront: Boolean(variant.storefront) || index === 0, images, imageKeys: images.map((_, i) => imageKeys[i] || ''), thumbnailIndex: Math.max(0, Number(variant.thumbnailIndex || 0)), sizes: (variant.sizes || []).map(size => typeof size === 'string' ? { size, stock: 0, reservedStock: 0 } : { size: size.size, stock: Number(size.stock || 0), reservedStock: Number(size.reservedStock || 0) }) };
  });
  const colours = product?.colours?.length ? product.colours : ['Default'];
  const sizes = product?.sizes?.length ? product.sizes : ['One size'];
  return colours.map((name, index) => ({
    name, hex: swatchDefaults[name] || '#9c8b80', storefront: index === 0,
    images: index === 0 ? (product?.images || []).map(imageValue).filter(Boolean) : [],
    imageKeys: index === 0 ? (product?.imageKeys || []) : [], thumbnailIndex: 0,
    // Legacy aggregate stock is placed in the first size only to avoid duplicating stock across colours.
    sizes: sizes.map((size, sizeIndex) => ({ size, stock: index === 0 && sizeIndex === 0 ? Number(product?.stock || 0) : 0, reservedStock: index === 0 && sizeIndex === 0 ? Number(product?.reservedStock || 0) : 0 }))
  }));
}
function renderVariantEditor() {
  const host = $('product-variants-editor'); if (!host) return;
  const colourCards = productDraftVariants.map((variant, vi) => {
    const sizeRows = variant.sizes.map((row, si) => {
      const options = [...new Set([...sizeOptions, row.size])].filter(Boolean).map(size => `<option value="${safe(size)}" ${size === row.size ? 'selected' : ''}>${safe(size)}</option>`).join('');
      return `<div class="variant-size-row"><select aria-label="Size" data-variant-size="${vi}" data-size-index="${si}">${options}</select><label>Qty<input type="number" min="0" step="1" value="${Number(row.stock || 0)}" data-variant-stock="${vi}" data-size-index="${si}"></label><span class="variant-reserved">${Number(row.reservedStock || 0)} reserved</span><button type="button" class="variant-remove-size" data-remove-size="${vi}" data-size-index="${si}" aria-label="Remove size"><i class="fa-solid fa-xmark"></i></button></div>`;
    }).join('');
    const availablePresets = sizeOptions.filter(size => !variant.sizes.some(row => String(row.size).toLowerCase() === size.toLowerCase()));
    const presetOptions = availablePresets.map(size => `<option value="${safe(size)}">${safe(size)}</option>`).join('');
    const sizeTools = `<div class="variant-add-size-tools"><select data-size-preset="${vi}" aria-label="Choose a standard size"><option value="">Choose a size</option>${presetOptions}</select><input type="text" data-size-custom="${vi}" maxlength="24" placeholder="Or enter a custom size"><button type="button" class="admin-soft-button variant-add-size" data-add-variant-size="${vi}"><i class="fa-solid fa-plus"></i> Add size</button></div>`;
    const swatches = Object.entries(swatchDefaults).map(([name, hex]) => `<button type="button" class="variant-swatch ${String(variant.hex).toLowerCase() === hex.toLowerCase() ? 'is-selected' : ''}" data-variant-swatch="${vi}" data-swatch-name="${safe(name)}" data-swatch-hex="${hex}" title="${safe(name)}" aria-label="Choose ${safe(name)}"><i style="--swatch:${hex}"></i><span>${safe(name)}</span></button>`).join('');
    const imageTiles = variant.images.map((url, ii) => `<figure class="variant-image-tile ${ii === Number(variant.thumbnailIndex || 0) ? 'is-thumbnail' : ''}"><img src="${safe(url)}" alt="${safe(variant.name)} product view"><div class="variant-image-actions"><button type="button" data-make-thumbnail="${vi}" data-image-index="${ii}" ${ii === Number(variant.thumbnailIndex || 0) ? 'disabled' : ''} title="Use as colour thumbnail"><i class="fa-solid fa-star"></i></button><button type="button" data-remove-image="${vi}" data-image-index="${ii}" aria-label="Remove image"><i class="fa-solid fa-xmark"></i></button></div><figcaption>${ii === Number(variant.thumbnailIndex || 0) ? 'Storefront thumbnail' : `View ${ii + 1}`}</figcaption></figure>`).join('');
    return `<article class="product-variant-card" data-variant-card="${vi}"><div class="product-variant-head"><div><span class="admin-kicker">Colour option ${vi + 1}</span><h3>${safe(variant.name || 'New colour')}</h3></div><button type="button" class="admin-small-action danger" data-remove-variant="${vi}">Remove colour</button></div><div class="product-variant-fields"><label>Colour name<input type="text" value="${safe(variant.name)}" data-variant-name="${vi}" placeholder="e.g. Burgundy"></label><label class="variant-colour-picker">Custom colour<input type="color" value="${safe(variant.hex || '#9c8b80')}" data-variant-hex="${vi}"></label><label class="variant-storefront-choice"><input type="radio" name="storefront-variant" data-storefront-variant="${vi}" ${variant.storefront ? 'checked' : ''}> Use as main storefront colour</label></div><div class="variant-swatch-picker"><div><h4>Choose a colour swatch</h4><p>Select a close shade, then give it the name customers will see.</p></div><div class="variant-swatch-grid">${swatches}</div></div><div class="variant-subsection"><div class="variant-subsection-head"><div><h4>Sizes and stock</h4><p>Set the available quantity for each size in this colour.</p></div></div>${sizeTools}<div class="variant-size-list">${sizeRows || '<p class="variant-empty">No sizes added yet.</p>'}</div></div><div class="variant-subsection"><div class="variant-subsection-head"><div><h4>Product photographs</h4><p>Upload several views for this colour. Choose the storefront thumbnail with the star.</p></div><span class="variant-photo-count">${variant.images.length} photos</span></div><div class="variant-upload-zone" data-drop-variant="${vi}" tabindex="0"><i class="fa-solid fa-cloud-arrow-up"></i><strong>Drop photos here</strong><span>or <button type="button" data-choose-variant-files="${vi}">choose files</button> · You can also paste a copied image here</span><input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" multiple data-variant-files="${vi}" hidden></div><div class="variant-image-grid">${imageTiles}</div><p class="variant-upload-progress" data-upload-progress="${vi}" aria-live="polite"></p></div></article>`;
  }).join('');
  host.innerHTML = colourCards || '<p class="variant-empty">Add a colour to begin organising its images and stock.</p>';
  bindVariantEditor(host);
}
function bindVariantEditor(host) {
  host._variantEvents?.abort();
  const controller = new AbortController();
  host._variantEvents = controller;
  const listenerOptions = { signal: controller.signal };
  host.addEventListener('click', async event => {
    const removeVariant = event.target.closest('[data-remove-variant]');
    const addSize = event.target.closest('[data-add-variant-size]');
    const removeSize = event.target.closest('[data-remove-size]');
    const removeImage = event.target.closest('[data-remove-image]');
    const makeThumbnail = event.target.closest('[data-make-thumbnail]');
    const choose = event.target.closest('[data-choose-variant-files]');
    const swatch = event.target.closest('[data-variant-swatch]');
    if (swatch) {
      const index = Number(swatch.dataset.variantSwatch);
      productDraftVariants[index].hex = swatch.dataset.swatchHex;
      productDraftVariants[index].name = swatch.dataset.swatchName;
      renderVariantEditor();
    } else if (removeVariant) {
      if (productDraftVariants.length <= 1) return toast('Keep at least one colour option.');
      const index = Number(removeVariant.dataset.removeVariant);
      const removed = productDraftVariants.splice(index, 1)[0];
      removed.imageKeys?.forEach(key => { if (key) removedMediaKeys.push(key); });
      if (!productDraftVariants.some(v => v.storefront)) productDraftVariants[0].storefront = true;
      renderVariantEditor();
    } else if (addSize) {
      const index = Number(addSize.dataset.addVariantSize);
      const custom = host.querySelector(`[data-size-custom="${index}"]`)?.value.trim();
      const preset = host.querySelector(`[data-size-preset="${index}"]`)?.value.trim();
      const value = custom || preset;
      if (!value) return toast('Choose a size or enter a custom size first.');
      if (productDraftVariants[index].sizes.some(row => row.size.toLowerCase() === value.toLowerCase())) return toast('That size is already in this colour.');
      productDraftVariants[index].sizes.push({ size: value.slice(0, 24), stock: 0, reservedStock: 0 }); renderVariantEditor();
    } else if (removeSize) {
      const vi = Number(removeSize.dataset.removeSize), si = Number(removeSize.dataset.sizeIndex);
      const row = productDraftVariants[vi].sizes[si];
      if (Number(row?.reservedStock || 0) > 0) return toast('This size has quantities reserved in open checkouts and cannot be removed yet.');
      productDraftVariants[vi].sizes.splice(si, 1); renderVariantEditor();
    } else if (makeThumbnail) {
      const vi = Number(makeThumbnail.dataset.makeThumbnail), ii = Number(makeThumbnail.dataset.imageIndex);
      const variant = productDraftVariants[vi];
      const [image] = variant.images.splice(ii, 1); const [key] = variant.imageKeys.splice(ii, 1);
      variant.images.unshift(image); variant.imageKeys.unshift(key || ''); variant.thumbnailIndex = 0; renderVariantEditor();
    } else if (removeImage) {
      const vi = Number(removeImage.dataset.removeImage), ii = Number(removeImage.dataset.imageIndex);
      const key = productDraftVariants[vi].imageKeys[ii]; if (key) removedMediaKeys.push(key);
      productDraftVariants[vi].images.splice(ii, 1); productDraftVariants[vi].imageKeys.splice(ii, 1); productDraftVariants[vi].thumbnailIndex = Math.min(Number(productDraftVariants[vi].thumbnailIndex || 0), Math.max(0, productDraftVariants[vi].images.length - 1)); renderVariantEditor();
    } else if (choose) {
      host.querySelector(`[data-variant-files="${choose.dataset.chooseVariantFiles}"]`)?.click();
    }
  }, listenerOptions);
  host.addEventListener('change', async event => {
    const name = event.target.closest('[data-variant-name]');
    const hex = event.target.closest('[data-variant-hex]');
    const storefront = event.target.closest('[data-storefront-variant]');
    const size = event.target.closest('[data-variant-size]');
    const stock = event.target.closest('[data-variant-stock]');
    const files = event.target.closest('[data-variant-files]');
    if (name) { productDraftVariants[Number(name.dataset.variantName)].name = name.value.trim(); name.closest('.product-variant-card').querySelector('h3').textContent = name.value.trim() || 'New colour'; }
    if (hex) productDraftVariants[Number(hex.dataset.variantHex)].hex = hex.value;
    if (storefront) { const index = Number(storefront.dataset.storefrontVariant); productDraftVariants.forEach((v, i) => v.storefront = i === index); renderVariantEditor(); }
    if (size) productDraftVariants[Number(size.dataset.variantSize)].sizes[Number(size.dataset.sizeIndex)].size = size.value;
    if (stock) productDraftVariants[Number(stock.dataset.variantStock)].sizes[Number(stock.dataset.sizeIndex)].stock = Math.max(0, Math.floor(Number(stock.value || 0)));
    if (files?.files?.length) await uploadFilesToVariant(Number(files.dataset.variantFiles), [...files.files]);
  }, listenerOptions);
  host.addEventListener('dragover', event => { if (event.target.closest('[data-drop-variant]')) { event.preventDefault(); event.target.closest('[data-drop-variant]').classList.add('is-dragging'); } }, listenerOptions);
  host.addEventListener('dragleave', event => event.target.closest('[data-drop-variant]')?.classList.remove('is-dragging'), listenerOptions);
  host.addEventListener('drop', async event => {
    const zone = event.target.closest('[data-drop-variant]'); if (!zone) return;
    event.preventDefault(); zone.classList.remove('is-dragging');
    const files = [...(event.dataTransfer?.files || [])].filter(file => file.type.startsWith('image/'));
    if (files.length) await uploadFilesToVariant(Number(zone.dataset.dropVariant), files);
  }, listenerOptions);
  host.addEventListener('paste', async event => {
    const zone = event.target.closest('[data-drop-variant]'); if (!zone) return;
    const files = [...(event.clipboardData?.items || [])].filter(item => item.kind === 'file').map(item => item.getAsFile()).filter(Boolean);
    if (files.length) { event.preventDefault(); await uploadFilesToVariant(Number(zone.dataset.dropVariant), files); }
  }, listenerOptions);
}
async function uploadFilesToVariant(index, files) {
  const progress = document.querySelector(`[data-upload-progress="${index}"]`);
  if (progress) progress.textContent = `Uploading ${files.length} ${files.length === 1 ? 'photo' : 'photos'}…`;
  try {
    const uploaded = await uploadImages(files);
    productDraftVariants[index].images.push(...uploaded.map(item => item.url));
    productDraftVariants[index].imageKeys.push(...uploaded.map(item => item.key));
    renderVariantEditor();
    toast(`${uploaded.length} ${uploaded.length === 1 ? 'photo' : 'photos'} uploaded.`);
  } catch (error) { if (progress) progress.textContent = error.message; toast(error.message); }
}
function productModal(product = null) {
  const isEdit = Boolean(product);
  productDraftVariants = createDraftVariants(product);
  productDraftVideos = Array.isArray(product?.videos)
    ? product.videos.map(row => typeof row === 'string' ? { url: row, key: '', name: 'Product video' } : { url: row.url || '', key: row.key || '', name: row.name || 'Product video', type: row.type || 'video/mp4', size: Number(row.size || 0) }).filter(row => row.url)
    : [];
  if (!productDraftVideos.length && (product?.videoUrl || product?.video)) {
    productDraftVideos = [{ url: product.videoUrl || product.video, key: '', name: 'Product video', type: 'video/mp4' }];
  }
  removedMediaKeys = [];
  $('product-modal-content').innerHTML = `<p class="admin-kicker">${isEdit ? 'Product details' : 'Add to the collection'}</p><h2>${isEdit ? 'Manage product' : 'New product'}</h2><p class="product-editor-intro">Set the details, colour options, photographs and size-by-size stock. Product prices exclude delivery.</p>
  <form class="admin-product-form product-editor-form" id="admin-product-form">
    <section class="product-editor-section"><div class="product-editor-section-head"><div><span class="admin-kicker">The listing</span><h3>Product information</h3></div></div><div class="product-editor-grid">
      <label class="full">Product name<input name="name" required maxlength="120" value="${safe(product?.name || '')}" placeholder="e.g. The Everyday Shirt"></label>
      <label>Category<select name="category">${categories.map(c => `<option ${product?.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <label>Availability<select name="availability">${availabilityOptions.map(a => `<option value="${a.value}" ${product?.availability === a.value ? 'selected' : ''}>${a.label}</option>`).join('')}</select></label>
      <label>Price (GH₵)<input name="price" type="number" min="0.01" step="0.01" required value="${safe(product?.price ?? '')}"></label>
      <label>Previous price (GH₵)<input name="oldPrice" type="number" min="0" step="0.01" value="${safe(product?.oldPrice ?? '')}" placeholder="Optional sale price"></label>
      <label class="full">Description<textarea name="description" rows="4" required maxlength="3000" placeholder="Describe the fit, fabric and details…">${safe(product?.description || '')}</textarea></label>
      <label>Low-stock alert at<input name="lowStockThreshold" type="number" min="0" step="1" value="${safe(product?.lowStockThreshold ?? 3)}"></label>
    </div><div class="product-editor-flags"><label><input name="active" type="checkbox" ${product?.active === false ? '' : 'checked'}> Visible in the shop</label><label><input name="featured" type="checkbox" ${product?.featured ? 'checked' : ''}> Feature on homepage</label><label><input name="bestseller" type="checkbox" ${product?.bestseller ? 'checked' : ''}> Mark as bestseller</label><label class="out-of-stock-toggle"><input name="outOfStock" type="checkbox" ${product?.outOfStock || (product?.availability === 'ready' && Number(product?.stock || 0) - Number(product?.reservedStock || 0) <= 0) ? 'checked' : ''}> Mark as out of stock</label></div></section>
    <section class="product-editor-section"><div class="product-editor-section-head"><div><span class="admin-kicker">Product media</span><h3>Videos</h3><p>Add short clips showing the fit, movement or details of this piece.</p></div></div><div id="product-video-editor"></div></section>
    <section class="product-editor-section"><div class="product-editor-section-head"><div><span class="admin-kicker">Product options</span><h3>Colours, sizes and quantities</h3><p>Keep each colour's photographs and stock together.</p></div><button type="button" class="admin-primary-button" id="add-product-colour"><i class="fa-solid fa-plus"></i> Add colour</button></div><div id="product-variants-editor"></div></section>
    <section class="product-editor-section product-editor-summary"><div><span class="admin-kicker">Before saving</span><h3>Storefront and stock</h3><p>Customers will see the first photo of the selected colour. Remaining photographs appear in that colour's product gallery. Quantities are tracked separately by size and colour.</p></div></section>
    <button class="admin-primary-button product-editor-save" type="submit">${isEdit ? 'Save product' : 'Add product to shop'}</button>
  </form>`;
  renderVariantEditor();
  renderProductVideoEditor();
  bindProductVideoEditor();
  $('add-product-colour').addEventListener('click', () => {
    productDraftVariants.forEach(v => v.storefront = false);
    const baseSizes = productDraftVariants[0]?.sizes?.map(row => ({ size: row.size, stock: 0, reservedStock: 0 })) || [{ size: 'One size', stock: 0, reservedStock: 0 }];
    productDraftVariants.push({ name: `Colour ${productDraftVariants.length + 1}`, hex: '#9c8b80', storefront: true, images: [], imageKeys: [], sizes: baseSizes });
    renderVariantEditor();
  });
  $('product-modal-backdrop').classList.add('active');
  $('admin-product-form').addEventListener('submit', event => saveProduct(event, product));
}
function closeProductModal() { $('product-modal-backdrop').classList.remove('active'); productDraftVariants = []; productDraftVideos = []; removedMediaKeys = []; }
function renderProductVideoEditor() {
  const host = $('product-video-editor');
  if (!host) return;
  const tiles = productDraftVideos.map((video, index) => `
    <figure class="product-video-tile">
      <video src="${safe(video.url)}" controls muted playsinline preload="metadata"></video>
      <figcaption><span>${safe(video.name || `Video ${index + 1}`)}</span><button type="button" data-remove-product-video="${index}" aria-label="Remove video"><i class="fa-solid fa-xmark"></i></button></figcaption>
    </figure>`).join('');
  host.innerHTML = `
    <div class="product-video-upload-zone" id="product-video-drop" data-drop-product-videos tabindex="0">
      <i class="fa-solid fa-film"></i><strong>Drop product videos here</strong>
      <span>or <button type="button" id="choose-product-videos">choose videos</button> · MP4, WebM or MOV · up to 100 MB each</span>
      <input type="file" id="product-video-files" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" multiple hidden>
    </div>
    <div class="product-video-grid">${tiles}</div>
    <p class="product-video-progress" id="product-video-progress" aria-live="polite"></p>
    <p class="product-video-help">Videos are stored in SHOP SEY's Cloudflare R2 bucket and appear after the product photographs in the storefront gallery.</p>`;
}
function bindProductVideoEditor() {
  const host = $('product-video-editor');
  if (!host || host.dataset.bound === 'true') return;
  host.dataset.bound = 'true';
  host.addEventListener('click', async event => {
    const choose = event.target.closest('#choose-product-videos');
    const remove = event.target.closest('[data-remove-product-video]');
    if (choose) host.querySelector('#product-video-files')?.click();
    if (remove) {
      const index = Number(remove.dataset.removeProductVideo);
      const [video] = productDraftVideos.splice(index, 1);
      if (video?.key) removedMediaKeys.push(video.key);
      renderProductVideoEditor();
      bindProductVideoEditor();
    }
  });
  host.addEventListener('change', async event => {
    if (event.target.id === 'product-video-files' && event.target.files?.length) {
      await uploadVideos([...event.target.files]);
      renderProductVideoEditor();
      bindProductVideoEditor();
    }
  });
  host.addEventListener('dragover', event => {
    if (event.target.closest('[data-drop-product-videos]')) { event.preventDefault(); host.querySelector('#product-video-drop')?.classList.add('is-dragging'); }
  });
  host.addEventListener('dragleave', event => {
    if (!host.contains(event.relatedTarget)) host.querySelector('#product-video-drop')?.classList.remove('is-dragging');
  });
  host.addEventListener('drop', async event => {
    if (!event.target.closest('[data-drop-product-videos]')) return;
    event.preventDefault();
    host.querySelector('#product-video-drop')?.classList.remove('is-dragging');
    const files = [...(event.dataTransfer?.files || [])].filter(file => file.type.startsWith('video/'));
    if (files.length) {
      await uploadVideos(files);
      renderProductVideoEditor();
      bindProductVideoEditor();
    }
  });
  host.addEventListener('paste', async event => {
    if (!event.target.closest('[data-drop-product-videos]')) return;
    const files = [...(event.clipboardData?.items || [])].filter(item => item.kind === 'file').map(item => item.getAsFile()).filter(file => file?.type.startsWith('video/'));
    if (files.length) {
      event.preventDefault();
      await uploadVideos(files);
      renderProductVideoEditor();
      bindProductVideoEditor();
    }
  });
}
async function uploadVideos(files) {
  const progress = $('product-video-progress');
  const allowedTypes = new Set(['video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v']);
  for (const file of files) {
    if (!allowedTypes.has(file.type)) { toast(`${file.name}: use MP4, WebM or MOV video.`); return; }
    if (file.size <= 0 || file.size > 100 * 1024 * 1024) { toast(`${file.name}: videos must be no larger than 100 MB.`); return; }
  }
  if (progress) progress.textContent = `Uploading ${files.length} ${files.length === 1 ? 'video' : 'videos'}…`;
  try {
    for (const file of files) {
      const config = await api('r2-upload-url', { fileName: file.name, contentType: file.type, size: file.size, mediaKind: 'video' });
      const response = await fetch(config.uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
      if (!response.ok) throw new Error(`Could not upload ${file.name}. Check your R2 bucket CORS settings and try again.`);
      productDraftVideos.push({ url: config.publicUrl, key: config.key, name: file.name, type: file.type, size: file.size });
    }
    if (progress) progress.textContent = `${files.length} ${files.length === 1 ? 'video' : 'videos'} uploaded.`;
    toast(`${files.length} ${files.length === 1 ? 'video' : 'videos'} uploaded.`);
    return true;
  } catch (error) {
    if (progress) progress.textContent = error.message;
    toast(error.message);
    return false;
  }
}
async function uploadImages(files) {
  const uploads = [];
  const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']);
  for (const file of files) {
    if (!allowedTypes.has(file.type)) throw new Error(`${file.name}: use a JPG, PNG, WebP, AVIF or GIF image.`);
    if (file.size > 12 * 1024 * 1024) throw new Error(`${file.name}: image must be 12 MB or smaller.`);
    const config = await api('r2-upload-url', { fileName: file.name, contentType: file.type, size: file.size });
    const response = await fetch(config.uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
    if (!response.ok) throw new Error(`Could not upload ${file.name}. Check the R2 bucket CORS settings and try again.`);
    uploads.push({ url: config.publicUrl, key: config.key, name: file.name });
  }
  return uploads;
}
async function deleteRemovedR2Images(savedProduct) {
  const usedKeys = new Set();
  products.filter(p => p.id !== savedProduct.id).forEach(p => {
    (p.imageKeys || []).forEach(key => { if (key) usedKeys.add(key); });
    (p.variants || []).forEach(v => (v.imageKeys || []).forEach(key => { if (key) usedKeys.add(key); }));
    (p.videoKeys || []).forEach(key => { if (key) usedKeys.add(key); });
    (p.videos || []).forEach(video => { if (video?.key) usedKeys.add(video.key); });
  });
  (savedProduct.imageKeys || []).forEach(key => { if (key) usedKeys.add(key); });
  (savedProduct.variants || []).forEach(v => (v.imageKeys || []).forEach(key => { if (key) usedKeys.add(key); }));
  (savedProduct.videoKeys || []).forEach(key => { if (key) usedKeys.add(key); });
  (savedProduct.videos || []).forEach(video => { if (video?.key) usedKeys.add(video.key); });
  const toDelete = [...new Set(removedMediaKeys)].filter(key => key && !usedKeys.has(key));
  for (const key of toDelete) await api('r2-delete-object', { key }).catch(error => console.warn('Could not remove old R2 image:', error.message));
}
async function saveProduct(event, existing) {
  event.preventDefault(); const form = event.currentTarget; const btn = form.querySelector('button[type="submit"]'); btn.disabled = true; btn.textContent = 'Saving product…';
  try {
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const variants = productDraftVariants.map(variant => ({
      name: String(variant.name || '').trim(), hex: variant.hex || '#9c8b80', storefront: Boolean(variant.storefront),
      images: [...variant.images], imageKeys: [...variant.imageKeys], thumbnailIndex: 0,
      sizes: variant.sizes.map(row => ({ size: String(row.size || '').trim(), stock: Math.max(0, Math.floor(Number(row.stock || 0))), reservedStock: Math.max(0, Number(row.reservedStock || 0)) }))
    }));
    if (!name) throw new Error('Enter a product name.');
    if (!variants.length) throw new Error('Add at least one colour option.');
    if (variants.some(v => !v.name)) throw new Error('Give every colour a name.');
    if (new Set(variants.map(v => v.name.toLowerCase())).size !== variants.length) throw new Error('Each colour name must be unique.');
    if (variants.some(v => !v.images.length)) throw new Error('Upload at least one photo for every colour option.');
    if (variants.some(v => !v.sizes.length)) throw new Error('Add at least one size to every colour option.');
    if (variants.some(v => v.sizes.some(row => !row.size))) throw new Error('Choose a size for every stock row.');
    if (variants.some(v => new Set(v.sizes.map(row => row.size.toLowerCase())).size !== v.sizes.length)) throw new Error('Each size can only appear once per colour.');
    const storefrontVariant = variants.find(v => v.storefront) || variants[0];
    variants.forEach((v, i) => v.storefront = v === storefrontVariant);
    const orderedVariants = [storefrontVariant, ...variants.filter(v => v !== storefrontVariant)];
    const stock = orderedVariants.reduce((total, v) => total + v.sizes.reduce((n, row) => n + row.stock, 0), 0);
    const reservedStock = orderedVariants.reduce((total, v) => total + v.sizes.reduce((n, row) => n + row.reservedStock, 0), 0);
    const allImages = orderedVariants.flatMap(v => v.images);
    const imageKeys = orderedVariants.flatMap(v => v.imageKeys);
    const availability = String(data.get('availability'));
    const outOfStock = data.has('outOfStock') || (availability === 'ready' && stock <= 0);
    const id = existing?.id || name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Date.now().toString().slice(-5);
    const product = {
      id, name, category: String(data.get('category')), price: Number(data.get('price')),
      oldPrice: data.get('oldPrice') ? Number(data.get('oldPrice')) : null, availability,
      stock, reservedStock, outOfStock, variants,
      sizes: [...new Set(variants.flatMap(v => v.sizes.map(row => row.size)))], colours: variants.map(v => v.name),
      images: allImages, imageKeys, description: String(data.get('description') || '').trim(),
      videos: productDraftVideos.map(video => ({ ...video })),
      videoKeys: productDraftVideos.map(video => video.key).filter(Boolean),
      videoUrl: productDraftVideos[0]?.url || '', delivery: existing?.delivery || '',
      lowStockThreshold: Number(data.get('lowStockThreshold') || 3), active: data.has('active'),
      featured: data.has('featured'), bestseller: data.has('bestseller'), updatedAt: fs.serverTimestamp()
    };
    if (!Number.isFinite(product.price) || product.price <= 0) throw new Error('Enter a valid product price.');
    if (!product.images.length) throw new Error('Upload at least one product photo.');
    if (!existing) product.createdAt = fs.serverTimestamp();
    // Read the latest inventory inside a Firestore transaction. A checkout may reserve stock
    // while this editor is open, so never overwrite fresh reservations with stale form values.
    let savedProduct = product;
    await fs.runTransaction(db, async transaction => {
      const ref = fs.doc(db, 'products', id);
      const latestSnap = await transaction.get(ref);
      const latest = latestSnap.exists() ? latestSnap.data() : null;
      const nextVariants = variants.map(variant => ({
        ...variant,
        sizes: variant.sizes.map(row => ({ ...row }))
      }));
      const latestVariants = Array.isArray(latest?.variants) && latest.variants.length
        ? latest.variants
        : (latest && Number(latest.reservedStock || 0) > 0 ? [{
            name: nextVariants[0]?.name,
            sizes: [{ size: nextVariants[0]?.sizes?.[0]?.size || latest.sizes?.[0] || 'One size', reservedStock: Number(latest.reservedStock || 0) }]
          }] : []);

      for (const oldVariant of latestVariants) {
        const nextVariant = nextVariants.find(row => row.name.toLowerCase() === String(oldVariant.name || '').trim().toLowerCase());
        for (const oldSize of oldVariant.sizes || []) {
          const reserved = Math.max(0, Number(typeof oldSize === 'string' ? 0 : oldSize.reservedStock || 0));
          if (!reserved) continue;
          if (!nextVariant) throw new Error(`Cannot remove or rename ${oldVariant.name} while ${reserved} unit(s) are reserved in checkout.`);
          const sizeName = typeof oldSize === 'string' ? oldSize : oldSize.size;
          const nextSize = nextVariant.sizes.find(row => row.size.toLowerCase() === String(sizeName).toLowerCase());
          if (!nextSize) throw new Error(`Cannot remove or rename size ${sizeName} in ${oldVariant.name} while ${reserved} unit(s) are reserved in checkout.`);
          if (Number(nextSize.stock || 0) < reserved) throw new Error(`${oldVariant.name} / ${sizeName} has ${reserved} unit(s) reserved in checkout. Keep at least that quantity in stock.`);
          nextSize.reservedStock = reserved;
        }
      }

      const nextStock = nextVariants.reduce((total, variant) => total + variant.sizes.reduce((sum, row) => sum + Math.max(0, Number(row.stock || 0)), 0), 0);
      const nextReserved = nextVariants.reduce((total, variant) => total + variant.sizes.reduce((sum, row) => sum + Math.max(0, Number(row.reservedStock || 0)), 0), 0);
      if (nextStock < nextReserved) throw new Error(`There are ${nextReserved} units reserved in open checkouts. Stock cannot be reduced below this quantity.`);
      const finalProduct = { ...product, variants: nextVariants, stock: nextStock, reservedStock: nextReserved };
      transaction.set(ref, finalProduct, { merge: true });
      savedProduct = { id, ...finalProduct };
    });
    await deleteRemovedR2Images(savedProduct);
    window.SHOPSEY_INVALIDATE_CATALOG_CACHE?.(); invalidateAdminReadCache(['products']); closeProductModal(); await refreshAll(['products']); toast('Product saved. Colour, size and stock options are up to date.');
  } catch (error) { toast(error.message || 'The product could not be saved.'); }
  finally { btn.disabled = false; btn.textContent = existing ? 'Save product' : 'Add product to shop'; }
}
async function hideProduct(id) {
  const p=products.find(x=>x.id===id);if(!p)return;
  const restore=p.active===false;
  if(!confirm(restore?`Restore ${p.name} to the shop?`:`Remove ${p.name} from the shop?`))return;
  await fs.setDoc(fs.doc(db,'products',id),{active:restore,updatedAt:fs.serverTimestamp()},{merge:true});window.SHOPSEY_INVALIDATE_CATALOG_CACHE?.(); invalidateAdminReadCache(['products']); await refreshAll(['products']);toast(restore?'Product restored.':'Product hidden from the shop.');
}
async function saveDiscount(event){
  event.preventDefault();const data=new FormData(event.currentTarget);const code=String(data.get('code')).trim().toUpperCase().replace(/\s+/g,'');const value=Number(data.get('value'));
  if(!/^[A-Z0-9_-]{3,24}$/.test(code))return toast('Use 3–24 letters, numbers, hyphens or underscores.');
  if(value<=0)return toast('Enter a discount value greater than zero.');
  const offer={code,type:String(data.get('type')),value,minSpend:Number(data.get('minSpend')||0),maxUses:Number(data.get('maxUses')||0),uses:0,expiresAt:String(data.get('expiresAt')||''),active:data.has('active'),updatedAt:fs.serverTimestamp()};
  await fs.setDoc(fs.doc(db,'discounts',code),offer,{merge:true});event.currentTarget.reset();invalidateAdminReadCache(['discounts']);await refreshAll(['discounts']);toast('Discount code saved.');
}
async function toggleDiscount(id){const offer=discounts.find(d=>d.id===id);if(!offer)return;await fs.setDoc(fs.doc(db,'discounts',id),{active:offer.active===false,updatedAt:fs.serverTimestamp()},{merge:true});invalidateAdminReadCache(['discounts']);await refreshAll(['discounts']);toast('Discount code updated.');}
async function deleteDiscount(id){if(!confirm(`Delete discount code ${id}?`))return;await fs.deleteDoc(fs.doc(db,'discounts',id));invalidateAdminReadCache(['discounts']);await refreshAll(['discounts']);toast('Discount code deleted.');}
async function loadSettings() {
  const [delivery,store]=await Promise.all([fs.getDoc(fs.doc(db,'settings','delivery')),fs.getDoc(fs.doc(db,'settings','store'))]);
  if(delivery.exists())Object.entries(delivery.data()).forEach(([key,value])=>{const input=$('delivery-settings-form').elements.namedItem(key);if(input)input.value=value??'';});
  if(store.exists())Object.entries(store.data()).forEach(([key,value])=>{const input=$('store-settings-form').elements.namedItem(key);if(input)input.value=value??'';});
  $('admin-account-form').elements.namedItem('email').value = currentUser?.email || '';
  const notificationSnap = await fs.getDoc(fs.doc(db,'settings','notifications'));
  if(notificationSnap.exists())Object.entries(notificationSnap.data()).forEach(([key,value])=>{const input=$('admin-notification-settings-form').elements.namedItem(key);if(input){if(input.type==='checkbox')input.checked=Boolean(value);else input.value=value??'';}});
}
async function saveSettings(form,docId){
  const data=Object.fromEntries(new FormData(form).entries());
  Object.keys(data).forEach(key=>{if(['dispatchFee','outsideAccraFee','busFee'].includes(key))data[key]=data[key]===''?null:Number(data[key]);});
  await fs.setDoc(fs.doc(db,'settings',docId),{...data,updatedAt:fs.serverTimestamp()},{merge:true});toast('Store settings saved.');
}

function openEmailComposer(mode='custom', ids=[]) {
  emailComposeMode=mode; emailComposeIds=[...ids];
  const input=$('admin-email-form').elements.namedItem('customEmails');
  input.value=''; input.required=mode==='custom'; input.placeholder=mode==='custom'?'name@example.com, another@example.com':'Optional extra email addresses';
  const labels={messages:`${ids.length} selected customer message${ids.length===1?'':'s'}`,subscribers:`${ids.length} selected subscriber${ids.length===1?'':'s'}`,allSubscribers:'All subscribed customers',custom:'Enter one or more email addresses'};
  $('admin-email-recipient-summary').textContent=labels[mode]||'Email recipients';
  $('admin-email-feedback').textContent=''; $('admin-email-form').elements.namedItem('subject').value=''; $('admin-email-form').elements.namedItem('message').value='';
  $('admin-email-modal').classList.add('active'); document.body.classList.add('admin-modal-open');
}
function closeEmailComposer(){ $('admin-email-modal').classList.remove('active'); document.body.classList.remove('admin-modal-open'); }
async function sendAdminEmail(event){
  event.preventDefault(); const form=event.currentTarget; const button=form.querySelector('button[type="submit"]'); const data=new FormData(form); button.disabled=true; button.textContent='Sending…'; $('admin-email-feedback').textContent='';
  try {
    const result=await api('admin-send-email',{mode:emailComposeMode,ids:emailComposeIds,emails:String(data.get('customEmails')||''),subject:data.get('subject'),message:data.get('message')});
    $('admin-email-feedback').textContent=`Sent to ${result.sent} recipient${result.sent===1?'':'s'}${result.failed?`; ${result.failed} failed`:''}.`;
    toast(`Email sent to ${result.sent} recipient${result.sent===1?'':'s'}.`);
    if(!result.failed) setTimeout(closeEmailComposer,900);
  } catch(error){ $('admin-email-feedback').textContent=error.message; toast(error.message); }
  finally{button.disabled=false;button.textContent='Send email';}
}
async function saveAdminProfile(event){
  event.preventDefault(); const form=event.currentTarget; const data=new FormData(form); const email=String(data.get('email')||'').trim(); const password=String(data.get('password')||''); const confirm=String(data.get('confirmPassword')||'');
  if(password&&password!==confirm)return toast('The new passwords do not match.');
  const button=form.querySelector('button[type="submit"]');button.disabled=true;button.textContent='Updating…';
  try{const result=await api('admin-profile-update',{email,password});if(result.requiresReauth){await authSdk.signOut(auth);currentUser=null;showLogin();showLoginError('Your password has been updated. Sign in again with your new password.');return;}await firebase.authSdk.reload(currentUser);currentUser=firebase.auth.currentUser||currentUser;$('admin-account-label').textContent=currentUser.email||result.email;$('admin-account-form').elements.namedItem('email').value=currentUser.email||result.email;$('admin-account-form').elements.namedItem('password').value='';$('admin-account-form').elements.namedItem('confirmPassword').value='';toast('Administrator email address updated.');}
  catch(error){toast(error.message);}finally{button.disabled=false;button.textContent='Update sign-in details';}
}
async function saveNotificationSettings(event){
  event.preventDefault(); const form=event.currentTarget; const data=Object.fromEntries(new FormData(form).entries());
  data.lowStockAlerts=form.elements.namedItem('lowStockAlerts').checked; data.newOrderAlerts=form.elements.namedItem('newOrderAlerts').checked;
  try{await fs.setDoc(fs.doc(db,'settings','notifications'),{...data,updatedAt:fs.serverTimestamp()},{merge:true});toast('Email notification settings saved.');}catch(error){toast(error.message);}
}
async function moderateReview(id,status){try{await api('admin-review-status',{reviewId:id,status});invalidateAdminReadCache(['reviews']);await refreshAll(['reviews']);toast(status==='approved'?'Review published.':status==='rejected'?'Review rejected.':'Review moved to pending.');}catch(error){toast(error.message);}}
async function deleteReview(id){if(!confirm('Delete this review permanently?'))return;try{await fs.deleteDoc(fs.doc(db,'reviews',id));invalidateAdminReadCache(['reviews']);await refreshAll(['reviews']);toast('Review deleted.');}catch(error){toast(error.message);}}
function toggleMobileSidebar(force){const sidebar=document.querySelector('.admin-sidebar');const backdrop=$('admin-sidebar-backdrop');const toggle=$('admin-sidebar-toggle');const open=typeof force==='boolean'?force:!sidebar.classList.contains('is-open');sidebar.classList.toggle('is-open',open);backdrop.classList.toggle('active',open);toggle?.setAttribute('aria-expanded',String(open));toggle?.setAttribute('aria-label',open?'Close dashboard navigation':'Open dashboard navigation');toggle.innerHTML=`<i class="fa-solid ${open?'fa-xmark':'fa-bars'}"></i>`;}

function bind() {
  $('admin-login-form').addEventListener('submit',async e=>{e.preventDefault();showLoginError('');$('admin-login-submit').disabled=true;$('admin-login-submit').textContent='Signing in…';try{await signIn($('admin-email').value.trim(),$('admin-password').value);}catch(error){showLoginError(error.message);}finally{$('admin-login-submit').disabled=false;$('admin-login-submit').textContent='Sign in';}});
  $('admin-signout').addEventListener('click',async()=>{if(auth)await authSdk.signOut(auth);currentUser=null;$('admin-account-label').textContent='Not signed in';showLogin();});
  $('admin-nav').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)setTab(b.dataset.tab);});
  document.querySelectorAll('[data-go-tab]').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.goTab)));
  $('refresh-data').addEventListener('click',()=>refreshAll(null,true));
  ['order-search','order-status-filter'].forEach(id=>$(id).addEventListener('input',renderOrders));
  ['transaction-search','transaction-filter'].forEach(id=>$(id).addEventListener('input',renderTransactions));
  ['product-search','product-category-filter','product-visibility-filter'].forEach(id=>$(id).addEventListener('input',renderProducts));
  $('customer-search').addEventListener('input',renderCustomers);
  $('orders-table').addEventListener('change',e=>{const c=e.target.closest('.order-check');if(!c)return;c.checked?selectedOrders.add(c.value):selectedOrders.delete(c.value);renderOrders();});
  $('orders-table').addEventListener('click',e=>{const b=e.target.closest('[data-open-order]');if(b)openOrder(b.dataset.openOrder);});
  $('overview-orders').addEventListener('click',e=>{const b=e.target.closest('[data-open-order]');if(b){setTab('orders');openOrder(b.dataset.openOrder);}});
  $('bulk-order-status').addEventListener('change',renderOrders);$('bulk-update-orders').addEventListener('click',bulkUpdateOrders);
  $('export-orders').addEventListener('click',exportOrders);$('export-transactions').addEventListener('click',exportTransactions);$('export-subscribers').addEventListener('click',exportSubscribers);
  $('add-product').addEventListener('click',()=>productModal());$('products-table').addEventListener('click',e=>{const edit=e.target.closest('[data-edit-product]');const hide=e.target.closest('[data-hide-product]');if(hide){e.stopPropagation();hideProduct(hide.dataset.hideProduct);return;}const row=e.target.closest('[data-product-row]');if(row)productModal(products.find(p=>p.id===(edit?.dataset.editProduct||row.dataset.productRow)));});$('products-table').addEventListener('keydown',e=>{const row=e.target.closest('[data-product-row]');if(row&&(e.key==='Enter'||e.key===' ')){e.preventDefault();productModal(products.find(p=>p.id===row.dataset.productRow));}});
  $('close-product-modal').addEventListener('click',closeProductModal);$('product-modal-backdrop').addEventListener('click',e=>{if(e.target.id==='product-modal-backdrop')closeProductModal();});
  $('close-order-drawer').addEventListener('click',closeOrder);$('order-drawer-backdrop').addEventListener('click',closeOrder);document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeOrder();closeProductModal();}});
  $('discount-form').addEventListener('submit',saveDiscount);$('discounts-table').addEventListener('click',e=>{const t=e.target.closest('[data-toggle-discount]'),d=e.target.closest('[data-delete-discount]');if(t)toggleDiscount(t.dataset.toggleDiscount);if(d)deleteDiscount(d.dataset.deleteDiscount);});
  $('delivery-settings-form').addEventListener('submit',e=>{e.preventDefault();saveSettings(e.currentTarget,'delivery').catch(err=>toast(err.message));});
  $('store-settings-form').addEventListener('submit',e=>{e.preventDefault();saveSettings(e.currentTarget,'store').catch(err=>toast(err.message));});
  $('admin-sidebar-toggle').addEventListener('click',()=>toggleMobileSidebar()); $('admin-sidebar-backdrop').addEventListener('click',()=>toggleMobileSidebar(false));
  $('admin-nav').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)setTimeout(()=>toggleMobileSidebar(false),0);});
  $('messages-table').addEventListener('change',e=>{const c=e.target.closest('.message-check');if(!c)return;c.checked?selectedMessages.add(c.value):selectedMessages.delete(c.value);renderMessages();});
  $('messages-table').addEventListener('click',e=>{const b=e.target.closest('[data-email-message]');if(b)openEmailComposer('messages',[b.dataset.emailMessage]);});
  $('clear-message-selection').addEventListener('click',()=>{selectedMessages.clear();renderMessages();});
  $('email-selected-messages').addEventListener('click',()=>openEmailComposer('messages',[...selectedMessages]));
  $('subscribers-table').addEventListener('change',e=>{const c=e.target.closest('.subscriber-check');if(!c)return;c.checked?selectedSubscribers.add(c.value):selectedSubscribers.delete(c.value);renderSubscribers();});
  $('clear-subscriber-selection').addEventListener('click',()=>{selectedSubscribers.clear();renderSubscribers();});
  $('email-selected-subscribers').addEventListener('click',()=>openEmailComposer('subscribers',[...selectedSubscribers]));
  $('email-all-subscribers').addEventListener('click',()=>openEmailComposer('allSubscribers',[]));
  $('compose-customer-email').addEventListener('click',()=>openEmailComposer('custom',[]));
  $('admin-email-form').addEventListener('submit',sendAdminEmail); $('close-admin-email').addEventListener('click',closeEmailComposer);
  $('admin-email-modal').addEventListener('click',e=>{if(e.target.id==='admin-email-modal')closeEmailComposer();});
  $('admin-account-form').addEventListener('submit',saveAdminProfile); $('admin-notification-settings-form').addEventListener('submit',saveNotificationSettings);
  $('review-status-filter').addEventListener('change',renderReviews); $('reviews-table').addEventListener('click',e=>{const action=e.target.closest('[data-review-status]');const del=e.target.closest('[data-review-delete]');if(action)moderateReview(action.dataset.reviewId,action.dataset.reviewStatus);if(del)deleteReview(del.dataset.reviewDelete);});
  $('email-selected-messages').disabled=true;
}

bind();
if (!firebase?.db) {
  showLoginError('Firebase public configuration could not be loaded. Add your Firebase web app values and Firebase Admin service account to Netlify, then redeploy.');
  $('admin-login-submit').disabled=true;
} else {
  let activatingUid = '';
  let authRun = 0;
  firebase.authSdk.onAuthStateChanged(firebase.auth, async user => {
    const run = ++authRun;
    if (!user) { currentUser = null; activatingUid = ''; showLogin(); return; }
    if (activatingUid === user.uid && !$('admin-app').hidden) return;
    activatingUid = user.uid;
    auth = firebase.auth; db = firebase.db; fs = firebase.firestore; authSdk = firebase.authSdk;

    let adminSnap;
    try {
      adminSnap = await fs.getDoc(fs.doc(db, 'admins', user.uid));
    } catch (authError) {
      if (run !== authRun) return;
      // Do not falsely sign the user out when the authorization check is temporarily unavailable.
      showLogin();
      showLoginError(`We could not verify administrator access. Check your connection and try again. ${authError.message || ''}`.trim());
      return;
    }
    if (run !== authRun) return;
    if (!adminSnap.exists() || adminSnap.data().active === false || adminSnap.data().role !== 'admin') {
      currentUser = null;
      await authSdk.signOut(auth).catch(() => {});
      showLogin();
      showLoginError('This account is not authorised to manage SHOP SEY.');
      return;
    }

    // Authorization is complete. Switch to the real dashboard immediately.
    currentUser = user;
    showApp();
    const requestedTab = location.hash.replace('#', '');
    try {
      setTab(requestedTab && document.getElementById(`view-${requestedTab}`) ? requestedTab : 'overview');
    } catch (tabError) {
      console.warn('[SHOP SEY admin] Could not restore the requested tab:', tabError);
      setTab('overview');
    }

    const [seedResult, settingsResult] = await Promise.allSettled([seedInitialData(), loadSettings()]);
    if (run !== authRun) return;
    if (seedResult.status === 'rejected') console.warn('[SHOP SEY admin] Initial catalogue setup skipped:', seedResult.reason);
    if (settingsResult.status === 'rejected') console.warn('[SHOP SEY admin] Store settings could not be loaded:', settingsResult.reason);
    try {
      await refreshAll();
    } catch (dashboardError) {
      // Keep the authorized dashboard on screen. A Refresh action can be used after rules or
      // connectivity are corrected; the sign-in screen is never shown for a data-load failure.
      console.error('[SHOP SEY admin] Dashboard data could not be rendered:', dashboardError);
      toast(`You're signed in. The dashboard needs a refresh: ${dashboardError.message || 'Some data could not load.'}`);
    }
    if (seedResult.status === 'rejected' || settingsResult.status === 'rejected') {
      toast('Dashboard opened. Some store settings or initial catalogue data could not be loaded.');
    }
  });
}
