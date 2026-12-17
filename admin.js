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
let orders = [], transactions = [], products = [], discounts = [], customers = [], messages = [], subscribers = [];
let selectedOrders = new Set(), activeOrder = null, toastTimer;
const orderStatuses = ['Order received','Preparing','Ready','Dispatched','Out for delivery','Delivered','On hold','Cancelled'];
const categories = ['Tops','Dresses','Pants','Shoes','Bags','Essentials'];
const availabilityOptions = [{value:'ready',label:'Readily available'},{value:'handmade',label:'Custom made'},{value:'china',label:'China order'}];

function toast(message) {
  const node = $('admin-toast'); node.textContent = message; node.classList.add('visible');
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>node.classList.remove('visible'),3200);
}
function showLoginError(message) { $('admin-login-error').textContent = message; }
function showApp() {
  $('admin-login-screen').hidden = true; $('admin-app').hidden = false; $('admin-signout').hidden = false;
  $('admin-account-label').textContent = currentUser?.email || 'Administrator';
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
  const productSnap = await fs.getDocs(fs.collection(db,'products'));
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
async function refreshCollection(name) {
  const snapshot = await fs.getDocs(fs.collection(db,name));
  return snapshot.docs.map(doc=>({id:doc.id,...doc.data()}));
}
async function refreshAll() {
  toast('Refreshing store data…');
  [orders,transactions,products,discounts,customers,messages,subscribers] = await Promise.all([
    refreshCollection('orders'),refreshCollection('transactions'),refreshCollection('products'),refreshCollection('discounts'),refreshCollection('customers'),refreshCollection('messages'),refreshCollection('subscribers')
  ]);
  orders.sort((a,b)=>(b.createdAt?.toMillis?.()||new Date(b.createdAt||0).getTime())-(a.createdAt?.toMillis?.()||new Date(a.createdAt||0).getTime()));
  transactions.sort((a,b)=>(b.createdAt?.toMillis?.()||new Date(b.createdAt||0).getTime())-(a.createdAt?.toMillis?.()||new Date(a.createdAt||0).getTime()));
  products.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||'')));
  discounts.sort((a,b)=>String(a.code||'').localeCompare(String(b.code||'')));
  messages.sort((a,b)=>(b.createdAt?.toMillis?.()||new Date(b.createdAt||0).getTime())-(a.createdAt?.toMillis?.()||new Date(a.createdAt||0).getTime()));
  subscribers.sort((a,b)=>(b.createdAt?.toMillis?.()||new Date(b.createdAt||0).getTime())-(a.createdAt?.toMillis?.()||new Date(a.createdAt||0).getTime()));
  renderAll();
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
  const filtered=products.filter(p=>(!q||`${p.name} ${p.id} ${p.category}`.toLowerCase().includes(q))&&(cat==='all'||p.category===cat)&&(filter==='all'||(filter==='active'&&p.active!==false)||(filter==='hidden'&&p.active===false)||(filter==='out'&&p.availability==='ready'&&Number(p.stock||0)-Number(p.reservedStock||0)<=0)));
  const rows=filtered.map(p=>`<tr><td><div class="admin-product-cell"><img src="${safe(p.images?.[0]||'')}" alt=""><div><strong>${safe(p.name)}</strong><small>${safe(p.category)} · ${safe(p.id)}</small></div></div></td><td>${money(p.price)}${p.oldPrice?`<small><s>${money(p.oldPrice)}</s></small>`:''}</td><td>${Number(p.stock||0)}${Number(p.reservedStock||0)>0?`<small>${Number(p.reservedStock||0)} reserved at checkout</small>`:''}</td><td>${safe(availabilityOptions.find(a=>a.value===p.availability)?.label||p.availability||'Readily available')}</td><td>${p.active===false?statusPill('Hidden'):p.availability==='ready'&&Number(p.stock||0)-Number(p.reservedStock||0)<=0?statusPill('Out of stock'):statusPill('Active')}</td><td><div class="admin-product-actions"><button class="admin-small-action" data-edit-product="${safe(p.id)}">Manage</button><button class="admin-small-action danger" data-hide-product="${safe(p.id)}">${p.active===false?'Restore':'Remove'}</button></div></td></tr>`).join('');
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
  $('messages-table').innerHTML=table(['Received','Customer','Subject','Message','Status'],messages.map(m=>`<tr><td>${dateText(m.createdAt)}</td><td><strong>${safe(m.name)}</strong><small>${safe(m.email)}${m.phone?` · ${safe(m.phone)}`:''}</small></td><td>${safe(m.subject)}</td><td>${safe(m.message).slice(0,110)}${String(m.message||'').length>110?'…':''}</td><td>${statusPill(m.status==='new'?'New':'Read')}</td></tr>`).join(''),'No customer messages yet.');
}
function renderSubscribers() {
  $('subscribers-table').innerHTML=table(['Email address','Joined','Status'],subscribers.map(s=>`<tr><td><strong>${safe(s.email)}</strong></td><td>${dateText(s.createdAt)}</td><td>${statusPill(s.status||'subscribed')}</td></tr>`).join(''),'No subscribers yet.');
}
function renderAll() { renderOverview(); renderOrders(); renderTransactions(); renderProducts(); renderCustomers(); renderDiscounts(); renderMessages(); renderSubscribers(); }
function setTab(tab) {
  document.querySelectorAll('.admin-sidebar nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  document.querySelectorAll('.admin-view').forEach(v=>v.classList.toggle('active',v.id===`view-${tab}`));
  history.replaceState(null,'',`#${tab}`);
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
    try { await api('admin-order-status',{reference:order.id,status:data.get('status'),note:data.get('note')}); toast('Order status updated. Customer email queued.'); await refreshAll(); openOrder(order.id); }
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
  try{for(const reference of selectedOrders)await api('admin-order-status',{reference,status,note:'Order updated by SHOP SEY.'});selectedOrders.clear();await refreshAll();toast('Selected orders have been updated.');}
  catch(error){toast(error.message);}finally{btn.disabled=false;btn.textContent='Apply';renderOrders();}
}
function productModal(product=null) {
  const isEdit=!!product;
  let retainedVideos=[...(product?.videoUrls|| (product?.videoUrl?[product.videoUrl]:[]))];
  $('product-modal-content').innerHTML=`<p class="admin-kicker">${isEdit?'Product details':'Add to the collection'}</p><h2>${isEdit?'Manage product':'New product'}</h2><p style="font-size:11px;color:#94877e;line-height:1.6">Add the details customers will see on the shop. Product prices do not include delivery.</p>
  <form class="admin-product-form" id="admin-product-form">
    <label>Product name<input name="name" required value="${safe(product?.name||'')}"></label>
    <label>Category<select name="category">${categories.map(c=>`<option ${product?.category===c?'selected':''}>${c}</option>`).join('')}</select></label>
    <label>Price (GH₵)<input name="price" type="number" min="0.01" step="0.01" required value="${safe(product?.price??'')}"></label>
    <label>Old price / discount price (GH₵)<input name="oldPrice" type="number" min="0" step="0.01" value="${safe(product?.oldPrice??'')}"></label>
    <label>Availability<select name="availability">${availabilityOptions.map(a=>`<option value="${a.value}" ${product?.availability===a.value?'selected':''}>${a.label}</option>`).join('')}</select></label>
    <label>Quantity in stock<input name="stock" type="number" min="0" step="1" value="${safe(product?.stock??0)}"></label>
    <label>Sizes<input name="sizes" value="${safe((product?.sizes||[]).join(', '))}" placeholder="S, M, L, XL"></label>
    <label>Colours<input name="colours" value="${safe((product?.colours||[]).join(', '))}" placeholder="Black, Cream"></label>
    <label class="full">Description<textarea name="description" required>${safe(product?.description||'')}</textarea></label>
    <label class="full">Image URLs<textarea name="images" placeholder="One image URL per line">${safe((product?.images||[]).join('\n'))}</textarea></label>
    <div class="admin-image-upload full"><label>Upload product images<input type="file" name="imageFiles" id="product-image-files" accept="image/*" multiple></label><small>Images are uploaded securely to SHOP SEY storage. Uploaded links are added to the image list above.</small></div>
    <div class="admin-image-upload full"><label>Product videos<input type="file" name="videoFiles" id="product-video-files" accept="video/mp4,video/webm,video/quicktime" multiple></label><small>Upload MP4, WebM or MOV videos. Maximum 100 MB per video. Videos are stored in your SHOP SEY R2 bucket.</small><div id="product-video-preview" class="admin-upload-preview">${retainedVideos.map((url,i)=>`<div class="admin-video-item"><video src="${safe(url)}" controls muted playsinline preload="metadata" style="max-width:140px;max-height:110px"></video><button type="button" class="admin-small-action danger" data-remove-video="${i}">Remove</button></div>`).join('')}</div></div>
    <label>Custom delivery information<input name="delivery" value="${safe(product?.delivery||'')}" placeholder="Optional product note"></label>
    <label>Low stock alert at<input name="lowStockThreshold" type="number" min="0" value="${safe(product?.lowStockThreshold??3)}"></label>
    <label class="admin-check-row"><input name="active" type="checkbox" ${product?.active===false?'':'checked'}> Visible in the shop</label>
    <label class="admin-check-row"><input name="featured" type="checkbox" ${product?.featured?'checked':''}> Feature on homepage</label>
    <label class="admin-check-row"><input name="bestseller" type="checkbox" ${product?.bestseller?'checked':''}> Mark as bestseller</label>
    <button class="admin-primary-button" type="submit">${isEdit?'Save product':'Add product'}</button>
  </form>`;
  $('product-modal-backdrop').classList.add('active');
  $('admin-product-form').addEventListener('submit',event=>saveProduct(event,product,retainedVideos));
  $('product-video-preview')?.addEventListener('click',event=>{const button=event.target.closest('[data-remove-video]');if(!button)return;retainedVideos.splice(Number(button.dataset.removeVideo),1);button.closest('.admin-video-item').remove();});
  $('product-video-files')?.addEventListener('change',event=>{const box=$('product-video-preview');for(const file of event.target.files){const url=URL.createObjectURL(file);const video=document.createElement('video');video.src=url;video.controls=true;video.muted=true;video.playsInline=true;video.style='max-width:140px;max-height:110px';box.appendChild(video);}});
}
function closeProductModal(){ $('product-modal-backdrop').classList.remove('active'); }
async function uploadImages(files) {
  const urls=[];
  const allowedTypes=new Set(['image/jpeg','image/png','image/webp','image/avif','image/gif']);
  for(const file of files){
    if(!allowedTypes.has(file.type))throw new Error(`${file.name}: use a JPG, PNG, WebP, AVIF or GIF image.`);
    if(file.size>12*1024*1024)throw new Error(`${file.name}: image must be 12 MB or smaller.`);
    const config=await api('r2-upload-url',{fileName:file.name,contentType:file.type,size:file.size});
    const response=await fetch(config.uploadUrl,{method:'PUT',headers:{'Content-Type':file.type},body:file});
    if(!response.ok)throw new Error(`Could not upload ${file.name}. Check the R2 bucket CORS settings and try again.`);
    urls.push(config.publicUrl);
  }
  return urls;
}
async function uploadVideos(files) {
  const urls=[]; const allowed=new Set(['video/mp4','video/webm','video/quicktime']);
  for(const file of files){
    if(!allowed.has(file.type)) throw new Error(`${file.name}: use MP4, WebM or MOV video.`);
    if(file.size>100*1024*1024) throw new Error(`${file.name}: video must be 100 MB or smaller.`);
    const config=await api('r2-upload-url',{fileName:file.name,contentType:file.type,size:file.size});
    const response=await fetch(config.uploadUrl,{method:'PUT',headers:{'Content-Type':file.type},body:file});
    if(!response.ok) throw new Error(`Could not upload ${file.name}. Check R2 CORS and try again.`);
    urls.push(config.publicUrl);
  }
  return urls;
}
async function saveProduct(event,existing,retainedVideos=[]) {
  event.preventDefault();const form=event.currentTarget;const btn=form.querySelector('button[type=submit]');btn.disabled=true;btn.textContent='Saving…';
  try{
    const data=new FormData(form);let images=String(data.get('images')||'').split('\n').map(x=>x.trim()).filter(Boolean);
    const files=[...($('product-image-files')?.files||[])];if(files.length)images=[...images,...await uploadImages(files)];
    let videoUrls=[...retainedVideos];
    const videoFiles=[...($('product-video-files')?.files||[])];if(videoFiles.length)videoUrls=[...videoUrls,...await uploadVideos(videoFiles)];
    const id=existing?.id||String(data.get('name')).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'-'+Date.now().toString().slice(-5);
    const product={id,name:String(data.get('name')).trim(),category:String(data.get('category')),price:Number(data.get('price')),oldPrice:data.get('oldPrice')?Number(data.get('oldPrice')):null,availability:String(data.get('availability')),stock:Math.max(0,Number(data.get('stock')||0)),reservedStock:Number(existing?.reservedStock||0),sizes:String(data.get('sizes')||'').split(',').map(x=>x.trim()).filter(Boolean),colours:String(data.get('colours')||'').split(',').map(x=>x.trim()).filter(Boolean),description:String(data.get('description')).trim(),images,videoUrls,videoUrl:videoUrls[0]||'',delivery:String(data.get('delivery')||'').trim(),lowStockThreshold:Number(data.get('lowStockThreshold')||3),active:data.has('active'),featured:data.has('featured'),bestseller:data.has('bestseller'),updatedAt:fs.serverTimestamp()};
    if(!product.images.length)throw new Error('Add at least one product image URL or upload a photo.');
    if(product.stock<product.reservedStock)throw new Error(`There are currently ${product.reservedStock} units reserved in open checkouts. Stock cannot be reduced below that amount until those payment sessions expire.`);
    if(!existing)product.createdAt=fs.serverTimestamp();
    await fs.setDoc(fs.doc(db,'products',id),product,{merge:true});try{sessionStorage.removeItem('shopsey_public_catalog_v1');}catch{}closeProductModal();await refreshAll();toast('Product saved to the SHOP SEY catalogue.');
  }catch(error){toast(error.message);}finally{btn.disabled=false;btn.textContent=existing?'Save product':'Add product';}
}
async function hideProduct(id) {
  const p=products.find(x=>x.id===id);if(!p)return;
  const restore=p.active===false;
  if(!confirm(restore?`Restore ${p.name} to the shop?`:`Remove ${p.name} from the shop?`))return;
  await fs.setDoc(fs.doc(db,'products',id),{active:restore,updatedAt:fs.serverTimestamp()},{merge:true});await refreshAll();toast(restore?'Product restored.':'Product hidden from the shop.');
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
async function loadSettings() {
  const [delivery,store]=await Promise.all([fs.getDoc(fs.doc(db,'settings','delivery')),fs.getDoc(fs.doc(db,'settings','store'))]);
  if(delivery.exists())Object.entries(delivery.data()).forEach(([key,value])=>{const input=$('delivery-settings-form').elements.namedItem(key);if(input)input.value=value??'';});
  if(store.exists())Object.entries(store.data()).forEach(([key,value])=>{const input=$('store-settings-form').elements.namedItem(key);if(input)input.value=value??'';});
}
async function saveSettings(form,docId){
  const data=Object.fromEntries(new FormData(form).entries());
  Object.keys(data).forEach(key=>{if(['dispatchFee','outsideAccraFee','busFee'].includes(key))data[key]=data[key]===''?null:Number(data[key]);});
  await fs.setDoc(fs.doc(db,'settings',docId),{...data,updatedAt:fs.serverTimestamp()},{merge:true});toast('Store settings saved.');
}
function bind() {
  $('admin-login-form').addEventListener('submit',async e=>{e.preventDefault();showLoginError('');$('admin-login-submit').disabled=true;$('admin-login-submit').textContent='Signing in…';try{await signIn($('admin-email').value.trim(),$('admin-password').value);}catch(error){showLoginError(error.message);}finally{$('admin-login-submit').disabled=false;$('admin-login-submit').textContent='Sign in';}});
  $('admin-signout').addEventListener('click',async()=>{if(auth)await authSdk.signOut(auth);currentUser=null;$('admin-app').hidden=true;$('admin-login-screen').hidden=false;$('admin-signout').hidden=true;$('admin-account-label').textContent='Not signed in';});
  $('admin-nav').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)setTab(b.dataset.tab);});
  document.querySelectorAll('[data-go-tab]').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.goTab)));
  $('refresh-data').addEventListener('click',refreshAll);
  ['order-search','order-status-filter'].forEach(id=>$(id).addEventListener('input',renderOrders));
  ['transaction-search','transaction-filter'].forEach(id=>$(id).addEventListener('input',renderTransactions));
  ['product-search','product-category-filter','product-visibility-filter'].forEach(id=>$(id).addEventListener('input',renderProducts));
  $('customer-search').addEventListener('input',renderCustomers);
  $('orders-table').addEventListener('change',e=>{const c=e.target.closest('.order-check');if(!c)return;c.checked?selectedOrders.add(c.value):selectedOrders.delete(c.value);renderOrders();});
  $('orders-table').addEventListener('click',e=>{const b=e.target.closest('[data-open-order]');if(b)openOrder(b.dataset.openOrder);});
  $('overview-orders').addEventListener('click',e=>{const b=e.target.closest('[data-open-order]');if(b){setTab('orders');openOrder(b.dataset.openOrder);}});
  $('bulk-order-status').addEventListener('change',renderOrders);$('bulk-update-orders').addEventListener('click',bulkUpdateOrders);
  $('export-orders').addEventListener('click',exportOrders);$('export-transactions').addEventListener('click',exportTransactions);$('export-subscribers').addEventListener('click',exportSubscribers);
  $('add-product').addEventListener('click',()=>productModal());$('products-table').addEventListener('click',e=>{const edit=e.target.closest('[data-edit-product]');const hide=e.target.closest('[data-hide-product]');if(edit)productModal(products.find(p=>p.id===edit.dataset.editProduct));if(hide)hideProduct(hide.dataset.hideProduct);});
  $('close-product-modal').addEventListener('click',closeProductModal);$('product-modal-backdrop').addEventListener('click',e=>{if(e.target.id==='product-modal-backdrop')closeProductModal();});
  $('close-order-drawer').addEventListener('click',closeOrder);$('order-drawer-backdrop').addEventListener('click',closeOrder);document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeOrder();closeProductModal();}});
  $('discount-form').addEventListener('submit',saveDiscount);$('discounts-table').addEventListener('click',e=>{const t=e.target.closest('[data-toggle-discount]'),d=e.target.closest('[data-delete-discount]');if(t)toggleDiscount(t.dataset.toggleDiscount);if(d)deleteDiscount(d.dataset.deleteDiscount);});
  $('delivery-settings-form').addEventListener('submit',e=>{e.preventDefault();saveSettings(e.currentTarget,'delivery').catch(err=>toast(err.message));});
  $('store-settings-form').addEventListener('submit',e=>{e.preventDefault();saveSettings(e.currentTarget,'store').catch(err=>toast(err.message));});
}

bind();
if (!firebase?.db) {
  showLoginError('Firebase public configuration could not be loaded. Add your Firebase web app values and Firebase Admin service account to Netlify, then redeploy.');
  $('admin-login-submit').disabled=true;
} else {
  firebase.authSdk.onAuthStateChanged(firebase.auth, async user=>{
    if(!user){currentUser=null;$('admin-app').hidden=true;$('admin-login-screen').hidden=false;$('admin-signout').hidden=true;return;}
    if(currentUser?.uid===user.uid && !$('admin-app').hidden)return;
    try {
      const adminSnap=await firebase.firestore.getDoc(firebase.firestore.doc(firebase.db,'admins',user.uid));
      if(!adminSnap.exists()||adminSnap.data().active===false||adminSnap.data().role!=='admin'){await firebase.authSdk.signOut(firebase.auth);showLoginError('This account is not authorised to manage SHOP SEY.');return;}
      currentUser=user;auth=firebase.auth;db=firebase.db;fs=firebase.firestore;authSdk=firebase.authSdk;showApp();await seedInitialData();await loadSettings();await refreshAll();
    }catch(error){showLoginError(error.message);}
  });
  const requestedTab=location.hash.replace('#','');if(requestedTab&&document.getElementById(`view-${requestedTab}`))setTab(requestedTab);
}
