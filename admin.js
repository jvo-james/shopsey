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
let orders = [], transactions = [], products = [], discounts = [], customers = [], messages = [], subscribers = [], reviews = [], storeVideos = [], abandonedCarts = [];
let abandonedCartsFetchedAt = 0, abandonedCartsFetchPromise = null;
const ABANDONED_CARTS_CACHE_MS = 60000;
let selectedAbandonedCarts = new Set();
let pendingOrders = [];
let pendingOrdersLoadedAt = 0;
let selectedOrders = new Set(), selectedMessages = new Set(), selectedSubscribers = new Set(), activeOrder = null, toastTimer;
let productDraftVariants = [], productDraftVideos = [], removedImageKeys = [], emailComposeMode = 'custom', emailComposeIds = [];
const productVariantUploadStates = new Map();
const productVariantUploadQueues = new Map();
const uploadingVariants = new Set();
let storeVideoEditing = null, storeVideoDraftAsset = null, storeVideoOriginalAsset = null, storeVideoUploadFile = null, storeVideoUploading = false, activeStoreVideoXhr = null, cancelStoreVideoUploadRequested = false, storeVideoUploadState = null, storeVideoPreviewObjectUrl = '';
let bulkStoreVideoFiles = [], bulkStoreVideoAssets = [], bulkStoreVideoUploading = false, bulkStoreVideoIndex = 0;
let productVideoUploadState = null, productVideoUploading = false, productVideoUploadQueue = null, activeProductVideoXhr = null, cancelProductVideoUploadRequested = false;
const sizeOptions = [...new Set(['One size','XXS','XS','S','M','L','XL','XXL','XXXL','24','25','26','27','28','29','30','31','32','33','34','35','36','37','38','39','40','41','42','43','44','45','46', ...(window.SHOPSEY_FREE_SIZES || [])])];
const orderStatuses = ['Order received','Preparing','Ready','Ready for dispatch','Dispatched','Shipped from China','In transit to Ghana','Arrived in Ghana','Customs clearance','At local station','Out for delivery','Delivered','On hold','Cancelled'];
const categories = window.SHOPSEY_CATEGORIES || ['Tops','Dresses','Pants','Shoes','Bags','Essentials'];
const dealOptions = window.SHOPSEY_DEALS || [];
const availabilityOptions = [{value:'ready',label:'Readily available'},{value:'handmade',label:'Custom made'},{value:'china',label:'China order'}];

const siteImageGroups = [
  { title:'Brand images', description:'The browser icon and image shown when someone shares your website link.', assets:[
    ['brandFavicon','Browser icon','The small icon shown in browser tabs.'],
    ['brandSocialCard','Link preview image','The image shown when someone shares your website link.']
  ]},
  { title:'Homepage', description:'The main photos customers see on the home page.', assets:[
    ['homeHero','Main homepage banner','The large image behind the homepage welcome message.'],
    ['homeEditorial','Homepage feature','The large image beside the featured collection text.'],
    ['homeBag','Bag feature','The image used for the featured bag shortcut.'],
    ['homeDeliveryBackground','Delivery section','The background image used in the delivery feature.']
  ]},
  { title:'Homepage category cards', description:'Photos used on the quick category links.', assets:[
    ['categorySetsBackground','Two-Piece category',''],['categoryDressesBackground','Dresses category',''],['categoryTopsBackground','Body Shapers category',''],['categoryAccessoriesBackground','Bags category',''],['categoryKitchenBackground','Kitchen Finds category','']
  ]},
  { title:'Shop departments', description:'The large image cards above the product catalogue.', assets:[
    ['departmentClothing','Clothing department',''],['departmentShoes','Shoes & accessories department',''],['departmentHome','Home & lifestyle department',''],['departmentWholesale','Wholesale collection','']
  ]},
  { title:'Header drop-down images', description:'The feature photos shown when customers open a department from the main header.', assets:[
    ['navDeals','Deals menu',''],['navClothing','Clothing menu',''],['navAccessories','Shoes & accessories menu',''],['navLifestyle','Home & lifestyle menu','']
  ]},
  { title:'Shop by deal cards', description:'Each deal has its own photo. Keep these images consistent in style and brightness.', assets:[
    ['dealCard3For50','3 for GH₵50',''],['dealCard4For100','4 for GH₵100',''],['dealCard3For100','3 for GH₵100',''],['dealCard3For120','3 for GH₵120',''],['dealCard5For100','5 for GH₵100',''],['dealCard2For150','2 for GH₵150',''],['dealCard2For180','2 for GH₵180',''],['dealCard2For250','2 for GH₵250',''],['dealCard2For100','2 for GH₵100',''],['dealCard2For120','2 for GH₵120','']
  ]},
  { title:'Other pages', description:'Photos used on the contact and delivery information pages, the welcome pop-up and fallback product cards.', assets:[
    ['welcomeModalPhoto','Welcome pop-up photo','The photo shown in the first-visit welcome pop-up.'],['contactHero','Contact page banner',''],['shippingHero','Delivery information banner',''],['fallbackFashion','Fallback fashion photo','']
  ]}
];
let siteImageOverrides = {}, siteImageKeys = {}, siteImageOriginalKeys = {};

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
  // Remove only the original, unchanged demo records created by the previous first-run setup.
  // The server checks each record against its exact original details; admin-edited products stay.
  try {
    const cleanup = await api('cleanup-demo-catalogue');
    if (cleanup.removedCount > 0) {
      toast(`Removed ${cleanup.removedCount} untouched demo product${cleanup.removedCount === 1 ? '' : 's'}. Your own products were kept.`);
    }
  } catch (error) {
    console.warn('[SHOP SEY admin] Demo product cleanup could not run:', error.message);
  }

  // Keep the existing welcome discount setup. No products are seeded into the catalogue.
  const sey10 = await fs.getDoc(fs.doc(db,'discounts','SEY10'));
  if (!sey10.exists()) await fs.setDoc(fs.doc(db,'discounts','SEY10'),{code:'SEY10',type:'percent',value:10,minSpend:0,maxUses:0,uses:0,active:true,expiresAt:'',createdAt:fs.serverTimestamp()});
}
async function signIn(email,password) {
  if (!firebase?.auth || !firebase?.firestore) throw new Error('Firebase is not configured. Follow SHOP_SEY_SETUP.md and add the Firebase variables to Netlify first.');
  auth = firebase.auth; db = firebase.db; fs = firebase.firestore; authSdk = firebase.authSdk;
  await authSdk.signInWithEmailAndPassword(auth,email,password);
}
async function refreshCollection(name) {
  const snapshot = await fs.getDocs(fs.collection(db,name));
  const records = snapshot.docs.map(doc=>({id:doc.id,...doc.data()}));
  if (name === 'products' && window.SHOPSEY_NORMALIZE_PRODUCT) {
    return records.map(product => window.SHOPSEY_NORMALIZE_PRODUCT(product.id, product));
  }
  return records;
}
async function refreshAll() {
  toast('Refreshing store data…');
  const collections = [
    ['orders', value => { orders = value; }],
    ['transactions', value => { transactions = value; }],
    ['products', value => { products = value; }],
    ['discounts', value => { discounts = value; }],
    ['customers', value => { customers = value; }],
    ['messages', value => { messages = value; }],
    ['subscribers', value => { subscribers = value; }],
    ['reviews', value => { reviews = value; }]
  ];
  const results = await Promise.all(collections.map(async ([name, assign]) => {
    try { assign(await refreshCollection(name)); return null; }
    catch (error) { console.warn(`[SHOP SEY admin] Could not load ${name}:`, error); return { name, error }; }
  }));
  try {
    const videoResult = await api('store-videos', { action: 'list' });
    storeVideos = Array.isArray(videoResult.videos) ? videoResult.videos : [];
  } catch (error) {
    console.warn('[SHOP SEY admin] Could not load videos:', error);
    results.push({ name: 'videos', error });
  }
  orders.sort((a,b)=>(b.createdAt?.toMillis?.()||new Date(b.createdAt||0).getTime())-(a.createdAt?.toMillis?.()||new Date(a.createdAt||0).getTime()));
  transactions.sort((a,b)=>(b.createdAt?.toMillis?.()||new Date(b.createdAt||0).getTime())-(a.createdAt?.toMillis?.()||new Date(a.createdAt||0).getTime()));
  products.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||'')));
  discounts.sort((a,b)=>String(a.code||'').localeCompare(String(b.code||'')));
  messages.sort((a,b)=>(b.createdAt?.toMillis?.()||new Date(b.createdAt||0).getTime())-(a.createdAt?.toMillis?.()||new Date(a.createdAt||0).getTime()));
  subscribers.sort((a,b)=>(b.createdAt?.toMillis?.()||new Date(b.createdAt||0).getTime())-(a.createdAt?.toMillis?.()||new Date(a.createdAt||0).getTime()));
  storeVideos.sort((a,b)=>Number(a.sortOrder||0)-Number(b.sortOrder||0) || (b.createdAt?.toMillis?.()||new Date(b.createdAt||0).getTime())-(a.createdAt?.toMillis?.()||new Date(a.createdAt||0).getTime()));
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
  return `<tr data-record-kind="order" data-record-id="${safe(order.id)}" tabindex="0" aria-label="Open order ${safe(order.orderNumber || order.id)}">
    <td>${withCheck?`<input class="admin-checkbox order-check" type="checkbox" value="${safe(order.id)}" ${selectedOrders.has(order.id)?'checked':''} aria-label="Select ${safe(order.orderNumber)}">`:''}</td>
    <td><button class="admin-order-link" data-open-order="${safe(order.id)}">${safe(order.orderNumber || '—')}</button><small>${order.orderType === 'wholesale' ? '<strong class="admin-wholesale-order-label">Wholesale order</strong>' : 'Retail order'} · ${dateText(order.createdAt)}</small></td>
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
  $('metric-low-stock').textContent = String(products.filter(p=>p.active!==false && (((p.availability||'ready')==='ready' && Number(p.stock||0)-Number(p.reservedStock||0)<=Number(p.lowStockThreshold??3)) || (p.wholesaleEnabled===true && Number(p.wholesaleStock||0)-Number(p.wholesaleReservedStock||0)<=Number(p.lowStockThreshold??3)))).length);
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
  const selectedYango = orders.filter(o=>selectedOrders.has(o.id)&&o.customer?.deliveryMethod==='Yango delivery');
  $('bulk-yango-email').disabled = selectedYango.length===0; $('bulk-yango-whatsapp').disabled = selectedYango.length===0;
}
async function emailYangoReadyCustomers(){
  const ids=orders.filter(o=>selectedOrders.has(o.id)&&o.customer?.deliveryMethod==='Yango delivery').map(o=>o.id);
  if(!ids.length)return;
  const button=$('bulk-yango-email');button.disabled=true;button.textContent='Sending…';
  try{const result=await api('admin-send-email',{mode:'yangoReady',ids});toast(`Yango-ready email sent to ${result.sent} customer${result.sent===1?'':'s'}.${result.skipped?` ${result.skipped} order(s) were not eligible yet.`:''}`);}
  catch(error){toast(error.message);}finally{button.textContent='Email Yango-ready customers';renderOrders();}
}
function whatsappYangoCustomers(){
  const selected=orders.filter(o=>selectedOrders.has(o.id)&&o.customer?.deliveryMethod==='Yango delivery'&&o.createdAt&&Date.now()-(o.createdAt.toMillis?.()??new Date(o.createdAt).getTime())>=24*60*60*1000);
  if(!selected.length)return toast('Selected Yango orders must be at least 24 hours old before sending a ready message.');
  const links=selected.map(order=>{const c=order.customer||{};const phone=String(c.phone||'').replace(/\D/g,'').replace(/^0/,'233');const msg=`Hello ${c.firstName||'there'}, your SHOP SEY order ${order.orderNumber||''} has been packed and is ready for Yango. You may request your ride now, between 12pm and 6pm only. Please arrange and pay for the ride directly in the Yango app.`;return phone?`<a href="https://wa.me/${phone}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${safe(order.orderNumber||order.id)} · ${safe(c.firstName||'Customer')} ${safe(c.lastName||'')}</a>`:'';}).filter(Boolean);
  if(!links.length)return toast('No selected Yango orders have a valid phone number.');
  const win=window.open('','_blank');if(!win)return toast('Allow pop-ups to open the WhatsApp message links.');
  win.document.write(`<!doctype html><title>Yango WhatsApp messages</title><meta name="viewport" content="width=device-width"><body style="font:16px Arial;padding:24px;line-height:1.7"><h2>WhatsApp messages</h2><p>Open each customer chat and press Send in WhatsApp. Messages are not sent automatically.</p><ul>${links.map(link=>`<li>${link}</li>`).join('')}</ul></body>`);win.document.close();
}
function filteredTransactions() {
  const q=($('transaction-search')?.value||'').trim().toLowerCase(), f=$('transaction-filter')?.value||'all';
  return transactions.filter(t=>(f==='all'||t.status===f)&&(!q||[t.reference,t.orderNumber,t.customerEmail,t.customerName,t.channel,t.orderType].join(' ').toLowerCase().includes(q)));
}
function renderTransactions() {
  const rows=filteredTransactions().map(t=>`<tr data-record-kind="transaction" data-record-id="${safe(t.reference || t.id)}" tabindex="0" aria-label="Open transaction ${safe(t.reference || t.orderNumber || '')}"><td><strong>${safe(t.orderNumber||'—')}</strong><small>${safe(t.reference)}</small><small class="${t.orderType==='wholesale'?'admin-wholesale-order-label':''}">${t.orderType==='wholesale'?'Wholesale':'Retail'}</small></td><td>${dateText(t.paidAt||t.createdAt)}</td><td>${safe(t.customerName||'—')}<small>${safe(t.customerEmail||'')}</small></td><td>${safe(t.channel||'—')}</td><td><strong>${money(t.amount)}</strong></td><td>${statusPill(t.status)}${t.refundStatus?`<small>Refund: ${safe(t.refundStatus)}</small>`:''}</td></tr>`).join('');
  $('transactions-table').innerHTML=table(['Order / payment reference','Date','Customer','Channel','Amount','Payment status'],rows,'No transactions have been recorded.');
}
function renderProducts() {
  const q=($('product-search')?.value||'').trim().toLowerCase(), cat=$('product-category-filter')?.value||'all', filter=$('product-visibility-filter')?.value||'all';
  const filtered=products.filter(p=>(!q||`${p.name} ${p.id} ${p.category}`.toLowerCase().includes(q))&&(cat==='all'||p.category===cat)&&(filter==='all'||(filter==='active'&&p.active!==false)||(filter==='hidden'&&p.active===false)||(filter==='out'&&p.availability==='ready'&&(p.outOfStock||Number(p.stock||0)-Number(p.reservedStock||0)<=0))));
  const rows=filtered.map(p=>{const thumb=p.variants?.find(v=>v.storefront)?.images?.[0]||p.images?.[0]||'';return `<tr data-product-row="${safe(p.id)}" tabindex="0" role="button" aria-label="Manage ${safe(p.name)}"><td><div class="admin-product-cell"><img src="${safe(thumb)}" alt=""><div><strong>${safe(p.name)}</strong><small>${safe(p.category)} · ${safe(p.id)}</small></div></div></td><td>${money(p.price)}${p.oldPrice?`<small><s>${money(p.oldPrice)}</s></small>`:''}</td><td>${p.wholesaleEnabled || p.wholesaleOnly ? `<span class="admin-status-pill is-wholesale">Wholesale · ${money(p.wholesalePrice || 0)}</span><small>MOQ ${Number(p.wholesaleMOQ || 1)} · ${Math.max(0,Number(p.wholesaleStock||0)-Number(p.wholesaleReservedStock||0))} available</small>` : '<span class="admin-muted-inline">Retail only</span>'}</td><td>${Number(p.stock||0)}${Number(p.reservedStock||0)>0?`<small>${Number(p.reservedStock||0)} reserved at checkout</small>`:''}</td><td>${safe(availabilityOptions.find(a=>a.value===p.availability)?.label||p.availability||'Readily available')}</td><td>${p.active===false?statusPill('Hidden'):p.availability==='ready'&&(p.outOfStock||Number(p.stock||0)-Number(p.reservedStock||0)<=0)?statusPill('Out of stock'):statusPill('Active')}</td><td><div class="admin-product-actions"><button class="admin-small-action" data-edit-product="${safe(p.id)}">Manage</button><button class="admin-small-action danger" data-hide-product="${safe(p.id)}">${p.active===false?'Restore':'Remove'}</button></div></td></tr>`;}).join('');
  $('products-table').innerHTML=table(['Product','Retail price','Wholesale','Retail stock','Availability','Listing','Actions'],rows,'No products match this filter.');
}
function collectCustomers() {
  const map=new Map();
  customers.forEach(customer=>{
    const key=String(customer.email||'').toLowerCase(); if(!key)return;
    map.set(key,{uid:customer.uid||customer.id,email:key,name:`${customer.firstName||''} ${customer.lastName||''}`.trim(),phone:customer.phone||'',country:customer.country||'Ghana',role:String(customer.role||customer.accountRole||'customer').toLowerCase(),orders:Number(customer.ordersCount||0),spent:Number(customer.totalSpent||0),lastOrder:customer.lastOrderAt||null,createdAt:customer.createdAt||null});
  });
  const orderTotals=new Map();
  orders.forEach(order=>{
    const c=order.customer||{},key=String(c.email||'').toLowerCase();if(!key)return;
    const existing=orderTotals.get(key)||{name:`${c.firstName||''} ${c.lastName||''}`.trim(),phone:c.phone||'',country:c.country||'Ghana',role:'customer',orders:0,spent:0,lastOrder:null};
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
  $('customers-table').innerHTML=table(['Customer','Email / phone','Country','Wholesale shopping','Orders','Total spent','Last order'],list.map(c=>`<tr data-record-kind="customer" data-record-id="${safe(c.email)}" tabindex="0" aria-label="Open customer ${safe(c.email)}"><td><strong>${safe(c.name||'Customer')}</strong></td><td>${safe(c.email)}<small>${safe(c.phone)}</small></td><td>${safe(c.country)}</td><td>${statusPill('Open to everyone')}</td><td>${c.orders}</td><td><strong>${money(c.spent)}</strong></td><td>${dateText(c.lastOrder)}</td></tr>`).join(''),'No customer records yet.');
}
function renderDiscounts() {
  $('discounts-table').innerHTML=table(['Code','Offer','Usage','Expiry','Status','Action'],discounts.map(d=>`<tr data-record-kind="discount" data-record-id="${safe(d.id)}" tabindex="0" aria-label="Open discount ${safe(d.code||d.id)}"><td><strong>${safe(d.code||d.id)}</strong></td><td>${d.type==='fixed'?money(d.value):`${Number(d.value)}%`}<small>Min. spend ${money(d.minSpend)}</small></td><td>${Number(d.uses||0)}${d.maxUses?` / ${d.maxUses}`:' / ∞'}</td><td>${d.expiresAt?safe(d.expiresAt):'No expiry'}</td><td>${statusPill(d.active===false?'Inactive':'Active')}</td><td><button class="admin-small-action" data-toggle-discount="${safe(d.id)}">${d.active===false?'Activate':'Pause'}</button> <button class="admin-small-action danger" data-delete-discount="${safe(d.id)}">Delete</button></td></tr>`).join(''),'No discount codes created yet.');
}
function renderMessages() {
  const rows = messages.map(m=>`<tr data-record-kind="message" data-record-id="${safe(m.id)}" tabindex="0" aria-label="Open message from ${safe(m.name)}"><td><input class="admin-checkbox message-check" type="checkbox" value="${safe(m.id)}" ${selectedMessages.has(m.id)?'checked':''} aria-label="Select message from ${safe(m.name)}"></td><td>${dateText(m.createdAt)}</td><td><strong>${safe(m.name)}</strong><small>${safe(m.email)}${m.phone?` · ${safe(m.phone)}`:''}</small></td><td>${safe(m.subject)}</td><td>${safe(m.message).slice(0,110)}${String(m.message||'').length>110?'…':''}</td><td>${statusPill(m.status==='new'?'New':'Read')}</td><td><button class="admin-small-action" data-email-message="${safe(m.id)}">Email</button></td></tr>`).join('');
  $('messages-table').innerHTML=table(['','Received','Customer','Subject','Message','Status','Reply'],rows,'No customer messages yet.');
  $('selected-messages-count').textContent = `${selectedMessages.size} selected`;
  $('email-selected-messages').disabled = selectedMessages.size === 0;
}
function renderSubscribers() {
  const rows = subscribers.map(s=>`<tr data-record-kind="subscriber" data-record-id="${safe(s.id)}" tabindex="0" aria-label="Open subscriber ${safe(s.email)}"><td><input class="admin-checkbox subscriber-check" type="checkbox" value="${safe(s.id)}" ${selectedSubscribers.has(s.id)?'checked':''} aria-label="Select subscriber ${safe(s.email)}"></td><td><strong>${safe(s.email)}</strong></td><td>${dateText(s.createdAt)}</td><td>${statusPill(s.status||'subscribed')}</td></tr>`).join('');
  $('subscribers-table').innerHTML=table(['','Email address','Joined','Status'],rows,'No subscribers yet.');
  $('selected-subscribers-count').textContent = `${selectedSubscribers.size} selected`;
  $('email-selected-subscribers').disabled = selectedSubscribers.size === 0;
}
function renderReviews() {
  const list = reviews;
  const rows = list.map(r => {
    const isVisible = !['rejected','deleted'].includes(String(r.status || 'published').toLowerCase());
    const rating = Math.max(0, Math.min(5, Number(r.stars || 0)));
    return `<tr data-record-kind="review" data-record-id="${safe(r.id)}" tabindex="0" aria-label="Open review for ${safe(r.productName || r.productId)}"><td><strong>${safe(r.productName || r.productId)}</strong><small>${safe(r.orderNumber || '')}</small></td><td><strong>${safe(r.name || 'Customer')}</strong><small>${safe(r.location || '')}</small></td><td><span class="review-admin-stars" aria-label="${rating} out of 5 stars">${'★'.repeat(rating)}${'☆'.repeat(5-rating)}</span></td><td class="review-admin-feedback">${safe(r.feedback)}</td><td>${dateText(r.createdAt)}</td><td>${statusPill(isVisible ? 'Live' : 'Hidden')}</td><td><div class="admin-product-actions"><button class="admin-small-action danger" data-review-delete="${safe(r.id)}"><i class="fa-regular fa-trash-can"></i> Delete</button></div></td></tr>`;
  }).join('');
  $('reviews-table').innerHTML = table(['Product / order','Customer','Rating','Feedback','Submitted','Visibility','Actions'],rows,'No customer reviews have been submitted yet.');
}
function storeVideoAssetUrl(video) { return String(video?.videoUrl || video?.url || video?.src || '').trim(); }
function storeVideoDate(value) { return dateText(value); }
function renderStoreVideos() {
  const host = $('store-videos-grid');
  if (!host) return;
  const query = String($('store-video-search')?.value || '').trim().toLowerCase();
  const filter = $('store-video-filter')?.value || 'all';
  const published = storeVideos.filter(video => video.active === true).length;
  $('store-video-count').textContent = String(storeVideos.length);
  $('store-video-published').textContent = String(published);
  $('store-video-drafts').textContent = String(storeVideos.length - published);
  const rows = storeVideos.filter(video => {
    const text = [video.title, video.description, video.category, video.productName].join(' ').toLowerCase();
    return (!query || text.includes(query)) && (filter === 'all' || (filter === 'published' ? video.active === true : video.active !== true));
  });
  if (!rows.length) {
    host.innerHTML = storeVideos.length
      ? '<div class="video-studio-empty"><h3>No videos found</h3><p>Try another search or change the filter.</p></div>'
      : '<div class="video-studio-empty"><h3>No videos yet</h3><p>Add a video, write a short description and link it to a product if you want customers to shop it.</p><button type="button" class="admin-primary-button" data-open-video-editor><i class="fa-solid fa-plus"></i> Add a video</button></div>';
    return;
  }
  host.innerHTML = rows.map(video => {
    const url = storeVideoAssetUrl(video);
    const status = video.active === true ? '<span class="store-video-status is-published">Published</span>' : '<span class="store-video-status">Draft</span>';
    return `<article class="store-video-admin-card" data-store-video-card="${safe(video.id)}"><div class="store-video-admin-media">${url ? `<video src="${safe(url)}" controls playsinline preload="metadata"></video>` : '<div class="store-video-admin-no-media"><i class="fa-solid fa-film"></i></div>'}<div class="store-video-admin-media-badges">${status}${video.featured ? '<span class="store-video-featured">Featured</span>' : ''}</div></div><div class="store-video-admin-copy"><div class="store-video-admin-meta"><span>${safe(video.category || 'SHOP SEY stories')}</span><small>${storeVideoDate(video.updatedAt || video.createdAt)}</small></div><h3>${safe(video.title || 'Untitled video')}</h3><p>${safe(video.description || '')}</p>${video.productName ? `<div class="store-video-linked-product"><i class="fa-solid fa-link"></i><span>Linked product</span><strong>${safe(video.productName)}</strong></div>` : '<div class="store-video-linked-product is-unlinked"><i class="fa-solid fa-link-slash"></i><span>No product linked</span></div>'}<div class="store-video-admin-actions"><button type="button" class="admin-soft-button" data-edit-store-video="${safe(video.id)}"><i class="fa-solid fa-pen"></i> Details</button><button type="button" class="admin-soft-button" data-toggle-store-video="${safe(video.id)}">${video.active === true ? '<i class="fa-regular fa-eye-slash"></i> Unpublish' : '<i class="fa-regular fa-eye"></i> Publish'}</button><button type="button" class="store-video-delete" data-delete-store-video="${safe(video.id)}" aria-label="Delete ${safe(video.title)}"><i class="fa-regular fa-trash-can"></i></button></div></div></article>`;
  }).join('');
}
function fillStoreVideoProductOptions(selectedId = '') {
  const select = $('store-video-product');
  if (!select) return;
  const selectedProduct = products.find(product => product.id === selectedId);
  const activeProducts = [...products].filter(product => product.active !== false).sort((a,b) => String(a.name || '').localeCompare(String(b.name || '')));
  if (selectedProduct && selectedProduct.active === false) activeProducts.unshift(selectedProduct);
  select.innerHTML = '<option value="">No product link — inspiration only</option>' + activeProducts.map(product => {
    const inactiveLabel = product.active === false ? ' · inactive product' : '';
    return `<option value="${safe(product.id)}" ${product.id === selectedId ? 'selected' : ''}>${safe(product.name || 'Untitled product')}${inactiveLabel}</option>`;
  }).join('');
}
function renderStoreVideoUploadStatus(state = storeVideoUploadState) {
  const host = $('store-video-upload-status');
  if (!host) return;
  if (!state) { host.innerHTML = ''; return; }
  const percent = Math.max(0, Math.min(100, Number(state.percent || 0)));
  host.innerHTML = `<div class="admin-upload-progress ${state.error ? 'has-error' : ''} ${state.done ? 'is-complete' : ''}"><div class="admin-upload-progress-top"><span>${safe(state.label || 'Preparing video upload…')}</span><strong>${Math.round(percent)}%</strong></div><div class="admin-upload-progress-track" role="progressbar" aria-label="Video upload progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(percent)}"><span style="width:${percent}%"></span></div>${state.detail ? `<small>${safe(state.detail)}</small>` : ''}${state.error ? '<button type="button" class="admin-upload-retry" data-retry-store-video><i class="fa-solid fa-rotate-right"></i> Retry upload</button><button type="button" class="admin-upload-retry" data-cancel-store-video><i class="fa-solid fa-trash-can"></i> Discard failed upload</button>' : ''}${!state.error && !state.done ? '<button type="button" class="admin-upload-retry" data-cancel-store-video><i class="fa-solid fa-xmark"></i> Cancel upload</button>' : ''}</div>`;
}
function renderStoreVideoUploadPreview() {
  const host = $('store-video-upload-preview');
  if (!host) return;
  const url = storeVideoPreviewObjectUrl || storeVideoDraftAsset?.url;
  host.innerHTML = url
    ? `<video src="${safe(url)}" controls playsinline preload="metadata"></video><div class="store-video-preview-file"><i class="fa-solid fa-circle-check"></i><span>${safe(storeVideoUploadFile?.name || storeVideoDraftAsset?.name || 'Video ready')}</span></div>`
    : '<div class="store-video-preview-empty"><i class="fa-solid fa-film"></i><span>Your video preview will appear here</span></div>';
}
function openStoreVideoEditor(existing = null) {
  if (storeVideoUploading) return toast('Please let the current video upload finish first.');
  storeVideoEditing = existing;
  storeVideoDraftAsset = existing && storeVideoAssetUrl(existing) ? { url: storeVideoAssetUrl(existing), key: existing.videoKey || '', name: existing.fileName || existing.title || 'Uploaded video' } : null;
  storeVideoOriginalAsset = storeVideoDraftAsset ? { ...storeVideoDraftAsset } : null;
  storeVideoUploadFile = null;
  cancelStoreVideoUploadRequested = false;
  storeVideoUploadState = null;
  if (storeVideoPreviewObjectUrl) URL.revokeObjectURL(storeVideoPreviewObjectUrl);
  storeVideoPreviewObjectUrl = '';
  const form = $('store-video-form');
  form.reset();
  form.elements.namedItem('videoId').value = existing?.id || '';
  form.elements.namedItem('title').value = existing?.title || '';
  form.elements.namedItem('description').value = existing?.description || '';
  form.elements.namedItem('category').value = existing?.category || 'New arrivals';
  form.elements.namedItem('sortOrder').value = String(existing?.sortOrder ?? 0);
  form.elements.namedItem('active').checked = existing ? existing.active === true : true;
  form.elements.namedItem('featured').checked = Boolean(existing?.featured);
  fillStoreVideoProductOptions(existing?.productId || '');
  $('store-video-modal-title').textContent = existing ? 'Update video' : 'Add a video';
  $('save-store-video').innerHTML = existing ? '<i class="fa-solid fa-check"></i> Save changes' : '<i class="fa-solid fa-check"></i> Save video';
  $('store-video-file').value = '';
  renderStoreVideoUploadStatus();
  renderStoreVideoUploadPreview();
  $('store-video-modal-backdrop').classList.add('active');
  $('store-video-modal-backdrop').setAttribute('aria-hidden', 'false');
  document.body.classList.add('admin-modal-open');
}
async function closeStoreVideoEditor() {
  if (storeVideoUploading) return toast('Cancel the active upload before closing this editor.');
  const unsavedAsset = storeVideoDraftAsset && storeVideoDraftAsset.key && storeVideoDraftAsset.key !== storeVideoOriginalAsset?.key;
  if (unsavedAsset) await api('r2-delete-object', { key: storeVideoDraftAsset.key }).catch(error => console.warn('[SHOP SEY] Temporary video could not be removed:', error.message));
  if (storeVideoPreviewObjectUrl) URL.revokeObjectURL(storeVideoPreviewObjectUrl);
  storeVideoPreviewObjectUrl = '';
  storeVideoEditing = null; storeVideoDraftAsset = null; storeVideoOriginalAsset = null; storeVideoUploadFile = null; storeVideoUploadState = null;
  $('store-video-modal-backdrop').classList.remove('active');
  $('store-video-modal-backdrop').setAttribute('aria-hidden', 'true');
  document.body.classList.remove('admin-modal-open');
}
async function runStoreVideoUpload() {
  if (!storeVideoUploadFile || storeVideoUploading) return false;
  const file = storeVideoUploadFile;
  storeVideoUploading = true; cancelStoreVideoUploadRequested = false; activeStoreVideoXhr = null;
  let state = { label: `Preparing ${file.name}`, percent: 0, detail: 'Securing a direct upload connection…' };
  renderStoreVideoUploadStatus(state);
  try {
    const config = await api('r2-upload-url', { fileName: file.name, contentType: file.type, size: file.size, mediaKind: 'store-video' });
    if (cancelStoreVideoUploadRequested) return false;
    await uploadToR2WithProgress(config.uploadUrl, file, filePercent => {
      state = { label: `Uploading ${file.name}`, percent: filePercent, detail: `${filePercent}% uploaded · ${Math.ceil(file.size / (1024 * 1024))} MB file` };
      storeVideoUploadState = state; renderStoreVideoUploadStatus(state);
    }, xhr => { activeStoreVideoXhr = xhr; });
    activeStoreVideoXhr = null;
    if (cancelStoreVideoUploadRequested) {
      // PUT may finish just as Cancel is clicked. Remove that completed but unsaved R2 object.
      await api('r2-delete-object', { key: config.key }).catch(error => console.warn('[SHOP SEY] Cancelled video upload cleanup failed:', error.message));
      return false;
    }
    const previousDraft = storeVideoDraftAsset;
    storeVideoDraftAsset = { url: config.publicUrl, key: config.key, name: file.name };
    storeVideoUploadFile = null;
    storeVideoUploadState = { label: 'Video uploaded successfully', percent: 100, done: true, detail: `${file.name} is ready to publish.` };
    renderStoreVideoUploadStatus(storeVideoUploadState);
    renderStoreVideoUploadPreview();
    if (previousDraft?.key && previousDraft.key !== storeVideoOriginalAsset?.key && previousDraft.key !== storeVideoDraftAsset.key) {
      await api('r2-delete-object', { key: previousDraft.key }).catch(() => {});
    }
    return true;
  } catch (error) {
    activeStoreVideoXhr = null;
    if (cancelStoreVideoUploadRequested || /cancelled/i.test(error.message)) return false;
    storeVideoUploadState = { ...state, label: 'Video upload failed', detail: error.message || 'The upload could not be completed. Please try again.', error: true };
    renderStoreVideoUploadStatus(storeVideoUploadState);
    toast(error.message || 'Video upload failed.');
    return false;
  } finally {
    activeStoreVideoXhr = null; storeVideoUploading = false;
    if (cancelStoreVideoUploadRequested) {
      cancelStoreVideoUploadRequested = false; storeVideoUploadFile = null;
      if (storeVideoPreviewObjectUrl) URL.revokeObjectURL(storeVideoPreviewObjectUrl);
      storeVideoPreviewObjectUrl = '';
      storeVideoUploadState = { label: 'Upload cancelled', percent: 0, detail: 'Your existing video and form details have been kept.' };
      renderStoreVideoUploadStatus(storeVideoUploadState); renderStoreVideoUploadPreview();
    }
  }
}
function chooseStoreVideoFile(file) {
  if (!file) return;
  if (storeVideoUploading) return toast('Please wait for the current upload to finish.');
  const allowed = new Set(['video/mp4','video/webm','video/quicktime','video/x-m4v']);
  if (!allowed.has(file.type)) return toast('Use an MP4, WebM or MOV video.');
  if (file.size <= 0 || file.size > 100 * 1024 * 1024) return toast('Videos must be larger than zero and no more than 100 MB.');
  storeVideoUploadFile = file;
  if (storeVideoPreviewObjectUrl) URL.revokeObjectURL(storeVideoPreviewObjectUrl);
  storeVideoPreviewObjectUrl = URL.createObjectURL(file);
  storeVideoUploadState = { label: `Ready to upload · ${file.name}`, percent: 0, detail: `${(file.size / (1024 * 1024)).toFixed(1)} MB · MP4, WebM or MOV` };
  renderStoreVideoUploadStatus(storeVideoUploadState);
  renderStoreVideoUploadPreview();
  runStoreVideoUpload();
}
function openBulkStoreVideoPicker() {
  if (storeVideoUploading || bulkStoreVideoUploading) return toast('Wait for the current upload to finish first.');
  bulkStoreVideoFiles = []; bulkStoreVideoAssets = [];
  $('store-video-bulk-files').value = '';
  $('store-video-bulk-list').innerHTML = '<p>Select the videos you want to add to your storefront.</p>';
  $('store-video-bulk-progress').innerHTML = '';
  $('start-store-video-bulk').hidden = false; $('continue-store-video-bulk').hidden = true;
  $('store-video-bulk-backdrop').classList.add('active'); $('store-video-bulk-backdrop').setAttribute('aria-hidden','false');
}
function closeBulkStoreVideoPicker() {
  if (bulkStoreVideoUploading) return toast('Please wait for the batch upload to finish.');
  $('store-video-bulk-backdrop').classList.remove('active'); $('store-video-bulk-backdrop').setAttribute('aria-hidden','true');
}
function selectBulkStoreVideoFiles(files) {
  const allowed = new Set(['video/mp4','video/webm','video/quicktime','video/x-m4v']);
  const selected = [...files];
  const invalid = selected.filter(file => !allowed.has(file.type) || file.size <= 0 || file.size > 100 * 1024 * 1024);
  if (invalid.length) toast(`${invalid.length} file(s) were skipped. Use MP4, WebM or MOV up to 100 MB each.`);
  bulkStoreVideoFiles = selected.filter(file => allowed.has(file.type) && file.size > 0 && file.size <= 100 * 1024 * 1024);
  $('store-video-bulk-list').innerHTML = bulkStoreVideoFiles.length
    ? `<div class="store-video-bulk-count">${bulkStoreVideoFiles.length} video(s) selected</div>` + bulkStoreVideoFiles.map((file,i)=>`<div class="store-video-bulk-file"><i class="fa-solid fa-film"></i><span>${safe(file.name)}</span><small>${(file.size/1048576).toFixed(1)} MB</small></div>`).join('')
    : '<p>No valid videos selected. Choose MP4, WebM or MOV files up to 100 MB each.</p>';
  $('start-store-video-bulk').disabled = !bulkStoreVideoFiles.length;
}
async function uploadBulkStoreVideos() {
  if (!bulkStoreVideoFiles.length || bulkStoreVideoUploading) return;
  bulkStoreVideoUploading = true; $('start-store-video-bulk').disabled = true; $('store-video-bulk-files').disabled = true;
  const total = bulkStoreVideoFiles.length; const progress = $('store-video-bulk-progress');
  try {
    for (let i=bulkStoreVideoAssets.length;i<total;i++) {
      const file = bulkStoreVideoFiles[i];
      progress.innerHTML = `<div class="store-video-bulk-progress-label">Uploading ${i+1} of ${total}: ${safe(file.name)}</div><div class="admin-upload-progress-track"><span id="store-video-bulk-progress-bar" style="width:0%"></span></div>`;
      const config = await api('r2-upload-url', { fileName:file.name, contentType:file.type, size:file.size, mediaKind:'store-video' });
      await uploadToR2WithProgress(config.uploadUrl,file,percent=>{ const bar=$('store-video-bulk-progress-bar'); if(bar) bar.style.width=`${percent}%`; },()=>{});
      bulkStoreVideoAssets.push({url:config.publicUrl,key:config.key,name:file.name});
    }
    progress.innerHTML = `<p class="store-video-bulk-success"><i class="fa-solid fa-circle-check"></i> All ${total} videos uploaded successfully.</p>`;
    $('start-store-video-bulk').hidden = true; $('continue-store-video-bulk').hidden = false;
    $('store-video-bulk-list').innerHTML = `<div class="store-video-bulk-count">${bulkStoreVideoAssets.length} videos ready for details</div>` + bulkStoreVideoAssets.map(asset=>`<div class="store-video-bulk-file is-ready"><i class="fa-solid fa-circle-check"></i><span>${safe(asset.name)}</span><small>Uploaded</small></div>`).join('');
  } catch(error) {
    progress.innerHTML = `<p class="store-video-bulk-error">Upload stopped: ${safe(error.message || 'Please try again.')}. ${bulkStoreVideoAssets.length} video(s) uploaded successfully; select and upload the remaining files separately.</p>`;
    toast(error.message || 'Batch upload failed.');
  } finally { bulkStoreVideoUploading=false; $('store-video-bulk-files').disabled=false; $('start-store-video-bulk').disabled=!bulkStoreVideoFiles.length; }
}
function beginBulkStoreVideoDetails() {
  if (!bulkStoreVideoAssets.length) return;
  closeBulkStoreVideoPicker(); bulkStoreVideoIndex=0; openNextBulkStoreVideoDetails();
}
function openNextBulkStoreVideoDetails() {
  const asset=bulkStoreVideoAssets[bulkStoreVideoIndex];
  if (!asset) { bulkStoreVideoAssets=[]; bulkStoreVideoFiles=[]; toast('All uploaded videos have been added to your library.'); return; }
  openStoreVideoEditor();
  storeVideoDraftAsset={...asset}; storeVideoOriginalAsset=null;
  const title=asset.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim();
  $('store-video-form').elements.namedItem('title').value=title;
  $('store-video-modal-title').textContent=`Video details · ${bulkStoreVideoIndex+1} of ${bulkStoreVideoAssets.length}`;
  $('save-store-video').innerHTML='<i class="fa-solid fa-check"></i> Save & next video';
  storeVideoUploadState={label:'Video uploaded successfully',percent:100,done:true,detail:asset.name};
  renderStoreVideoUploadStatus(); renderStoreVideoUploadPreview();
}

async function saveStoreVideo(event) {
  event.preventDefault();
  if (storeVideoUploading) return toast('Please wait for the video upload to finish.');
  const form = event.currentTarget, data = new FormData(form);
  const title = String(data.get('title') || '').trim(), description = String(data.get('description') || '').trim();
  const asset = storeVideoDraftAsset || storeVideoOriginalAsset;
  if (!title) return toast('Add a title for this video.');
  if (!description) return toast('Add a short description for this video.');
  if (!asset?.url) return toast('Upload a video before saving this entry.');
  const productId = String(data.get('productId') || '');
  const linkedProduct = products.find(product => product.id === productId) || null;
  const button = $('save-store-video');
  button.disabled = true; button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving…';
  try {
    const id = storeVideoEditing?.id || '';
    const record = {
      title, description, category: String(data.get('category') || 'SHOP SEY stories'),
      productId: linkedProduct?.id || '', productName: linkedProduct?.name || '',
      productImage: imageValue(linkedProduct?.images?.[0] || linkedProduct?.variants?.find(variant => variant.storefront)?.images?.[0] || ''),
      videoUrl: asset.url, videoKey: asset.key || '', fileName: asset.name || '',
      active: form.elements.namedItem('active').checked,
      featured: form.elements.namedItem('featured').checked,
      sortOrder: Math.max(0, Number(data.get('sortOrder') || 0)),
    };
    const previousKey = storeVideoOriginalAsset?.key;
    await api('store-videos', { action: 'save', id, record });
    if (previousKey && previousKey !== asset.key) await api('r2-delete-object', { key: previousKey }).catch(error => console.warn('[SHOP SEY] Replaced video asset could not be deleted:', error.message));
    storeVideoOriginalAsset = { ...asset }; // The newly uploaded media is now attached to a saved record.
    const latest = await api('store-videos', { action: 'list' });
    storeVideos = Array.isArray(latest.videos) ? latest.videos : [];
    storeVideos.sort((a,b)=>Number(a.sortOrder||0)-Number(b.sortOrder||0) || (b.createdAt?.toMillis?.()||new Date(b.createdAt||0).getTime())-(a.createdAt?.toMillis?.()||new Date(a.createdAt||0).getTime()));
    renderStoreVideos();
    if (bulkStoreVideoAssets.length) {
      bulkStoreVideoIndex++;
      await closeStoreVideoEditor();
      if (bulkStoreVideoIndex < bulkStoreVideoAssets.length) openNextBulkStoreVideoDetails();
      else { bulkStoreVideoAssets=[]; bulkStoreVideoFiles=[]; toast('All uploaded videos have been added to your library.'); }
    } else {
      await closeStoreVideoEditor();
      toast(record.active ? 'Video saved and published.' : 'Video saved as a draft.');
    }
  } catch (error) { toast(error.message || 'The video could not be saved.'); }
  finally { button.disabled = false; button.innerHTML = bulkStoreVideoAssets.length ? '<i class="fa-solid fa-check"></i> Save & next video' : '<i class="fa-solid fa-check"></i> Save video'; }
}
async function toggleStoreVideo(id) {
  const video = storeVideos.find(item => item.id === id); if (!video) return;
  try { const result = await api('store-videos', { action: 'toggle', id, active: video.active !== true }); video.active = result.active === true; renderStoreVideos(); toast(video.active ? 'Video published.' : 'Video unpublished.'); }
  catch (error) { toast(error.message || 'Could not update video visibility.'); }
}
async function deleteStoreVideo(id) {
  const video = storeVideos.find(item => item.id === id); if (!video) return;
  if (!confirm(`Delete “${video.title || 'this video'}” permanently? This cannot be undone.`)) return;
  try {
    const removed = await api('store-videos', { action: 'delete', id });
    if (removed.videoKey) await api('r2-delete-object', { key: removed.videoKey }).catch(error => console.warn('[SHOP SEY] Video record deleted, but media cleanup failed:', error.message));
    storeVideos = storeVideos.filter(item => item.id !== id); renderStoreVideos(); toast('Video deleted.');
  } catch (error) { toast(error.message || 'Could not delete this video.'); }
}
function bindStoreVideoStudio() {
  $('add-store-video')?.addEventListener('click', () => openStoreVideoEditor());
  $('bulk-add-store-videos')?.addEventListener('click', openBulkStoreVideoPicker);
  $('close-store-video-bulk')?.addEventListener('click', closeBulkStoreVideoPicker);
  $('cancel-store-video-bulk')?.addEventListener('click', closeBulkStoreVideoPicker);
  $('store-video-bulk-files')?.addEventListener('change', event => selectBulkStoreVideoFiles(event.target.files || []));
  $('start-store-video-bulk')?.addEventListener('click', uploadBulkStoreVideos);
  $('continue-store-video-bulk')?.addEventListener('click', beginBulkStoreVideoDetails);
  $('store-video-bulk-backdrop')?.addEventListener('click', event => { if(event.target.id==='store-video-bulk-backdrop') closeBulkStoreVideoPicker(); });
  $('store-videos-grid')?.addEventListener('click', event => {
    if (event.target.closest('[data-open-video-editor]')) return openStoreVideoEditor();
    const edit = event.target.closest('[data-edit-store-video]');
    const toggle = event.target.closest('[data-toggle-store-video]');
    const remove = event.target.closest('[data-delete-store-video]');
    if (edit) openStoreVideoEditor(storeVideos.find(item => item.id === edit.dataset.editStoreVideo));
    if (toggle) toggleStoreVideo(toggle.dataset.toggleStoreVideo);
    if (remove) deleteStoreVideo(remove.dataset.deleteStoreVideo);
  });
  $('store-video-search')?.addEventListener('input', renderStoreVideos);
  $('store-video-filter')?.addEventListener('change', renderStoreVideos);
  $('store-video-form')?.addEventListener('submit', saveStoreVideo);
  $('close-store-video-modal')?.addEventListener('click', closeStoreVideoEditor);
  $('cancel-store-video-edit')?.addEventListener('click', closeStoreVideoEditor);
  $('store-video-modal-backdrop')?.addEventListener('click', event => { if (event.target.id === 'store-video-modal-backdrop') closeStoreVideoEditor(); });
  $('choose-store-video')?.addEventListener('click', () => $('store-video-file')?.click());
  $('store-video-file')?.addEventListener('change', event => { const file = event.target.files?.[0]; if (file) chooseStoreVideoFile(file); event.target.value = ''; });
  $('store-video-upload-status')?.addEventListener('click', event => {
    if (event.target.closest('[data-retry-store-video]')) runStoreVideoUpload();
    if (event.target.closest('[data-cancel-store-video]')) {
      if (storeVideoUploading) { cancelStoreVideoUploadRequested = true; activeStoreVideoXhr?.abort(); }
      else {
        storeVideoUploadFile = null;
        if (storeVideoPreviewObjectUrl) URL.revokeObjectURL(storeVideoPreviewObjectUrl);
        storeVideoPreviewObjectUrl = '';
        storeVideoUploadState = { label: 'Upload cancelled', percent: 0, detail: 'Your existing video and form details have been kept.' };
        renderStoreVideoUploadStatus(storeVideoUploadState); renderStoreVideoUploadPreview();
      }
    }
  });
  const zone = $('store-video-upload-zone');
  zone?.addEventListener('dragover', event => { event.preventDefault(); zone.classList.add('is-dragging'); });
  zone?.addEventListener('dragleave', event => { if (!zone.contains(event.relatedTarget)) zone.classList.remove('is-dragging'); });
  zone?.addEventListener('drop', event => { event.preventDefault(); zone.classList.remove('is-dragging'); const file = [...(event.dataTransfer?.files || [])].find(item => item.type.startsWith('video/')); if (file) chooseStoreVideoFile(file); });
}


function renderPendingOrders() {
  const rows = pendingOrders.map(order => {
    const customer = order.customer || {};
    const items = (order.items || []).map(item => `${item.name || item.id} × ${Number(item.quantity || 1)}`).join(', ');
    const status = String(order.paymentStatus || order.status || 'pending');
    const canRestore = !['paid','success','successful'].includes(status.toLowerCase());
    return `<tr><td><strong>${safe(order.reference)}</strong><small>${dateText(order.createdAt)}</small></td><td><strong>${safe(`${customer.firstName || ''} ${customer.lastName || ''}`.trim() || 'Customer')}</strong><small>${safe(customer.email || 'No email')}</small><small>${safe(customer.phone || '')}</small></td><td>${safe(items || 'No saved items')}</td><td>${money(order.amountDue)}</td><td>${statusPill(status)}</td><td>${canRestore ? `<button class="admin-small-action" type="button" data-restore-pending="${safe(order.reference)}">Restore cart</button>` : '<span class="admin-muted-inline">Already paid</span>'}</td></tr>`;
  }).join('');
  $('pending-orders-table').innerHTML = `<table class="admin-table"><thead><tr><th>Payment reference</th><th>Customer</th><th>Saved items</th><th>Amount</th><th>Payment status</th><th>Action</th></tr></thead><tbody>${rows || '<tr><td class="admin-empty" colspan="6">No pending payment attempts found.</td></tr>'}</tbody></table>`;
}
async function refreshPendingOrders(force = false) {
  if (!force && pendingOrders.length && Date.now() - pendingOrdersLoadedAt < 60000) { renderPendingOrders(); return; }
  const token = await getAuthToken();
  const response = await fetch('/.netlify/functions/admin-pending-orders', { headers:{ Authorization:`Bearer ${token}`, Accept:'application/json' } });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Could not load pending orders.');
  pendingOrders = Array.isArray(result.pendingOrders) ? result.pendingOrders : [];
  pendingOrdersLoadedAt = Date.now();
  renderPendingOrders();
}
async function restorePendingOrder(reference, button) {
  if (!confirm('Restore this pending order as a saved cart? This will not charge the customer or change the payment status.')) return;
  const original = button.innerHTML;
  const recoveryWindow = window.open('about:blank', '_blank');
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.innerHTML = '<span class="admin-inline-spinner" aria-hidden="true"></span><span>Restoring…</span>';
  try {
    const result = await api('admin-pending-orders', { action:'restore', reference });
    const url = result?.recoveryUrl;
    if (!url) throw new Error('The cart was restored, but no recovery link was returned. Check the site URL configuration.');
    if (recoveryWindow) {
      recoveryWindow.location.href = url;
      recoveryWindow.opener = null;
    }
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {}
    toast(copied ? 'Cart restored. Recovery link copied and opened.' : 'Cart restored. Recovery link opened.');
    if (!recoveryWindow) prompt('Cart restored. Copy this recovery link:', url);
    try { await refreshPendingOrders(true); }
    catch (refreshError) { console.warn('[SHOP SEY admin] Pending orders could not refresh after cart recovery:', refreshError); }
  } catch (error) {
    if (recoveryWindow && !recoveryWindow.closed) recoveryWindow.close();
    toast(error.message || 'Could not restore this cart.');
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.innerHTML = original;
  }
}

function renderAbandonedCarts() {
  const selected=[...selectedAbandonedCarts];
  $('abandoned-selection-count').textContent=`${selected.length} selected`;
  $('email-abandoned-carts').disabled=!selected.length;
  $('whatsapp-abandoned-carts').disabled=!selected.length;
  const rows=abandonedCarts.map(cart=>{
    const customer=cart.customer||{}; const items=cart.items||[];
    const summary=items.map(item=>`${item.name||item.id} × ${Number(item.quantity||1)}`).join(', ');
    const phone=String(customer.phone||'').replace(/[^0-9]/g,'');
    const link=`${location.origin}/checkout.html?restoreCart=${encodeURIComponent(cart.id)}`;
    const message=`Hello ${customer.firstName||'there'}, you left a few pieces in your SHOP SEY bag. We saved your items so you can continue here: ${link}`;
    const wa=phone?`https://wa.me/${phone.startsWith('0')?'233'+phone.slice(1):phone}?text=${encodeURIComponent(message)}`:'';
    return `<tr><td><input type="checkbox" class="abandoned-cart-check" value="${safe(cart.id)}" ${selectedAbandonedCarts.has(cart.id)?'checked':''}></td><td><strong>${safe(`${customer.firstName||''} ${customer.lastName||''}`.trim()||'Guest')}</strong><small>${safe(customer.email||'No email provided')}</small><small>${safe(customer.phone||'No phone provided')}</small></td><td>${safe(summary||'Saved items')}</td><td>${dateText(cart.updatedAt||cart.createdAt)}</td><td>${wa?`<a class="admin-text-button" href="${safe(wa)}" target="_blank" rel="noreferrer">WhatsApp</a>`:'—'}</td></tr>`;
  }).join('');
  $('abandoned-carts-table').innerHTML=`<table class="admin-table"><thead><tr><th></th><th>Customer</th><th>Saved items</th><th>Last updated</th><th>WhatsApp</th></tr></thead><tbody>${rows||'<tr><td class="admin-empty" colspan="5">No active abandoned carts found.</td></tr>'}</tbody></table>`;
}
async function refreshAbandonedCarts(force = false) {
  if (!force && abandonedCartsFetchedAt && Date.now() - abandonedCartsFetchedAt < ABANDONED_CARTS_CACHE_MS) { renderAbandonedCarts(); return; }
  if (abandonedCartsFetchPromise) return abandonedCartsFetchPromise;
  abandonedCartsFetchPromise = (async () => {
    const token=await getAuthToken(); const response=await fetch('/.netlify/functions/admin-abandoned-carts',{headers:{Authorization:`Bearer ${token}`,Accept:'application/json'}}); const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(result.error||'Could not load abandoned carts.');
    abandonedCarts=Array.isArray(result.carts)?result.carts:[];
    abandonedCartsFetchedAt=Date.now();
    selectedAbandonedCarts=new Set([...selectedAbandonedCarts].filter(id=>abandonedCarts.some(cart=>cart.id===id)));
    renderAbandonedCarts();
  })();
  try { await abandonedCartsFetchPromise; } finally { abandonedCartsFetchPromise=null; }
}
async function emailSelectedAbandonedCarts() {
  const ids=[...selectedAbandonedCarts]; if(!ids.length)return;
  const result=await api('admin-abandoned-carts',{ids});
  toast(`Recovery emails sent: ${result.sent}. ${result.failed?`${result.failed} failed.`:''}`);
  const contactedAt = new Date().toISOString();
  abandonedCarts = abandonedCarts.map(cart => selectedAbandonedCarts.has(cart.id) ? {...cart,lastContactedAt:contactedAt,lastContactMethod:'email'} : cart);
  abandonedCartsFetchedAt = Date.now();
  renderAbandonedCarts();
}
function showSelectedAbandonedWhatsApp() {
  const chosen=abandonedCarts.filter(cart=>selectedAbandonedCarts.has(cart.id));
  const links=chosen.map(cart=>{const c=cart.customer||{};const phone=String(c.phone||'').replace(/[^0-9]/g,'');const link=`${location.origin}/checkout.html?restoreCart=${encodeURIComponent(cart.id)}`;const msg=`Hello ${c.firstName||'there'}, you left a few pieces in your SHOP SEY bag. We saved your items so you can continue here: ${link}`;return {name:`${c.firstName||''} ${c.lastName||''}`.trim()||'Customer',phone,url:phone?`https://wa.me/${phone.startsWith('0')?'233'+phone.slice(1):phone}?text=${encodeURIComponent(msg)}`:''};}).filter(item=>item.url);
  $('abandoned-whatsapp-list').innerHTML=links.length?links.map(item=>`<p>${safe(item.name)} · <a href="${safe(item.url)}" target="_blank" rel="noreferrer">Open WhatsApp chat</a></p>`).join(''):'<p>No selected customers have a phone number saved.</p>';
  $('abandoned-whatsapp-links').hidden=false;
}
function renderAll() { renderOverview(); renderOrders(); renderTransactions(); renderProducts(); renderCustomers(); renderDiscounts(); renderMessages(); renderSubscribers(); renderReviews(); renderStoreVideos(); renderAbandonedCarts(); }
function setTab(tab) {
  document.querySelectorAll('.admin-sidebar nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  document.querySelectorAll('.admin-view').forEach(v=>v.classList.toggle('active',v.id===`view-${tab}`));
  history.replaceState(null,'',`#${tab}`);
  if (tab === 'videos') renderStoreVideos();
  if (tab === 'abandoned-carts') refreshAbandonedCarts().catch(error=>toast(error.message));
  if (tab === 'pending-orders') refreshPendingOrders().catch(error=>toast(error.message));
  if (window.matchMedia('(max-width: 850px)').matches) toggleMobileSidebar(false);
}
function openOrder(reference) {
  const order=orders.find(o=>o.id===reference)||orders.find(o=>o.reference===reference);
  if(!order)return;
  activeOrder=order;
  $('order-drawer').querySelector('.admin-kicker').textContent=order.orderType === 'wholesale' ? 'Wholesale order record' : 'Order record';
  $('drawer-order-number').textContent=order.orderNumber||'Order details';
  const c=order.customer||{};
  const details=(label,value,full=false)=>`<div class="drawer-detail ${full?'full':''}"><small>${label}</small><strong>${safe(value||'Not provided')}</strong></div>`;
  const itemHtml=(order.items||[]).map(item=>`<div class="drawer-item"><img src="${safe(item.image||'')}" alt=""><div class="drawer-item-info"><strong>${safe(item.name)}</strong><small>${safe(item.category||'')}<br>${item.wholesale ? `Wholesale pack · ${safe(item.colourLabel||'SHOP SEY selected assortment')}<br>Minimum order: ${Number(item.wholesaleMOQ||1)} units` : `Size: ${safe(item.size||'One size')} · Colour: ${safe(item.colourLabel||item.colour||'Standard')}`}<br>Quantity: ${Number(item.quantity||1)} · ${safe(availabilityOptions.find(a=>a.value===item.availability)?.label||item.availability||'')}</small>${item.wholesalePackDescription?`<small>${safe(item.wholesalePackDescription)}</small>`:''}</div><span class="drawer-item-price">${money(Number(item.price||0)*Number(item.quantity||1))}</span></div>`).join('');
  const historyHtml=(order.statusHistory||[]).slice().reverse().map(h=>`<li><strong>${safe(h.status)}</strong><small>${safe(h.at||'')}</small>${h.note?`<p>${safe(h.note)}</p>`:''}</li>`).join('');
  $('order-drawer-content').innerHTML=`
    <section class="drawer-section"><div class="drawer-section-heading"><h3>Customer details</h3><span>${safe(c.country||'Ghana')}</span></div><div class="drawer-customer-grid">
      ${details('Full name',`${c.firstName||''} ${c.lastName||''}`)}${details('Email',c.email)}${details('Phone',c.phone)}${details('Country',c.country||'Ghana')}
      ${details('Street address',c.address,true)}${details('City / town',c.city)}${details('Region / state',c.region)}${details('Postal code',c.postalCode)}
      ${details('Delivery method',c.deliveryMethod,true)}${details('Delivery destination',c.deliveryDestination,true)}${details('Delivery notes',c.notes,true)}${details('Social contact',c.socialPlatform ? `${c.socialPlatform}: ${c.socialHandle||'Not provided'}` : 'Not provided',true)}${details('Order received',dateText(order.createdAt),true)}
    </div></section>
    <section class="drawer-section"><div class="drawer-section-heading"><h3>Items ordered</h3><span>${(order.items||[]).reduce((n,x)=>n+Number(x.quantity||1),0)} pieces</span></div>${itemHtml||'<p>No item details recorded.</p>'}</section>
    <section class="drawer-section"><div class="drawer-section-heading"><h3>Payment summary</h3><span>${safe(order.currency||'GHS')}</span></div><div class="drawer-totals"><div class="drawer-total-line"><span>Subtotal</span><strong>${money(order.subtotal)}</strong></div>${Number(order.discount||0)>0?`<div class="drawer-total-line"><span>Discount${order.discountCode?` (${safe(order.discountCode)})`:''}</span><strong>−${money(order.discount)}</strong></div>`:''}${Number(order.deliveryFee||0)>0?`<div class="drawer-total-line"><span>Bus delivery</span><strong>${money(order.deliveryFee)}</strong></div>`:''}${Number(order.processingFee||0)>0?`<div class="drawer-total-line"><span>Processing fee</span><strong>${money(order.processingFee)}</strong></div>`:''}<div class="drawer-total-line total"><span>Amount paid</span><strong>${money(order.amountPaid)}</strong></div></div><div class="drawer-customer-grid" style="margin-top:16px">${details('Order channel',order.orderType === 'wholesale' ? 'Wholesale' : 'Retail')}${details('Payment status',order.paymentStatus)}${details('Paystack channel',order.paystack?.channel)}${details('Payment reference',order.reference||order.id,true)}</div></section>
    <section class="drawer-section tracking-admin-section"><div class="drawer-section-heading"><h3>Delivery tracking</h3><span>Customer receives an email update</span></div><form id="drawer-status-form" class="drawer-status-form"><label>Order status / journey stage<select name="status">${orderStatuses.map(s=>`<option ${order.orderStatus===s?'selected':''}>${s}</option>`).join('')}</select></label><label>Current location<input name="currentLocation" maxlength="120" value="${safe(order.currentLocation||'') }" placeholder="e.g. Accra sorting point, VIP Circle or Guangzhou warehouse"></label><div class="tracking-admin-dates"><label>Estimated arrival from<input type="date" name="estimatedDeliveryFrom" value="${safe(order.estimatedDeliveryFrom||'')}"></label><label>Estimated arrival by<input type="date" name="estimatedDeliveryTo" value="${safe(order.estimatedDeliveryTo||'')}"></label></div><label>Update for customer<textarea name="note" maxlength="1000" placeholder="Tell the customer what has happened and what comes next…"></textarea></label><button class="admin-primary-button" type="submit">Save tracking update & email customer</button></form></section>
    <section class="drawer-section"><div class="drawer-section-heading"><h3>Order history</h3><span>${(order.statusHistory||[]).length} updates</span></div><ol class="drawer-timeline">${historyHtml||'<li><strong>Order received</strong><small>Payment verified</small></li>'}</ol></section>`;
  $('order-drawer').classList.add('open');$('order-drawer').setAttribute('aria-hidden','false');$('order-drawer-backdrop').classList.add('active');
  $('drawer-status-form').addEventListener('submit',async event=>{
    event.preventDefault(); const data=new FormData(event.currentTarget); const btn=event.currentTarget.querySelector('button'); btn.disabled=true;
    try { await api('admin-order-status',{reference:order.id,status:data.get('status'),note:data.get('note'),currentLocation:data.get('currentLocation'),estimatedDeliveryFrom:data.get('estimatedDeliveryFrom'),estimatedDeliveryTo:data.get('estimatedDeliveryTo')}); toast('Order status updated. Customer email queued.'); await refreshAll(); openOrder(order.id); }
    catch(error){toast(error.message);} finally{btn.disabled=false;}
  });
}
function openRecordDrawer(kicker, title, content) {
  activeOrder = null;
  $('order-drawer').querySelector('.admin-kicker').textContent = kicker;
  $('drawer-order-number').textContent = title || 'Record details';
  $('order-drawer-content').innerHTML = content;
  $('order-drawer').classList.add('open');
  $('order-drawer').setAttribute('aria-hidden','false');
  $('order-drawer-backdrop').classList.add('active');
}
function detailBlock(label, value, full = false) {
  return `<div class="drawer-detail ${full?'full':''}"><small>${safe(label)}</small><strong>${safe(value || 'Not provided')}</strong></div>`;
}
function openTransaction(reference) {
  const transaction = transactions.find(item => item.reference === reference || item.id === reference);
  if (!transaction) return;
  const linkedOrder = orders.find(order => order.reference === transaction.reference || order.id === transaction.orderId || order.orderNumber === transaction.orderNumber);
  const html = `<section class="drawer-section"><div class="drawer-section-heading"><h3>Payment details</h3>${statusPill(transaction.status || 'Pending')}</div><div class="drawer-customer-grid">
    ${detailBlock('Order number',transaction.orderNumber)}${detailBlock('Payment reference',transaction.reference,true)}
    ${detailBlock('Customer',transaction.customerName)}${detailBlock('Customer email',transaction.customerEmail)}
    ${detailBlock('Payment channel',transaction.channel)}${detailBlock('Payment date',dateText(transaction.paidAt || transaction.createdAt))}
    ${detailBlock('Amount',money(transaction.amount))}${detailBlock('Currency',transaction.currency || 'GHS')}
    ${detailBlock('Delivery fee',money(transaction.deliveryFee))}${detailBlock('Processing fee',money(transaction.processingFee))}${detailBlock('Refund status',transaction.refundStatus || 'Not refunded')}
    ${detailBlock('Gateway status',transaction.gatewayStatus || transaction.status)}
  </div></section>
  ${linkedOrder ? `<section class="drawer-section"><div class="drawer-section-heading"><h3>Related order</h3><button type="button" class="admin-text-button" data-open-related-order="${safe(linkedOrder.id)}">Open ${safe(linkedOrder.orderNumber || 'order')}</button></div><p>View the full customer details, items and delivery tracking for this payment.</p></section>` : ''}`;
  openRecordDrawer('Transaction record', transaction.reference || transaction.orderNumber || 'Transaction', html);
}
function openCustomer(email) {
  const customer = collectCustomers().find(item => item.email.toLowerCase() === String(email).toLowerCase());
  if (!customer) return;
  const related = orders.filter(order => String(order.customer?.email || '').toLowerCase() === customer.email.toLowerCase());
  const orderRows = related.length ? related.map(order => `<div class="drawer-related-row"><div><strong>${safe(order.orderNumber || 'Order')}</strong><small>${dateText(order.createdAt)} · ${safe(order.orderStatus || 'Order received')}</small></div><strong>${money(order.amountPaid || order.amountDue)}</strong><button type="button" class="admin-small-action" data-open-related-order="${safe(order.id)}">View</button></div>`).join('') : '<p>No completed orders are linked to this customer.</p>';
  const html = `<section class="drawer-section"><div class="drawer-section-heading"><h3>Customer profile</h3>${customer.uid ? '<span>Registered account</span>' : '<span>Guest customer</span>'}</div><div class="drawer-customer-grid">
    ${detailBlock('Name',customer.name)}${detailBlock('Email',customer.email)}${detailBlock('Phone',customer.phone)}${detailBlock('Country',customer.country)}${detailBlock('Wholesale shopping','Open to everyone')}
    ${detailBlock('Orders',customer.orders)}${detailBlock('Total spent',money(customer.spent))}${detailBlock('Last order',dateText(customer.lastOrder))}${detailBlock('Customer since',dateText(customer.createdAt))}
  </div></section><section class="drawer-section"><div class="drawer-section-heading"><h3>Order history</h3><span>${related.length} order(s)</span></div>${orderRows}</section>`;
  openRecordDrawer('Customer record', customer.name || customer.email, html);
}
function openDiscount(id) {
  const discount = discounts.find(item => item.id === id);
  if (!discount) return;
  const html = `<section class="drawer-section"><div class="drawer-section-heading"><h3>Offer details</h3>${statusPill(discount.active === false ? 'Inactive' : 'Active')}</div><div class="drawer-customer-grid">
    ${detailBlock('Code',discount.code || discount.id)}${detailBlock('Discount type',discount.type === 'fixed' ? 'Fixed amount' : 'Percentage')}
    ${detailBlock('Value',discount.type === 'fixed' ? money(discount.value) : `${Number(discount.value || 0)}%`)}${detailBlock('Minimum spend',money(discount.minSpend))}
    ${detailBlock('Uses',`${Number(discount.uses || 0)}${discount.maxUses ? ` / ${discount.maxUses}` : ' / Unlimited'}`)}${detailBlock('Expiry',discount.expiresAt || 'No expiry')}
  </div></section><section class="drawer-section"><div class="drawer-section-heading"><h3>Actions</h3></div><button type="button" class="admin-small-action" data-toggle-discount="${safe(discount.id)}">${discount.active === false ? 'Activate code' : 'Pause code'}</button> <button type="button" class="admin-small-action danger" data-delete-discount="${safe(discount.id)}">Delete code</button></section>`;
  openRecordDrawer('Discount record', discount.code || discount.id, html);
}
function openMessage(id) {
  const message = messages.find(item => item.id === id);
  if (!message) return;
  const html = `<section class="drawer-section"><div class="drawer-section-heading"><h3>Customer enquiry</h3>${statusPill(message.status === 'new' ? 'New' : 'Read')}</div><div class="drawer-customer-grid">
    ${detailBlock('Customer',message.name)}${detailBlock('Email',message.email)}${detailBlock('Phone',message.phone)}${detailBlock('Received',dateText(message.createdAt))}
    ${detailBlock('Subject',message.subject,true)}${detailBlock('Message',message.message,true)}
  </div><button type="button" class="admin-primary-button" data-reply-message="${safe(message.id)}"><i class="fa-regular fa-envelope"></i> Reply by email</button></section>`;
  openRecordDrawer('Customer message', message.name || message.email, html);
}
function openSubscriber(id) {
  const subscriber = subscribers.find(item => item.id === id);
  if (!subscriber) return;
  const html = `<section class="drawer-section"><div class="drawer-section-heading"><h3>Subscription details</h3>${statusPill(subscriber.status || 'subscribed')}</div><div class="drawer-customer-grid">${detailBlock('Email address',subscriber.email,true)}${detailBlock('Joined',dateText(subscriber.createdAt))}${detailBlock('Status',subscriber.status || 'subscribed')}</div><button type="button" class="admin-primary-button" data-email-subscriber="${safe(subscriber.email)}"><i class="fa-regular fa-paper-plane"></i> Email subscriber</button></section>`;
  openRecordDrawer('Subscriber record', subscriber.email, html);
}
function openReview(id) {
  const review = reviews.find(item => item.id === id);
  if (!review) return;
  const rating = Math.max(0, Math.min(5, Number(review.stars || 0)));
  const isVisible = !['rejected','deleted'].includes(String(review.status || 'published').toLowerCase());
  const ratingMarkup = `<div class="drawer-review-rating"><strong>${rating.toFixed(1)}</strong><span class="review-admin-stars drawer-stars" aria-label="${rating} out of 5 stars">${'★'.repeat(rating)}${'☆'.repeat(5-rating)}</span><small>${rating} out of 5</small></div>`;
  const html = `<section class="drawer-section drawer-review-section"><div class="drawer-section-heading"><h3>Customer review</h3>${statusPill(isVisible ? 'Live' : 'Hidden')}</div>${ratingMarkup}<div class="drawer-customer-grid">
    ${detailBlock('Product',review.productName || review.productId)}${detailBlock('Order number',review.orderNumber)}
    ${detailBlock('Customer',review.name)}${detailBlock('Customer email',review.email)}${detailBlock('Location',review.location)}
    ${detailBlock('Verified purchase','Yes')}${detailBlock('Submitted',dateText(review.createdAt))}
  </div><div class="drawer-review-feedback"><span>Customer's words</span><p>${safe(review.feedback)}</p></div><div class="drawer-review-actions"><button type="button" class="admin-small-action danger" data-review-delete="${safe(review.id)}"><i class="fa-regular fa-trash-can"></i> Delete review</button></div></section>`;
  openRecordDrawer('Customer feedback', review.productName || 'Customer review', html);
}
function bindRecordRows(containerId) {
  const container = $(containerId);
  if (!container) return;
  const activate = event => {
    const row = event.target.closest('tr[data-record-kind]');
    if (!row || !container.contains(row)) return;
    if (event.type === 'keydown' && !['Enter',' '].includes(event.key)) return;
    if (event.target.closest('button,a,input,select,textarea,label,[contenteditable="true"]')) return;
    if (event.type === 'keydown') event.preventDefault();
    const id = row.dataset.recordId;
    switch (row.dataset.recordKind) {
      case 'order': openOrder(id); break;
      case 'transaction': openTransaction(id); break;
      case 'customer': openCustomer(id); break;
      case 'discount': openDiscount(id); break;
      case 'message': openMessage(id); break;
      case 'subscriber': openSubscriber(id); break;
      case 'review': openReview(id); break;
    }
  };
  container.addEventListener('click',activate);
  container.addEventListener('keydown',activate);
}

function closeOrder() { $('order-drawer').classList.remove('open');$('order-drawer').setAttribute('aria-hidden','true');$('order-drawer-backdrop').classList.remove('active');activeOrder=null; }
function csvDownload(filename, rows) {
  const csv=rows.map(row=>row.map(value=>`"${String(value??'').replace(/"/g,'""')}"`).join(',')).join('\r\n');
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);
}
function exportOrders(){csvDownload('shop-sey-orders.csv',[['Order number','Date','Order type','Customer','Email','Phone','Country','Address','Items','Amount paid','Payment status','Order status'],...orders.map(o=>{const c=o.customer||{};return[o.orderNumber,dateText(o.createdAt),o.orderType==='wholesale'?'Wholesale':'Retail',`${c.firstName||''} ${c.lastName||''}`,c.email,c.phone,c.country,c.address,(o.items||[]).map(i=>`${i.name} x${i.quantity}`).join('; '),o.amountPaid,o.paymentStatus,o.orderStatus];})]);}
function exportTransactions(){csvDownload('shop-sey-transactions.csv',[['Order','Reference','Date','Customer','Email','Channel','Amount','Status','Order type'],...transactions.map(t=>[t.orderNumber,t.reference,dateText(t.paidAt||t.createdAt),t.customerName,t.customerEmail,t.channel,t.amount,t.status,t.orderType==='wholesale'?'Wholesale':'Retail'])]);}
function exportSubscribers(){csvDownload('shop-sey-subscribers.csv',[['Email','Joined','Status'],...subscribers.map(s=>[s.email,dateText(s.createdAt),s.status])]);}
async function bulkUpdateOrders(){
  const status=$('bulk-order-status').value;if(!status||!selectedOrders.size)return;
  const btn=$('bulk-update-orders');btn.disabled=true;btn.textContent='Updating…';
  try{for(const reference of selectedOrders)await api('admin-order-status',{reference,status,note:'Order updated by SHOP SEY.'});selectedOrders.clear();await refreshAll();toast('Selected orders have been updated.');}
  catch(error){toast(error.message);}finally{btn.disabled=false;btn.textContent='Apply';renderOrders();}
}
const swatchDefaults = { Black:'#171717', White:'#f7f7f5', Cream:'#eee5d8', Burgundy:'#6f1d32', Red:'#9e2932', Blue:'#7997b3', Purple:'#8b5cf6', Gold:'#c5a46d', Brown:'#6b4935', Pink:'#d9a5b5', Green:'#607b62', Grey:'#888888', Silver:'#bfc3c7', Tan:'#ae7d50', Beige:'#d9c7a9', Navy:'#23334d', Wine:'#69263a', Nude:'#c6a48a', Yellow:'#e3c64d', Peach:'#e7a58f' };
function imageValue(value) { return typeof value === 'string' ? value : (value?.url || value?.src || ''); }
function createDraftVariants(product) {
  if (!product) return [];
  if (Array.isArray(product?.variants) && product.variants.length) {
    const hasSavedStorefrontChoice = product.variants.some(variant => Boolean(variant.storefront));
    return product.variants.map((variant, index) => {
    const images = (variant.images || []).map(imageValue).filter(Boolean);
    const imageKeys = variant.imageKeys || (variant.images || []).map(image => typeof image === 'object' ? image.key || '' : '');
    const legacyMulticolour = Boolean(variant.isColorSet || variant.colorSetId || variant.breakdown || (Array.isArray(variant.setColors) && variant.setColors.length > 0));
    const optionType = variant.optionType === 'multicolor' || legacyMulticolour ? 'multicolor' : 'single';
    const displayName = variant.displayName || (legacyMulticolour ? `Multicolour ${index + 1}` : (variant.name || `Colour ${index + 1}`));
    return {
      name: variant.name || displayName,
      displayName,
      preserveInternalName: true,
      optionType,
      hex: variant.hex || swatchDefaults[displayName] || swatchDefaults[variant.name] || '#9c8b80',
      storefront: hasSavedStorefrontChoice ? Boolean(variant.storefront) : index === 0,
      images,
      imageKeys: images.map((_, i) => imageKeys[i] || ''),
      thumbnailIndex: Math.max(0, Number(variant.thumbnailIndex || 0)),
      sizes: (variant.sizes || []).map(size => typeof size === 'string'
        ? { size, stock: 0, reservedStock: 0 }
        : { size: size.size, stock: Number(size.stock || 0), reservedStock: Number(size.reservedStock || 0) })
    };
    });
  }

  const colours = product?.colours?.length ? product.colours : ['Default'];
  const sizes = product?.sizes?.length ? product.sizes : ['One size'];
  return colours.map((name, index) => ({
    name,
    displayName: name,
    preserveInternalName: true,
    optionType: 'single',
    hex: swatchDefaults[name] || '#9c8b80',
    storefront: index === 0,
    images: index === 0 ? (product?.images || []).map(imageValue).filter(Boolean) : [],
    imageKeys: index === 0 ? (product?.imageKeys || []) : [],
    thumbnailIndex: 0,
    sizes: sizes.map((size, sizeIndex) => ({
      size,
      stock: index === 0 && sizeIndex === 0 ? Number(product?.stock || 0) : 0,
      reservedStock: index === 0 && sizeIndex === 0 ? Number(product?.reservedStock || 0) : 0
    }))
  }));
}

function renderVariantEditor() {
  const host = $('product-variants-editor'); if (!host) return;
  const colourCards = productDraftVariants.map((variant, vi) => {
    const isMulti = variant.optionType === 'multicolor';
    const label = variant.displayName || variant.name || (isMulti ? `Multicolour ${vi + 1}` : 'New colour');
    const sizeRows = variant.sizes.map((row, si) => {
      const options = [...new Set([...sizeOptions, row.size])].filter(Boolean).map(size => `<option value="${safe(size)}" ${size === row.size ? 'selected' : ''}>${safe(size)}</option>`).join('');
      return `<div class="variant-stock-row"><select aria-label="Size for ${safe(label)}" data-variant-size="${vi}" data-size-index="${si}">${options}</select><label class="variant-stock-quantity"><span>Quantity available</span><input type="number" min="0" step="1" value="${Number(row.stock || 0)}" data-variant-stock="${vi}" data-size-index="${si}"></label><span class="variant-reserved">${Number(row.reservedStock || 0)} reserved</span><button type="button" class="variant-remove-size" data-remove-size="${vi}" data-size-index="${si}" aria-label="Remove ${safe(row.size)} size"><i class="fa-solid fa-xmark"></i></button></div>`;
    }).join('');
    const availablePresets = sizeOptions.filter(size => !variant.sizes.some(row => String(row.size).toLowerCase() === size.toLowerCase()));
    const presetOptions = availablePresets.map(size => `<option value="${safe(size)}">${safe(size)}</option>`).join('');
    const sizeTools = `<div class="variant-add-size-tools"><select data-size-preset="${vi}" aria-label="Choose a size"><option value="">Choose a size</option>${presetOptions}</select><input type="text" data-size-custom="${vi}" maxlength="24" placeholder="Or type a size"><button type="button" class="admin-soft-button variant-add-size" data-add-variant-size="${vi}"><i class="fa-solid fa-plus"></i> Add size</button></div>`;
    const swatches = Object.entries(swatchDefaults).map(([name, hex]) => `<button type="button" class="variant-swatch ${String(variant.hex).toLowerCase() === hex.toLowerCase() ? 'is-selected' : ''}" data-variant-swatch="${vi}" data-swatch-name="${safe(name)}" data-swatch-hex="${hex}" title="${safe(name)}" aria-label="Choose ${safe(name)}"><i style="--swatch:${hex}"></i><span>${safe(name)}</span></button>`).join('');
    const imageTiles = variant.images.map((url, ii) => `<figure class="variant-image-tile ${ii === Number(variant.thumbnailIndex || 0) ? 'is-thumbnail' : ''}"><img src="${safe(url)}" alt="${safe(label)} product photo"><div class="variant-image-actions"><button type="button" data-make-thumbnail="${vi}" data-image-index="${ii}" ${ii === Number(variant.thumbnailIndex || 0) ? 'disabled' : ''} title="Use as the option thumbnail"><i class="fa-solid fa-star"></i></button><button type="button" data-remove-image="${vi}" data-image-index="${ii}" aria-label="Remove photo"><i class="fa-solid fa-xmark"></i></button></div><figcaption>${ii === Number(variant.thumbnailIndex || 0) ? 'Main option photo' : `Photo ${ii + 1}`}</figcaption></figure>`).join('');
    const typePanel = `<div class="variant-kind-switch" role="group" aria-label="Option type"><button type="button" data-option-kind="single" data-option-index="${vi}" class="${!isMulti ? 'active' : ''}"><i class="fa-solid fa-palette"></i> Single colour</button><button type="button" data-option-kind="multicolor" data-option-index="${vi}" class="${isMulti ? 'active' : ''}"><i class="fa-solid fa-images"></i> Multicolour</button></div>`;
    const swatchPanel = !isMulti
      ? `<div class="variant-colour-panel"><div class="variant-colour-panel-top"><div><h4>Colour swatch</h4><p>Choose the closest shade. Customers will see this beside the option photo.</p></div><input type="color" value="${safe(variant.hex || '#9c8b80')}" data-variant-hex="${vi}" aria-label="Custom colour shade"></div><div class="variant-swatch-grid">${swatches}</div></div>`
      : `<div class="variant-multicolor-note"><i class="fa-solid fa-images"></i><div><strong>Let the photos show the combination</strong><p>No colour breakdown or swatch is needed. Upload clear photos of this complete multicolour option. Customers will choose it by its thumbnail.</p></div></div>`;
    const copySizesButton = vi > 0 && productDraftVariants[0]?.sizes?.length
      ? `<button type="button" class="variant-copy-sizes" data-copy-sizes="${vi}"><i class="fa-solid fa-copy"></i> Copy size names from the first option</button>` : '';
    const emptyPhotos = '<div class="variant-photo-empty"><i class="fa-regular fa-image"></i><span>No photos added yet</span></div>';
    return `<article class="product-variant-card ${isMulti ? 'is-multicolour-option' : 'is-single-colour-option'}" data-variant-card="${vi}">
      <div class="product-variant-head"><div class="product-variant-title"><span class="admin-kicker">OPTION ${vi + 1}</span><h3>${safe(label)}</h3><span class="variant-type-badge ${isMulti ? 'is-multicolor' : ''}">${isMulti ? 'Multicolour option' : 'Single colour'}</span></div><div class="variant-card-actions"><label class="variant-storefront-choice"><input type="radio" name="storefront-variant" data-storefront-variant="${vi}" ${variant.storefront ? 'checked' : ''}> Show first</label><button type="button" class="admin-small-action danger" data-remove-variant="${vi}">Remove</button></div></div>
      ${typePanel}
      <div class="variant-option-name"><label><span>${isMulti ? 'Option name shown to customers' : 'Colour name shown to customers'}</span><input type="text" value="${safe(variant.displayName || '')}" data-variant-name="${vi}" maxlength="48" placeholder="${isMulti ? `e.g. Multicolour ${vi + 1} or Floral Mix` : 'e.g. Black, Pink or Purple'}" required></label><small>${isMulti ? 'Give each combination its own name so customers can tell the options apart.' : 'Use a clear colour name such as Black, Wine or Light Blue.'}</small></div>
      ${swatchPanel}
      <div class="variant-subsection variant-stock-section"><div class="variant-subsection-head"><div><h4>Sizes and quantities</h4><p>Only add sizes available in this option. Enter the quantity beside each size.</p></div>${copySizesButton}</div><div class="variant-stock-list">${sizeRows || '<p class="variant-empty">No sizes added yet. Choose a size below to start.</p>'}</div>${sizeTools}</div>
      <div class="variant-subsection variant-photos-section"><div class="variant-subsection-head"><div><h4>Photos for this option</h4><p>${isMulti ? 'Upload the photos that show this complete combination.' : 'Upload a photo of this colour. You can add extra views if needed.'}</p></div><span class="variant-photo-count">${variant.images.length} ${variant.images.length === 1 ? 'photo' : 'photos'}</span></div><div class="variant-upload-zone" data-drop-variant="${vi}" tabindex="0"><i class="fa-solid fa-cloud-arrow-up"></i><strong>Drop photos here</strong><span>or <button type="button" data-choose-variant-files="${vi}">choose photos</button></span><input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" multiple data-variant-files="${vi}" hidden></div><div class="variant-image-grid">${imageTiles || emptyPhotos}</div><div class="admin-upload-progress-slot" data-upload-progress="${vi}" aria-live="polite">${uploadProgressMarkup(productVariantUploadStates.get(variant), vi)}</div></div>
    </article>`;
  }).join('');
  host.innerHTML = colourCards || `<div class="variant-start-empty"><i class="fa-regular fa-images"></i><h4>Start with the product photos</h4><p>Choose one photo per colour to create several options at once, or add a multicolour option and upload its photos together.</p></div>`;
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
    const kind = event.target.closest('[data-option-kind]');
    const copySizes = event.target.closest('[data-copy-sizes]');
    const retry = event.target.closest('[data-retry-variant-upload]');
    if (retry) {
      const vi = Number(retry.dataset.retryVariantUpload);
      const variant = productDraftVariants[vi];
      if (variant) await runVariantUploadQueue(variant);
    } else if (kind) {
      const index = Number(kind.dataset.optionIndex);
      const variant = productDraftVariants[index];
      variant.optionType = kind.dataset.optionKind === 'multicolor' ? 'multicolor' : 'single';
      if (!String(variant.displayName || '').trim()) variant.displayName = variant.optionType === 'multicolor' ? `Multicolour ${index + 1}` : '';
      if (!variant.preserveInternalName && variant.displayName) variant.name = variant.displayName;
      renderVariantEditor();
    } else if (copySizes) {
      const index = Number(copySizes.dataset.copySizes);
      productDraftVariants[index].sizes = (productDraftVariants[0]?.sizes || []).map(row => ({ size: row.size, stock: 0, reservedStock: 0 }));
      renderVariantEditor();
    } else if (swatch) {
      const index = Number(swatch.dataset.variantSwatch);
      const variant = productDraftVariants[index];
      variant.hex = swatch.dataset.swatchHex;
      variant.displayName = swatch.dataset.swatchName;
      if (!variant.preserveInternalName) variant.name = variant.displayName;
      renderVariantEditor();
    } else if (removeVariant) {
      if (productDraftVariants.length <= 1) return toast('Keep at least one option for this product.');
      const index = Number(removeVariant.dataset.removeVariant);
      const variant = productDraftVariants[index];
      if (uploadingVariants.has(variant)) return toast('Please let this option finish uploading before removing it.');
      const removed = productDraftVariants.splice(index, 1)[0];
      productVariantUploadQueues.delete(removed);
      productVariantUploadStates.delete(removed);
      removed.imageKeys?.forEach(key => { if (key) removedImageKeys.push(key); });
      if (!productDraftVariants.some(v => v.storefront) && productDraftVariants.length) productDraftVariants[0].storefront = true;
      renderVariantEditor();
    } else if (addSize) {
      const index = Number(addSize.dataset.addVariantSize);
      const custom = host.querySelector(`[data-size-custom="${index}"]`)?.value.trim();
      const preset = host.querySelector(`[data-size-preset="${index}"]`)?.value.trim();
      const value = custom || preset;
      if (!value) return toast('Choose a size or type a size first.');
      if (productDraftVariants[index].sizes.some(row => row.size.toLowerCase() === value.toLowerCase())) return toast('That size is already listed for this option.');
      productDraftVariants[index].sizes.push({ size: value.slice(0, 24), stock: 0, reservedStock: 0 });
      renderVariantEditor();
    } else if (removeSize) {
      const vi = Number(removeSize.dataset.removeSize), si = Number(removeSize.dataset.sizeIndex);
      const row = productDraftVariants[vi].sizes[si];
      if (Number(row?.reservedStock || 0) > 0) return toast('This size has quantities reserved in open checkouts and cannot be removed yet.');
      productDraftVariants[vi].sizes.splice(si, 1);
      renderVariantEditor();
    } else if (makeThumbnail) {
      const vi = Number(makeThumbnail.dataset.makeThumbnail), ii = Number(makeThumbnail.dataset.imageIndex);
      const variant = productDraftVariants[vi];
      const [image] = variant.images.splice(ii, 1), [key] = variant.imageKeys.splice(ii, 1);
      variant.images.unshift(image); variant.imageKeys.unshift(key || ''); variant.thumbnailIndex = 0;
      renderVariantEditor();
    } else if (removeImage) {
      const vi = Number(removeImage.dataset.removeImage), ii = Number(removeImage.dataset.imageIndex);
      const key = productDraftVariants[vi].imageKeys[ii]; if (key) removedImageKeys.push(key);
      productDraftVariants[vi].images.splice(ii, 1); productDraftVariants[vi].imageKeys.splice(ii, 1);
      productDraftVariants[vi].thumbnailIndex = Math.min(Number(productDraftVariants[vi].thumbnailIndex || 0), Math.max(0, productDraftVariants[vi].images.length - 1));
      renderVariantEditor();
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
    if (name) {
      const variant = productDraftVariants[Number(name.dataset.variantName)];
      variant.displayName = name.value.trim();
      if (!variant.preserveInternalName) variant.name = variant.displayName;
      const heading = name.closest('.product-variant-card')?.querySelector('.product-variant-title h3');
      if (heading) heading.textContent = variant.displayName || 'New option';
    }
    if (hex) productDraftVariants[Number(hex.dataset.variantHex)].hex = hex.value;
    if (storefront) { const index = Number(storefront.dataset.storefrontVariant); productDraftVariants.forEach((v, i) => v.storefront = i === index); renderVariantEditor(); }
    if (size) productDraftVariants[Number(size.dataset.variantSize)].sizes[Number(size.dataset.sizeIndex)].size = size.value;
    if (stock) productDraftVariants[Number(stock.dataset.variantStock)].sizes[Number(stock.dataset.sizeIndex)].stock = Math.max(0, Math.floor(Number(stock.value || 0)));
    if (files?.files?.length) {
      const selectedFiles = [...files.files];
      files.value = '';
      await uploadFilesToVariant(Number(files.dataset.variantFiles), selectedFiles);
    }
  }, listenerOptions);
  host.addEventListener('dragover', event => { const zone = event.target.closest('[data-drop-variant]'); if (zone) { event.preventDefault(); zone.classList.add('is-dragging'); } }, listenerOptions);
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
function uploadProgressMarkup(state, retryIndex = null, retryKind = 'variant') {
  if (!state) return '';
  const percent = Math.max(0, Math.min(100, Number(state.percent || 0)));
  const stateClass = state.error ? 'has-error' : '';
  const retryButton = state.error
    ? (retryKind === 'video'
      ? '<button type="button" class="admin-upload-retry" data-retry-product-video><i class="fa-solid fa-rotate-right"></i> Retry failed video</button>'
      : `<button type="button" class="admin-upload-retry" data-retry-variant-upload="${retryIndex}"><i class="fa-solid fa-rotate-right"></i> Retry this photo${state.remaining ? ' and continue' : ''}</button>`)
    : '';
  const cancelButton = retryKind === 'video' && !state.done ? '<button type="button" class="admin-upload-retry" data-cancel-product-video><i class="fa-solid fa-xmark"></i> Cancel upload / discard remaining</button>' : '';
  return `<div class="admin-upload-progress ${stateClass}"><div class="admin-upload-progress-top"><span>${safe(state.label || 'Preparing upload…')}</span><strong>${Math.round(percent)}%</strong></div><div class="admin-upload-progress-track" role="progressbar" aria-label="Upload progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(percent)}"><span style="width:${percent}%"></span></div>${state.detail ? `<small>${safe(state.detail)}</small>` : ''}${retryButton}${cancelButton}</div>`;
}
function setVariantUploadProgress(variant, state) {
  if (state) productVariantUploadStates.set(variant, state);
  else productVariantUploadStates.delete(variant);
  const index = productDraftVariants.indexOf(variant);
  if (index < 0) return;
  const node = document.querySelector(`[data-upload-progress="${index}"]`);
  if (node) node.innerHTML = uploadProgressMarkup(state, index, 'variant');
}
function setProductVideoUploadProgress(state) {
  productVideoUploadState = state;
  const node = $('product-video-upload-status');
  if (node) node.innerHTML = uploadProgressMarkup(state, null, 'video');
}
function uploadToR2WithProgress(uploadUrl, file, onProgress, onXhr) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    onXhr?.(xhr);
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.setRequestHeader('Cache-Control', 'public, max-age=31536000, immutable');
    xhr.upload.addEventListener('progress', event => {
      if (event.lengthComputable && typeof onProgress === 'function') onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
    });
    xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Could not upload ${file.name}. Check the Cloudflare R2 bucket CORS settings and try again.`));
    xhr.onerror = () => reject(new Error(`The connection stopped while uploading ${file.name}. Please try that file again.`));
    xhr.onabort = () => reject(new Error(`The upload for ${file.name} was cancelled.`));
    xhr.ontimeout = () => reject(new Error(`The upload for ${file.name} took too long. Please try again.`));
    xhr.timeout = 10 * 60 * 1000;
    xhr.send(file);
  });
}
async function uploadImages(files, { onProgress, onUploaded } = {}) {
  const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']);
  for (const file of files) {
    if (!allowedTypes.has(file.type)) throw new Error(`${file.name}: use a JPG, PNG, WebP, AVIF or GIF image.`);
    if (file.size > 12 * 1024 * 1024) throw new Error(`${file.name}: image must be 12 MB or smaller.`);
  }
  const uploaded = [];
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index], completed = uploaded.length;
    onProgress?.({ index, total: files.length, completed, file, phase: 'Preparing', filePercent: 0 });
    const config = await api('r2-upload-url', { fileName: file.name, contentType: file.type, size: file.size });
    await uploadToR2WithProgress(config.uploadUrl, file, filePercent => onProgress?.({ index, total: files.length, completed, file, phase: 'Uploading', filePercent }));
    const item = { url: config.publicUrl, key: config.key, name: file.name };
    uploaded.push(item);
    onUploaded?.(item, { index, total: files.length, completed: uploaded.length, file });
  }
  return uploaded;
}
function validateProductPhotos(files) {
  const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']);
  for (const file of files) {
    if (!allowedTypes.has(file.type)) throw new Error(`${file.name}: use a JPG, PNG, WebP, AVIF or GIF image.`);
    if (file.size > 12 * 1024 * 1024) throw new Error(`${file.name}: each photo must be 12 MB or smaller.`);
  }
}
async function runVariantUploadQueue(variant, { silent = false } = {}) {
  const queue = productVariantUploadQueues.get(variant);
  if (!queue || uploadingVariants.has(variant)) return false;
  uploadingVariants.add(variant);
  try {
    while (queue.nextIndex < queue.files.length) {
      const index = queue.nextIndex, file = queue.files[index];
      let state = { label: `Preparing photo ${index + 1} of ${queue.total} · ${file.name}`, percent: (index / queue.total) * 100, detail: 'Getting this photo ready…' };
      setVariantUploadProgress(variant, state);
      try {
        const config = await api('r2-upload-url', { fileName: file.name, contentType: file.type, size: file.size });
        await uploadToR2WithProgress(config.uploadUrl, file, filePercent => {
          state = { label: `Uploading photo ${index + 1} of ${queue.total} · ${file.name}`, percent: ((index + filePercent / 100) / queue.total) * 100, detail: `${filePercent}% of this photo uploaded` };
          setVariantUploadProgress(variant, state);
        });
        variant.images.push(config.publicUrl);
        variant.imageKeys.push(config.key);
        queue.nextIndex += 1;
        renderVariantEditor();
        setVariantUploadProgress(variant, { label: `Photo ${queue.nextIndex} of ${queue.total} added`, percent: (queue.nextIndex / queue.total) * 100, detail: `${file.name} is ready.` });
      } catch (error) {
        setVariantUploadProgress(variant, { ...state, label: 'Photo upload failed', detail: error.message, error: true, remaining: queue.nextIndex < queue.total - 1 });
        if (!silent) toast(error.message);
        return false;
      }
    }
    const total = queue.total;
    productVariantUploadQueues.delete(variant);
    setVariantUploadProgress(variant, null);
    if (!silent) toast(`${total} ${total === 1 ? 'photo' : 'photos'} uploaded.`);
    return true;
  } finally {
    uploadingVariants.delete(variant);
  }
}
async function uploadFilesToVariant(index, files, options = {}) {
  const variant = productDraftVariants[index];
  if (!variant || !files.length) return false;
  if (uploadingVariants.has(variant)) return toast('Please let the current photo uploads finish first.'), false;
  if (productVariantUploadQueues.has(variant)) return toast('Retry the failed photo before adding more photos to this option.'), false;
  try { validateProductPhotos(files); } catch (error) { toast(error.message); return false; }
  productVariantUploadQueues.set(variant, { files: [...files], nextIndex: 0, total: files.length });
  return runVariantUploadQueue(variant, options);
}
async function addColourOptionsFromFiles(files) {
  if (!files.length) return;
  try { validateProductPhotos(files); } catch (error) { toast(error.message); return; }
  let added = 0, failed = 0;
  for (const file of files) {
    const baseSizes = productDraftVariants[0]?.sizes?.map(row => ({ size: row.size, stock: 0, reservedStock: 0 })) || [];
    const variant = {
      name: '', displayName: '', preserveInternalName: false, optionType: 'single', hex: '#171717',
      storefront: productDraftVariants.length === 0, images: [], imageKeys: [], thumbnailIndex: 0, sizes: baseSizes
    };
    productDraftVariants.push(variant);
    renderVariantEditor();
    const index = productDraftVariants.indexOf(variant);
    const ok = await uploadFilesToVariant(index, [file], { silent: true });
    if (ok) added += 1; else failed += 1;
  }
  if (added) toast(`${added} colour ${added === 1 ? 'option' : 'options'} added. Name each colour and enter its stock.`);
  if (failed) toast(`${failed} photo upload${failed === 1 ? '' : 's'} failed. Use Retry on the affected option.`);
}
function renderProductVideoEditor() {
  const host = $('product-video-preview-grid');
  if (!host) return;
  host.innerHTML = productDraftVideos.map((video, index) => `<article class="product-video-preview"><video src="${safe(video.url)}" controls playsinline preload="metadata"></video><div><strong>${safe(video.name || `Product video ${index + 1}`)}</strong><button type="button" data-remove-product-video="${index}">Remove video</button></div></article>`).join('') || '<p class="product-video-empty">No product videos added. Photos alone are perfectly fine.</p>';
}
async function runProductVideoUploadQueue() {
  const queue = productVideoUploadQueue;
  if (!queue || productVideoUploading) return false;
  productVideoUploading = true;
  try {
    while (queue.nextIndex < queue.files.length) {
      const index = queue.nextIndex, file = queue.files[index];
      if (cancelProductVideoUploadRequested) break;
      let state = { label: `Preparing video ${index + 1} of ${queue.total} · ${file.name}`, percent: (index / queue.total) * 100, detail: 'Getting this video ready…' };
      setProductVideoUploadProgress(state);
      try {
        const config = await api('r2-upload-url', { fileName: file.name, contentType: file.type, size: file.size, mediaKind: 'video' });
        if (cancelProductVideoUploadRequested) break;
        await uploadToR2WithProgress(config.uploadUrl, file, filePercent => {
          state = { label: `Uploading video ${index + 1} of ${queue.total} · ${file.name}`, percent: ((index + filePercent / 100) / queue.total) * 100, detail: `${filePercent}% of this video uploaded` };
          setProductVideoUploadProgress(state);
        }, xhr => { activeProductVideoXhr = xhr; });
        activeProductVideoXhr = null;
        if (cancelProductVideoUploadRequested) break;
        productDraftVideos.push({ url: config.publicUrl, key: config.key, name: file.name });
        queue.nextIndex += 1;
        renderProductVideoEditor();
        setProductVideoUploadProgress({ label: `Video ${queue.nextIndex} of ${queue.total} added`, percent: (queue.nextIndex / queue.total) * 100, detail: `${file.name} is ready.` });
      } catch (error) {
        activeProductVideoXhr = null;
        if (cancelProductVideoUploadRequested || /cancelled/i.test(error.message)) break;
        setProductVideoUploadProgress({ ...state, label: 'Video upload failed', detail: error.message, error: true, remaining: queue.nextIndex < queue.total - 1 });
        toast(error.message);
        return false;
      }
    }
    const total = queue.total;
    const wasCancelled = cancelProductVideoUploadRequested;
    productVideoUploadQueue = null;
    cancelProductVideoUploadRequested = false;
    setProductVideoUploadProgress(null);
    if (wasCancelled) toast('Video upload cancelled. Videos already uploaded remain in the product draft.');
    else toast(`${total} ${total === 1 ? 'video' : 'videos'} uploaded.`);
    return !wasCancelled;
  } finally {
    activeProductVideoXhr = null;
    productVideoUploading = false;
  }
}
async function uploadProductVideos(files) {
  const allowed = new Set(['video/mp4','video/webm','video/quicktime','video/x-m4v']);
  if (productVideoUploading) return toast('Please let the current video upload finish first.');
  if (productVideoUploadQueue) return toast('Retry the failed video before adding more videos.');
  for (const file of files) {
    if (!allowed.has(file.type)) return toast(`${file.name}: use MP4, WebM or MOV.`);
    if (file.size <= 0 || file.size > 100 * 1024 * 1024) return toast(`${file.name}: videos must be 100 MB or smaller.`);
  }
  if (!files.length) return;
  cancelProductVideoUploadRequested = false;
  productVideoUploadQueue = { files: [...files], nextIndex: 0, total: files.length };
  return runProductVideoUploadQueue();
}
function bindProductVideoUpload() {
  const zone = $('product-video-upload-zone'), input = $('product-video-files');
  $('choose-product-videos')?.addEventListener('click', () => input?.click());
  input?.addEventListener('change', async () => {
    const files = [...(input.files || [])];
    if (files.length) await uploadProductVideos(files);
    input.value = '';
  });
  $('product-video-upload-status')?.addEventListener('click', event => {
    if (event.target.closest('[data-retry-product-video]')) runProductVideoUploadQueue();
    if (event.target.closest('[data-cancel-product-video]')) {
      cancelProductVideoUploadRequested = true;
      activeProductVideoXhr?.abort();
      if (!activeProductVideoXhr && !productVideoUploading) { productVideoUploadQueue = null; setProductVideoUploadProgress(null); }
    }
  });
  $('product-video-preview-grid')?.addEventListener('click', event => {
    const button = event.target.closest('[data-remove-product-video]'); if (!button) return;
    if (productVideoUploading) return toast('Please let the video upload finish before changing this list.');
    const index = Number(button.dataset.removeProductVideo), [removed] = productDraftVideos.splice(index, 1);
    if (removed?.key) removedImageKeys.push(removed.key);
    renderProductVideoEditor();
    const status = $('product-video-upload-status'); if (status) status.innerHTML = 'Video removed. Save the product to apply the change.';
  });
  zone?.addEventListener('dragover', event => { event.preventDefault(); zone.classList.add('is-dragging'); });
  zone?.addEventListener('dragleave', () => zone.classList.remove('is-dragging'));
  zone?.addEventListener('drop', async event => { event.preventDefault(); zone.classList.remove('is-dragging'); const files = [...(event.dataTransfer?.files || [])].filter(file => file.type.startsWith('video/')); if (files.length) await uploadProductVideos(files); });
  zone?.addEventListener('paste', async event => { const files = [...(event.clipboardData?.items || [])].filter(item => item.kind === 'file').map(item => item.getAsFile()).filter(file => file?.type.startsWith('video/')); if (files.length) { event.preventDefault(); await uploadProductVideos(files); } });
}

function productModal(product = null) {
  const isEdit = Boolean(product);
  productDraftVariants = createDraftVariants(product);
  productDraftVideos = Array.isArray(product?.videos) ? product.videos.map(video => typeof video === 'string' ? { url: video, key: '', name: 'Product video' } : ({ url: video.url || '', key: video.key || '', name: video.name || 'Product video' })).filter(video => video.url) : [];
  productVariantUploadStates.clear(); productVariantUploadQueues.clear(); productVideoUploadState = null; productVideoUploadQueue = null; productVideoUploading = false;
  if (!productDraftVideos.length && (product?.videoUrl || product?.video)) productDraftVideos.push({ url: product.videoUrl || product.video, key: '', name: 'Existing product video' });
  removedImageKeys = [];
  $('product-modal-content').innerHTML = `<p class="admin-kicker">${isEdit ? 'Product details' : 'Add to the collection'}</p><h2>${isEdit ? 'Manage product' : 'New product'}</h2><p class="product-editor-intro">Set the details, colour options, photographs and size-by-size stock. Product prices exclude delivery.</p>
  <form class="admin-product-form product-editor-form" id="admin-product-form">
    <section class="product-editor-section"><div class="product-editor-section-head"><div><span class="admin-kicker">The listing</span><h3>Product information</h3></div></div><div class="product-editor-grid">
      <label class="full">Product name<input name="name" required maxlength="120" value="${safe(product?.name || '')}" placeholder="e.g. The Everyday Shirt"></label>
      <label>Category<select name="category">${categories.map(c => `<option value="${safe(c)}" ${product?.category === c ? 'selected' : ''}>${safe(c)}</option>`).join('')}</select></label>
      <label>Availability<select name="availability">${availabilityOptions.map(a => `<option value="${a.value}" ${product?.availability === a.value ? 'selected' : ''}>${a.label}</option>`).join('')}</select></label>
      <label>Price per unit (GH₵)<input name="price" type="number" min="0.01" step="0.01" required value="${safe(product?.price ?? '')}"><small>For set-only items, enter the price of one piece. The minimum set quantity determines the starting total.</small></label>
      <label>Minimum retail quantity / set size<input name="retailMOQ" type="number" min="1" max="5000" step="1" value="${safe(product?.retailMOQ ?? 1)}"><small>For a set of 3, enter 3. This is the minimum quantity and, when set-only is enabled, the quantity added or removed with each tap.</small></label>
      <label class="full"><span><input name="retailSetOnly" type="checkbox" ${product?.retailSetOnly ? 'checked' : ''}> Retail is sold in complete sets only</span><small>When enabled, customers can only order multiples of the set size above. The shop, product page and cart will change quantity in those set-size increments (for example, 3, 6, 9).</small></label>
      <label>Previous price (GH₵)<input name="oldPrice" type="number" min="0" step="0.01" value="${safe(product?.oldPrice ?? '')}" placeholder="Optional sale price"></label>
      <label>Bundle deal<select name="dealId"><option value="">No bundle deal</option>${dealOptions.map(deal => `<option value="${safe(deal.id)}" ${product?.dealId === deal.id ? 'selected' : ''}>${safe(deal.label)}</option>`).join('')}</select><small class="admin-muted-inline">Every product with the same deal can count towards one shared bundle.</small></label>
      <label class="full">Description<textarea name="description" rows="4" required maxlength="3000" placeholder="Describe the fit, fabric and details…">${safe(product?.description || '')}</textarea></label>
      <label>Existing video link <span class="admin-muted-inline">Optional legacy link</span><input name="videoUrl" type="url" value="" placeholder="Optional externally hosted video URL"></label>
      <label>Low-stock alert at<input name="lowStockThreshold" type="number" min="0" step="1" value="${safe(product?.lowStockThreshold ?? 3)}"></label>
    </div><div class="product-editor-flags"><label><input name="active" type="checkbox" ${product?.active === false ? '' : 'checked'}> Visible in the shop</label><label><input name="featured" type="checkbox" ${product?.featured ? 'checked' : ''}> Feature on homepage</label><label><input name="bestseller" type="checkbox" ${product?.bestseller ? 'checked' : ''}> Mark as bestseller</label><label class="wholesale-only-flag"><input name="wholesaleOnly" type="checkbox" ${product?.wholesaleOnly || String(product?.category || '').toLowerCase().startsWith('wholesale') ? 'checked' : ''}><span><strong>Hide from retail shop</strong><small>Use this only when the item must appear in wholesale and never in retail.</small></span></label><label class="out-of-stock-toggle"><input name="outOfStock" type="checkbox" ${product?.outOfStock || (product?.availability === 'ready' && Number(product?.stock || 0) - Number(product?.reservedStock || 0) <= 0) ? 'checked' : ''}> Mark as out of stock</label></div></section>
    <section class="product-editor-section wholesale-editor-section"><div class="product-editor-section-head"><div><span class="admin-kicker">Second sales channel</span><h3>Wholesale settings</h3><p>Keep wholesale separate from retail. These prices and quantities appear in the public Wholesale Collection, separate from retail.</p></div></div>
      <label class="wholesale-enable-toggle"><input type="checkbox" id="wholesale-enabled" name="wholesaleEnabled" ${product?.wholesaleEnabled || product?.wholesaleOnly ? 'checked' : ''}><span><strong>Also sell this product wholesale</strong><small>Turn this on to list the product in the separate Wholesale Collection.</small></span></label>
      <div class="wholesale-settings-panel" id="wholesale-settings-panel" ${product?.wholesaleEnabled || product?.wholesaleOnly ? '' : 'hidden'}>
        <div class="product-editor-grid wholesale-price-grid">
          <label>Wholesale price (GH₵)<input type="number" name="wholesalePrice" min="0.01" step="0.01" value="${safe(product?.wholesalePrice ?? '')}" placeholder="e.g. 85.00"><small>Price per unit on the public Wholesale Collection. This does not change the retail price.</small></label>
          <label>Minimum order quantity (MOQ)<input type="number" name="wholesaleMOQ" min="1" max="5000" step="1" value="${safe(product?.wholesaleMOQ ?? 6)}"><small>Customers must order at least this many units.</small></label>
          <label>Wholesale stock available (units)<input type="number" name="wholesaleStock" min="0" max="50000" step="1" value="${safe(product?.wholesaleStock ?? 0)}"><small>Units reserved for wholesale orders. Update this separately from retail stock.</small></label>
          <label>How will colours be supplied?<select name="wholesalePackType"><option value="single-colour" ${(product?.wholesalePackType || 'single-colour') === 'single-colour' ? 'selected' : ''}>Single colour per order</option><option value="mixed-colours" ${product?.wholesalePackType === 'mixed-colours' ? 'selected' : ''}>Mixed colours in one order</option></select><small>Customers cannot choose individual colours. SHOP SEY prepares the assortment.</small></label>
          <label class="full">Wholesale colour details<textarea name="wholesalePackDescription" rows="3" maxlength="500" placeholder="Example: Orders are supplied in one available colour selected by SHOP SEY. You can add preferred colours in the order notes, but we cannot guarantee them.">${safe(product?.wholesalePackDescription || '')}</textarea><small>Explain what the buyer should expect. This note appears on the wholesale product page and order summary.</small></label>
        </div>
        <div class="wholesale-settings-note"><i class="fa-solid fa-boxes-stacked"></i><p><strong>How stock works</strong><br>Wholesale stock is tracked separately so a wholesale order does not silently reduce the retail sizes. Keep this number up to date whenever wholesale stock changes.</p></div>
      </div>
    </section>
    <section class="product-editor-section product-video-editor"><div class="product-editor-section-head"><div><span class="admin-kicker">Moving pictures</span><h3>Product videos</h3><p>Upload short product clips. They will appear with the product photographs on its page.</p></div></div><div class="product-video-upload-zone" id="product-video-upload-zone" tabindex="0"><i class="fa-solid fa-cloud-arrow-up"></i><strong>Drop videos here</strong><span>or <button type="button" id="choose-product-videos">choose video files</button> · MP4, WebM or MOV · Up to 100 MB each</span><input id="product-video-files" type="file" accept="video/mp4,video/webm,video/quicktime,video/x-m4v" multiple hidden></div><div class="product-video-preview-grid" id="product-video-preview-grid"></div><div class="product-video-upload-status" id="product-video-upload-status" aria-live="polite"></div></section>
    <section class="product-editor-section product-options-builder"><div class="product-editor-section-head"><div><span class="admin-kicker">Product options</span><h3>Colours and stock</h3><p>Add the photo for each colour. Every option has its own sizes and quantities. For mixed colour packs, use Multicolour.</p></div></div>
      <div class="variant-bulk-actions"><label class="variant-bulk-upload-button" for="bulk-colour-option-files"><i class="fa-solid fa-cloud-arrow-up"></i><span><strong>Upload several colour photos</strong><small>Choose one photo per colour. Each photo becomes its own option.</small></span></label><input type="file" id="bulk-colour-option-files" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" multiple hidden><button type="button" class="admin-soft-button" id="add-product-multicolor"><i class="fa-solid fa-images"></i> Add multicolour option</button><button type="button" class="admin-soft-button" id="add-product-colour"><i class="fa-solid fa-plus"></i> Add one option</button></div>
      <div class="variant-builder-help"><i class="fa-solid fa-circle-info"></i><p><strong>How it works:</strong> A single-colour option is one colour, such as Black or Pink. A multicolour option is one complete combination. Upload the photos customers should see, then set the available sizes and quantity for that option.</p></div>
      <div id="product-variants-editor"></div></section>
    <section class="product-editor-section product-editor-summary"><div><span class="admin-kicker">Before saving</span><h3>Storefront and stock</h3><p>Customers will see the first photo of the selected colour. Remaining photographs appear in that colour's product gallery. Quantities are tracked separately by size and colour.</p></div></section>
    <button class="admin-primary-button product-editor-save" type="submit">${isEdit ? 'Save product' : 'Add product to shop'}</button>
  </form>`;
  const wholesaleToggle = $('wholesale-enabled');
  const wholesalePanel = $('wholesale-settings-panel');
  wholesaleToggle?.addEventListener('change', () => { if (wholesalePanel) wholesalePanel.hidden = !wholesaleToggle.checked; });
  $('admin-product-form')?.querySelector('[name="wholesaleOnly"]')?.addEventListener('change', event => { if (event.target.checked && wholesaleToggle) { wholesaleToggle.checked = true; if (wholesalePanel) wholesalePanel.hidden = false; } });
  $('admin-product-form')?.querySelector('[name="category"]')?.addEventListener('change', event => { if (String(event.target.value || '').toLowerCase().startsWith('wholesale')) { const only = $('admin-product-form').querySelector('[name="wholesaleOnly"]'); if (only) only.checked = true; if (wholesaleToggle) wholesaleToggle.checked = true; if (wholesalePanel) wholesalePanel.hidden = false; } });
  renderVariantEditor();
  renderProductVideoEditor();
  bindProductVideoUpload();
  $('add-product-colour').addEventListener('click', () => {
    const baseSizes = productDraftVariants[0]?.sizes?.map(row => ({ size: row.size, stock: 0, reservedStock: 0 })) || [];
    productDraftVariants.push({ name: '', displayName: '', preserveInternalName: false, optionType: 'single', hex: '#171717', storefront: productDraftVariants.length === 0, images: [], imageKeys: [], thumbnailIndex: 0, sizes: baseSizes });
    renderVariantEditor();
  });
  $('add-product-multicolor').addEventListener('click', () => {
    const baseSizes = productDraftVariants[0]?.sizes?.map(row => ({ size: row.size, stock: 0, reservedStock: 0 })) || [];
    const multiCount = productDraftVariants.filter(v => v.optionType === 'multicolor').length + 1;
    productDraftVariants.push({ name: `Multicolour ${multiCount}`, displayName: `Multicolour ${multiCount}`, preserveInternalName: false, optionType: 'multicolor', hex: '#b9a2ad', storefront: productDraftVariants.length === 0, images: [], imageKeys: [], thumbnailIndex: 0, sizes: baseSizes });
    renderVariantEditor();
  });
  $('bulk-colour-option-files').addEventListener('change', async event => {
    const files = [...(event.target.files || [])];
    event.target.value = '';
    if (files.length) await addColourOptionsFromFiles(files);
  });
  $('product-modal-backdrop').classList.add('active');
  $('admin-product-form').addEventListener('submit', event => saveProduct(event, product));
}
function closeProductModal() { if (uploadingVariants.size || productVideoUploading) return toast('Please let uploads finish before closing this product.'); $('product-modal-backdrop').classList.remove('active'); productDraftVariants = []; productDraftVideos = []; removedImageKeys = []; productVariantUploadStates.clear(); productVariantUploadQueues.clear(); productVideoUploadState = null; productVideoUploadQueue = null; }
async function deleteRemovedR2Images(savedProduct) {
  const usedKeys = new Set();
  products.filter(p => p.id !== savedProduct.id).forEach(p => { (p.variants || []).forEach(v => (v.imageKeys || []).forEach(key => { if (key) usedKeys.add(key); })); (p.videoKeys || []).forEach(key => { if (key) usedKeys.add(key); }); });
  (savedProduct.variants || []).forEach(v => (v.imageKeys || []).forEach(key => { if (key) usedKeys.add(key); }));
  (savedProduct.videoKeys || []).forEach(key => { if (key) usedKeys.add(key); });
  const toDelete = [...new Set(removedImageKeys)].filter(key => key && !usedKeys.has(key));
  for (const key of toDelete) await api('r2-delete-object', { key }).catch(error => console.warn('Could not remove old R2 image:', error.message));
}
async function saveProduct(event, existing) {
  event.preventDefault();
  if (uploadingVariants.size || productVideoUploading) return toast('Please wait for the current photo and video uploads to finish before saving.');
  if (productVariantUploadQueues.size || productVideoUploadQueue) return toast('Retry or remove any failed photo or video uploads before saving.');
  const form = event.currentTarget; const btn = form.querySelector('button[type="submit"]'); btn.disabled = true; btn.textContent = 'Saving product…';
  try {
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const variants = productDraftVariants.map(variant => {
      const displayName = String(variant.displayName || variant.name || '').trim();
      const internalName = variant.preserveInternalName ? String(variant.name || '').trim() : displayName;
      const photoRows = variant.images.map((url, index) => ({ url, key: variant.imageKeys[index] || '' }));
      const mainPhoto = Math.max(0, Math.min(photoRows.length - 1, Number(variant.thumbnailIndex || 0)));
      if (photoRows.length && mainPhoto > 0) photoRows.unshift(photoRows.splice(mainPhoto, 1)[0]);
      return {
        name: internalName,
        displayName,
        optionType: variant.optionType === 'multicolor' ? 'multicolor' : 'single',
        hex: variant.hex || '#9c8b80',
        storefront: Boolean(variant.storefront),
        images: photoRows.map(row => row.url), imageKeys: photoRows.map(row => row.key), thumbnailIndex: 0,
        sizes: variant.sizes.map(row => ({ size: String(row.size || '').trim(), stock: Math.max(0, Math.floor(Number(row.stock || 0))), reservedStock: Math.max(0, Number(row.reservedStock || 0)) }))
      };
    });
    if (!name) throw new Error('Enter a product name.');
    if (!variants.length) throw new Error('Add at least one colour or multicolour option.');
    if (variants.some(v => !v.displayName)) throw new Error('Give every option a name customers will understand.');
    if (new Set(variants.map(v => v.displayName.toLowerCase())).size !== variants.length) throw new Error('Each option needs a different name.');
    if (variants.some(v => !v.images.length)) throw new Error('Upload at least one photo for every option.');
    if (variants.some(v => !v.sizes.length)) throw new Error('Add at least one size and quantity to every option.');
    if (variants.some(v => v.sizes.some(row => !row.size))) throw new Error('Choose a size for every stock row.');
    if (variants.some(v => new Set(v.sizes.map(row => row.size.toLowerCase())).size !== v.sizes.length)) throw new Error('Each size can only appear once in an option.');
    const storefrontVariant = variants.find(v => v.storefront) || variants[0];
    variants.forEach((v, i) => v.storefront = v === storefrontVariant);
    const orderedVariants = [storefrontVariant, ...variants.filter(v => v !== storefrontVariant)];
    const stock = orderedVariants.reduce((total, v) => total + v.sizes.reduce((n, row) => n + row.stock, 0), 0);
    const reservedStock = orderedVariants.reduce((total, v) => total + v.sizes.reduce((n, row) => n + row.reservedStock, 0), 0);
    const allImages = orderedVariants.flatMap(v => v.images);
    const imageKeys = orderedVariants.flatMap(v => v.imageKeys);
    const availability = String(data.get('availability'));
    const wholesaleEnabled = data.has('wholesaleEnabled') || data.has('wholesaleOnly') || String(data.get('category') || '').toLowerCase().startsWith('wholesale');
    const wholesalePrice = Number(data.get('wholesalePrice') || 0);
    const retailMOQ = Math.max(1, Math.floor(Number(data.get('retailMOQ') || 1)));
    const retailSetOnly = data.has('retailSetOnly');
    const wholesaleMOQ = Math.max(1, Math.floor(Number(data.get('wholesaleMOQ') || 1)));
    const wholesaleStock = Math.max(0, Math.floor(Number(data.get('wholesaleStock') || 0)));
    const wholesalePackType = data.get('wholesalePackType') === 'mixed-colours' ? 'mixed-colours' : 'single-colour';
    const wholesalePackDescription = String(data.get('wholesalePackDescription') || '').trim();
    if (wholesaleEnabled && (!Number.isFinite(wholesalePrice) || wholesalePrice <= 0)) throw new Error('Enter a valid wholesale price.');
    if (wholesaleEnabled && (!Number.isFinite(wholesaleMOQ) || wholesaleMOQ < 1)) throw new Error('The minimum wholesale quantity must be at least 1.');
    if (wholesaleEnabled && (!Number.isFinite(wholesaleStock) || wholesaleStock < 0)) throw new Error('Enter a valid wholesale stock quantity.');
    const outOfStock = data.has('outOfStock') || (availability === 'ready' && stock <= 0);
    const id = existing?.id || name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Date.now().toString().slice(-5);
    const product = {
      id, name, category: String(data.get('category')), price: Number(data.get('price')), retailMOQ, retailSetOnly, dealId: String(data.get('dealId') || ''), wholesaleOnly: data.has('wholesaleOnly') || String(data.get('category') || '').toLowerCase().startsWith('wholesale'),
      wholesaleEnabled, wholesalePrice: wholesaleEnabled ? wholesalePrice : null, wholesaleMOQ: wholesaleEnabled ? wholesaleMOQ : null,
      wholesaleStock: wholesaleEnabled ? wholesaleStock : 0, wholesaleReservedStock: Number(existing?.wholesaleReservedStock || 0),
      wholesalePackType, wholesalePackDescription,
      oldPrice: data.get('oldPrice') ? Number(data.get('oldPrice')) : null, availability,
      stock, reservedStock, outOfStock, variants,
      sizes: [...new Set(variants.flatMap(v => v.sizes.map(row => row.size)))], colours: variants.map(v => v.displayName),
      images: allImages, imageKeys, description: String(data.get('description') || '').trim(),
      videoUrl: String(data.get('videoUrl') || '').trim() || productDraftVideos[0]?.url || '', videos: productDraftVideos.map(video => ({ ...video })), videoKeys: productDraftVideos.map(video => video.key || '').filter(Boolean), delivery: existing?.delivery || '',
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
      const finalOutOfStock = availability === 'ready' && (data.has('outOfStock') || nextVariants.every(variant => variant.sizes.every(row => Number(row.stock || 0) - Number(row.reservedStock || 0) <= 0)));
      const latestWholesaleReserved = Math.max(0, Number(latest?.wholesaleReservedStock || 0));
      if (latestWholesaleReserved > 0 && !wholesaleEnabled) throw new Error(`Cannot turn off wholesale while ${latestWholesaleReserved} unit(s) are reserved in an unpaid wholesale checkout.`);
      const nextWholesaleStock = wholesaleEnabled ? wholesaleStock : 0;
      if (nextWholesaleStock < latestWholesaleReserved) throw new Error(`There are ${latestWholesaleReserved} wholesale unit(s) reserved in open checkouts. Keep at least that quantity in wholesale stock.`);
      const finalProduct = { ...product, wholesaleStock: nextWholesaleStock, wholesaleReservedStock: latestWholesaleReserved, variants: nextVariants, stock: nextStock, reservedStock: nextReserved, outOfStock: finalOutOfStock, stockStatus: finalOutOfStock ? 'out-of-stock' : 'available' };
      transaction.set(ref, finalProduct, { merge: true });
      savedProduct = { id, ...finalProduct };
    });
    await deleteRemovedR2Images(savedProduct);
    try { localStorage.removeItem('shopsey_catalog_cache_v5'); localStorage.removeItem('shopsey_catalog_cache_v8'); localStorage.removeItem('shopsey_wholesale_catalog_cache_v2'); window.SHOPSEY_INVALIDATE_CATALOG_CACHE?.(); } catch {}
    closeProductModal(); await refreshAll(); toast('Product saved. Colour, size and stock options are up to date.');
  } catch (error) { toast(error.message || 'The product could not be saved.'); }
  finally { btn.disabled = false; btn.textContent = existing ? 'Save product' : 'Add product to shop'; }
}
async function hideProduct(id) {
  const p=products.find(x=>x.id===id);if(!p)return;
  const restore=p.active===false;
  if(!confirm(restore?`Restore ${p.name} to the shop?`:`Remove ${p.name} from the shop?`))return;
  await fs.setDoc(fs.doc(db,'products',id),{active:restore,updatedAt:fs.serverTimestamp()},{merge:true});try{localStorage.removeItem('shopsey_catalog_cache_v5');localStorage.removeItem('shopsey_catalog_cache_v8');localStorage.removeItem('shopsey_wholesale_catalog_cache_v2');window.SHOPSEY_INVALIDATE_CATALOG_CACHE?.();}catch{}await refreshAll();toast(restore?'Product restored.':'Product hidden from the shop.');
}
async function saveDiscount(event){
  event.preventDefault();const data=new FormData(event.currentTarget);const code=String(data.get('code')).trim().toUpperCase().replace(/\s+/g,'');const value=Number(data.get('value'));
  if(!/^[A-Z0-9_-]{3,24}$/.test(code))return toast('Use 3–24 letters, numbers, hyphens or underscores.');
  if(value<=0)return toast('Enter a discount value greater than zero.');
  const offer={code,type:String(data.get('type')),value,minSpend:Number(data.get('minSpend')||0),maxUses:Number(data.get('maxUses')||0),uses:0,expiresAt:String(data.get('expiresAt')||''),active:data.has('active'),updatedAt:fs.serverTimestamp()};
  await fs.setDoc(fs.doc(db,'discounts',code),offer,{merge:true});event.currentTarget.reset();await refreshAll();toast('Discount code saved.');
}
async function toggleDiscount(id){const offer=discounts.find(d=>d.id===id);if(!offer)return;await fs.setDoc(fs.doc(db,'discounts',id),{active:offer.active===false,updatedAt:fs.serverTimestamp()},{merge:true});await refreshAll();toast('Discount code updated.');}
async function deleteDiscount(id){if(!confirm(`Delete discount code ${id}?`))return;await fs.deleteDoc(fs.doc(db,'discounts',id));await refreshAll();toast('Discount code deleted.');}
function safeSiteImageSource(value) {
  const source = String(value || '').trim();
  if (!source || source.length > 2000 || /[\r\n<>"`]/.test(source)) return '';
  if (/^https:\/\//i.test(source)) return source;
  if (/^\/(?!\/)[A-Za-z0-9_./-]+(?:\?[A-Za-z0-9_=&%-]*)?$/.test(source) && !source.includes('..')) return source;
  if (/^images\/[A-Za-z0-9_./-]+$/.test(source) && !source.includes('..')) return source;
  return '';
}
function siteImageDefault(key) { return window.SHOPSEY_IMAGE_DEFAULTS?.[key] || window.SHOPSEY_IMAGES?.[key] || ''; }
function renderSiteImageManager() {
  const host = $('site-image-library');
  if (!host) return;
  host.innerHTML = siteImageGroups.map((group, index) => `<details class="site-image-group"${index === 1 ? ' open' : ''}><summary class="site-image-group-heading"><div><span>IMAGE GROUP ${String(index + 1).padStart(2,'0')}</span><h2>${safe(group.title)}</h2><p>${safe(group.description)}</p></div><small>${group.assets.length} ${group.assets.length === 1 ? 'image' : 'images'} <i class="fa-solid fa-chevron-down" aria-hidden="true"></i></small></summary><div class="site-image-grid">${group.assets.map(([key,label,help]) => {
    const current = safeSiteImageSource(siteImageOverrides[key]) || siteImageDefault(key);
    const preview = safe(current || '');
    return `<article class="site-image-card" data-site-image-card="${safe(key)}"><div class="site-image-preview">${preview ? `<img src="${preview}" alt="${safe(label)} preview" loading="lazy">` : `<span class="site-image-empty"><i class="fa-regular fa-image"></i> No image set</span>`}<span class="site-image-preview-label">${safe(label)}</span></div><div class="site-image-card-content"><div class="site-image-title"><h3>${safe(label)}</h3><button type="button" class="site-image-reset" data-site-image-reset="${safe(key)}">Use original</button></div>${help ? `<p>${safe(help)}</p>` : ''}<label class="site-image-url-label">Image address<input type="text" inputmode="url" data-site-image-url="${safe(key)}" value="${safe(current)}" placeholder="Paste an https:// image address"></label><div class="site-image-actions"><button type="button" class="admin-soft-button" data-site-image-choose="${safe(key)}"><i class="fa-solid fa-arrow-up-from-bracket"></i> Upload photo</button><input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" data-site-image-file="${safe(key)}" hidden><span class="site-image-upload-note">JPG, PNG, WebP or AVIF · up to 12 MB</span></div></div></article>`;
  }).join('')}</div></details>`).join('');
}
function updateSiteImagePreview(key, source) {
  const card = document.querySelector(`[data-site-image-card="${CSS.escape(key)}"]`);
  if (!card) return;
  const preview = card.querySelector('.site-image-preview');
  const safeSource = safeSiteImageSource(source);
  const label = card.querySelector('h3')?.textContent || 'Image';
  preview.querySelector('img')?.remove();
  preview.querySelector('.site-image-empty')?.remove();
  if (safeSource) {
    const img = document.createElement('img'); img.src = safeSource; img.alt = `${label} preview`; img.loading = 'lazy';
    preview.prepend(img);
  } else {
    const empty = document.createElement('span'); empty.className = 'site-image-empty'; empty.innerHTML = '<i class="fa-regular fa-image"></i> No image set'; preview.prepend(empty);
  }
}
async function uploadSiteImage(file, key) {
  if (!file) return;
  if (!/^image\/(jpeg|png|webp|avif|gif)$/.test(file.type)) throw new Error('Choose a JPG, PNG, WebP, AVIF or GIF image.');
  if (file.size <= 0 || file.size > 12 * 1024 * 1024) throw new Error('Images must be no larger than 12 MB.');
  const config = await api('r2-upload-url', { fileName:file.name, contentType:file.type, size:file.size, mediaKind:'site-image' });
  const uploaded = await fetch(config.uploadUrl, { method:'PUT', headers:config.uploadHeaders || {'Content-Type':file.type}, body:file });
  if (!uploaded.ok) throw new Error('The image could not be uploaded. Check your Cloudflare R2 settings and try again.');
  const input = document.querySelector(`[data-site-image-url="${CSS.escape(key)}"]`);
  if (input) input.value = config.publicUrl;
  siteImageKeys[key] = config.key;
  updateSiteImagePreview(key, config.publicUrl);
  toast('Photo uploaded. Save image changes to publish it.');
}
async function saveSiteImages(event) {
  event.preventDefault();
  const button = $('save-site-images');
  const inputs = [...document.querySelectorAll('[data-site-image-url]')];
  const assets = {};
  for (const input of inputs) {
    const key = input.dataset.siteImageUrl;
    const value = String(input.value || '').trim();
    if (!value) continue;
    const safeValue = safeSiteImageSource(value);
    if (!safeValue) { input.focus(); throw new Error(`Enter a valid https image address for ${input.closest('.site-image-card')?.querySelector('h3')?.textContent || key}.`); }
    const defaultValue = siteImageDefault(key);
    if (safeValue !== defaultValue) assets[key] = safeValue;
  }
  const oldKeys = { ...siteImageOriginalKeys };
  button.disabled = true; button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving photos…';
  try {
    await fs.setDoc(fs.doc(db,'settings','siteImages'), { assets, assetKeys:siteImageKeys, updatedAt:fs.serverTimestamp() }, { merge:true });
    siteImageOverrides = assets;
    siteImageOriginalKeys = { ...siteImageKeys };
    window.SHOPSEY_IMAGES = { ...(window.SHOPSEY_IMAGE_DEFAULTS || {}), ...assets };
    window.SHOPSEY_APPLY_IMAGES?.(document);
    for (const [key, oldKey] of Object.entries(oldKeys)) {
      const nextKey = siteImageKeys[key];
      if (oldKey && oldKey !== nextKey && String(oldKey).startsWith('site/images/')) {
        try { await api('r2-delete-object',{key:oldKey}); } catch (error) { console.warn('[SHOP SEY] Old site image could not be removed:',error); }
      }
    }
    toast('Your website photos have been updated.');
  } finally {
    button.disabled = false; button.innerHTML = '<i class="fa-regular fa-floppy-disk"></i> Save image changes';
  }
}
function bindSiteImageManager() {
  const host = $('site-image-library');
  if (!host || host.dataset.bound === 'true') return;
  host.dataset.bound = 'true';
  host.addEventListener('click', event => {
    const choose = event.target.closest('[data-site-image-choose]');
    const reset = event.target.closest('[data-site-image-reset]');
    if (choose) host.querySelector(`[data-site-image-file="${CSS.escape(choose.dataset.siteImageChoose)}"]`)?.click();
    if (reset) {
      const key = reset.dataset.siteImageReset;
      const input = host.querySelector(`[data-site-image-url="${CSS.escape(key)}"]`);
      if (input) input.value = siteImageDefault(key);
      delete siteImageKeys[key];
      updateSiteImagePreview(key, siteImageDefault(key));
      toast('Original photo selected. Save image changes to apply it.');
    }
  });
  host.addEventListener('input', event => {
    const input = event.target.closest('[data-site-image-url]');
    if (!input) return;
    const key = input.dataset.siteImageUrl;
    delete siteImageKeys[key];
    updateSiteImagePreview(key, input.value);
  });
  host.addEventListener('change', async event => {
    const input = event.target.closest('[data-site-image-file]');
    if (!input || !input.files?.[0]) return;
    const card = input.closest('.site-image-card');
    const choose = card?.querySelector('[data-site-image-choose]');
    if (choose) { choose.disabled = true; choose.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Uploading…'; }
    try { await uploadSiteImage(input.files[0], input.dataset.siteImageFile); }
    catch (error) { toast(error.message || 'The image could not be uploaded.'); }
    finally { if (choose) { choose.disabled = false; choose.innerHTML = '<i class="fa-solid fa-arrow-up-from-bracket"></i> Upload photo'; } input.value = ''; }
  });
  $('site-images-form')?.addEventListener('submit', event => saveSiteImages(event).catch(error => toast(error.message || 'Your image changes could not be saved.')));
}

async function loadSettings() {
  const [delivery,store,siteImages]=await Promise.all([fs.getDoc(fs.doc(db,'settings','delivery')),fs.getDoc(fs.doc(db,'settings','store')),fs.getDoc(fs.doc(db,'settings','siteImages'))]);
  if(delivery.exists())Object.entries(delivery.data()).forEach(([key,value])=>{const input=$('delivery-settings-form').elements.namedItem(key);if(input)input.value=value??'';});
  if(store.exists())Object.entries(store.data()).forEach(([key,value])=>{const input=$('store-settings-form').elements.namedItem(key);if(input)input.value=value??'';});
  if(siteImages.exists()){const settings=siteImages.data();siteImageOverrides=settings.assets&&typeof settings.assets==='object'?settings.assets:{};siteImageKeys=settings.assetKeys&&typeof settings.assetKeys==='object'?settings.assetKeys:{};siteImageOriginalKeys={...siteImageKeys};}else{siteImageOverrides={};siteImageKeys={};siteImageOriginalKeys={};}
  renderSiteImageManager();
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
async function deleteReview(id){if(!confirm('Delete this review permanently?'))return;try{await fs.deleteDoc(fs.doc(db,'reviews',id));closeOrder();await refreshAll();toast('Review deleted.');}catch(error){toast(error.message);}}
function toggleMobileSidebar(force){const sidebar=document.querySelector('.admin-sidebar');const backdrop=$('admin-sidebar-backdrop');const toggle=$('admin-sidebar-toggle');const open=typeof force==='boolean'?force:!sidebar.classList.contains('is-open');sidebar.classList.toggle('is-open',open);backdrop.classList.toggle('active',open);toggle?.classList.toggle('is-open',open);toggle?.setAttribute('aria-expanded',String(open));toggle?.setAttribute('aria-label',open?'Close dashboard navigation':'Open dashboard navigation');toggle.innerHTML=open?'<i class="fa-solid fa-xmark"></i>':'<span></span><span></span><span></span>'; }

function bind() {
  bindSiteImageManager();
  bindStoreVideoStudio();
  const categoryFilter = $('product-category-filter');
  if (categoryFilter) categoryFilter.innerHTML = `<option value="all">All categories</option>${categories.map(category => `<option value="${safe(category)}">${safe(category)}</option>`).join('')}`;
  $('admin-login-form').addEventListener('submit',async e=>{e.preventDefault();showLoginError('');$('admin-login-submit').disabled=true;$('admin-login-submit').textContent='Signing in…';try{await signIn($('admin-email').value.trim(),$('admin-password').value);}catch(error){showLoginError(error.message);}finally{$('admin-login-submit').disabled=false;$('admin-login-submit').textContent='Sign in';}});
  $('admin-signout').addEventListener('click',async()=>{if(auth)await authSdk.signOut(auth);currentUser=null;$('admin-account-label').textContent='Not signed in';showLogin();});
  $('admin-nav').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)setTab(b.dataset.tab);});
  $('refresh-abandoned-carts').addEventListener('click',()=>refreshAbandonedCarts(true).catch(error=>toast(error.message)));
  $('pending-orders-table').addEventListener('click',e=>{const button=e.target.closest('[data-restore-pending]');if(!button)return;restorePendingOrder(button.dataset.restorePending,button);});
  $('abandoned-carts-table').addEventListener('change',e=>{const c=e.target.closest('.abandoned-cart-check');if(!c)return;c.checked?selectedAbandonedCarts.add(c.value):selectedAbandonedCarts.delete(c.value);renderAbandonedCarts();});
  $('email-abandoned-carts').addEventListener('click',()=>emailSelectedAbandonedCarts().catch(error=>toast(error.message)));
  $('whatsapp-abandoned-carts').addEventListener('click',showSelectedAbandonedWhatsApp);
  document.querySelectorAll('[data-go-tab]').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.goTab)));
  $('refresh-data').addEventListener('click',refreshAll);
  ['order-search','order-status-filter'].forEach(id=>$(id).addEventListener('input',renderOrders));
  ['transaction-search','transaction-filter'].forEach(id=>$(id).addEventListener('input',renderTransactions));
  ['product-search','product-category-filter','product-visibility-filter'].forEach(id=>$(id).addEventListener('input',renderProducts));
  $('customer-search').addEventListener('input',renderCustomers);
  $('orders-table').addEventListener('change',e=>{const c=e.target.closest('.order-check');if(!c)return;c.checked?selectedOrders.add(c.value):selectedOrders.delete(c.value);renderOrders();});
  $('orders-table').addEventListener('click',e=>{const b=e.target.closest('[data-open-order]');if(b)openOrder(b.dataset.openOrder);});
  $('overview-orders').addEventListener('click',e=>{const b=e.target.closest('[data-open-order]');if(b){setTab('orders');openOrder(b.dataset.openOrder);}});
  ['orders-table','overview-orders','transactions-table','customers-table','discounts-table','messages-table','subscribers-table','reviews-table'].forEach(bindRecordRows);
  $('order-drawer-content').addEventListener('click',e=>{
    const related=e.target.closest('[data-open-related-order]');
    const reply=e.target.closest('[data-reply-message]');
    const emailSubscriber=e.target.closest('[data-email-subscriber]');
    if(related)openOrder(related.dataset.openRelatedOrder);
    if(reply)openEmailComposer('messages',[reply.dataset.replyMessage]);
    if(emailSubscriber){openEmailComposer('custom',[]);$('admin-email-form').elements.namedItem('customEmails').value=emailSubscriber.dataset.emailSubscriber;}
  });
  $('bulk-order-status').addEventListener('change',renderOrders);$('bulk-update-orders').addEventListener('click',bulkUpdateOrders);$('bulk-yango-email').addEventListener('click',emailYangoReadyCustomers);$('bulk-yango-whatsapp').addEventListener('click',whatsappYangoCustomers);
  $('export-orders').addEventListener('click',exportOrders);$('export-transactions').addEventListener('click',exportTransactions);$('export-subscribers').addEventListener('click',exportSubscribers);
  $('add-product').addEventListener('click',()=>productModal());$('products-table').addEventListener('click',e=>{const edit=e.target.closest('[data-edit-product]');const hide=e.target.closest('[data-hide-product]');if(hide){e.stopPropagation();hideProduct(hide.dataset.hideProduct);return;}const row=e.target.closest('[data-product-row]');if(row)productModal(products.find(p=>p.id===(edit?.dataset.editProduct||row.dataset.productRow)));});$('products-table').addEventListener('keydown',e=>{const row=e.target.closest('[data-product-row]');if(row&&(e.key==='Enter'||e.key===' ')){e.preventDefault();productModal(products.find(p=>p.id===row.dataset.productRow));}});
  $('close-product-modal').addEventListener('click',closeProductModal);$('product-modal-backdrop').addEventListener('click',e=>{if(e.target.id==='product-modal-backdrop')closeProductModal();});
  $('close-order-drawer').addEventListener('click',closeOrder);$('order-drawer-backdrop').addEventListener('click',closeOrder);document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeOrder();closeProductModal();if($('store-video-modal-backdrop').classList.contains('active'))closeStoreVideoEditor();}});
  $('discount-form').addEventListener('submit',saveDiscount);$('discounts-table').addEventListener('click',e=>{const t=e.target.closest('[data-toggle-discount]'),d=e.target.closest('[data-delete-discount]');if(t)toggleDiscount(t.dataset.toggleDiscount);if(d)deleteDiscount(d.dataset.deleteDiscount);});
  $('order-drawer-content').addEventListener('click',e=>{const t=e.target.closest('[data-toggle-discount]'),d=e.target.closest('[data-delete-discount]');if(t)toggleDiscount(t.dataset.toggleDiscount);if(d)deleteDiscount(d.dataset.deleteDiscount);});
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
  $('reviews-table').addEventListener('click',e=>{const del=e.target.closest('[data-review-delete]');if(del){e.stopPropagation();deleteReview(del.dataset.reviewDelete);}});
  $('order-drawer-content').addEventListener('click',e=>{const del=e.target.closest('[data-review-delete]');if(del)deleteReview(del.dataset.reviewDelete);});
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
