(() => {
  const $=id=>document.getElementById(id);
  const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
  const write=(key,value)=>localStorage.setItem(key,JSON.stringify(value));
  const products=()=>{
    const overrides=read('shopsey_product_overrides_v1',{});
    return [...(window.SHOPSEY_PRODUCTS||[]),...read('shopsey_custom_products_v1',[])].map(item=>({...item,...(overrides[item.id]||{})}));
  };
  const orders=()=>read('shopsey_orders_v1',[]);
  const money=n=>`GH₵${Number(n||0).toLocaleString('en-GH',{maximumFractionDigits:2})}`;
  const statusOptions=['Order received','Processing','Ready for dispatch','Dispatched','Delivered'];
  function table(headers,rows){return `<table class="admin-table"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows||'<tr><td colspan="5" class="admin-empty">No records to show.</td></tr>'}</tbody></table>`;}
  function render(){
    const currentProducts=products(), currentOrders=orders();
    $('metric-orders').textContent=currentOrders.length;
    $('metric-sales').textContent=money(currentOrders.filter(o=>o.paymentStatus==='Payment submitted, awaiting server verification'||o.paymentStatus==='Paid').reduce((sum,o)=>sum+Number(o.amountDue||0),0));
    $('metric-products').textContent=currentProducts.length;
    $('metric-stock').textContent=currentProducts.filter(p=>p.availability==='ready'&&Number(p.stock)<=5).length;
    const orderRows=currentOrders.slice(0,5).map(order=>`<tr><td><strong>${order.reference}</strong><small>${new Date(order.createdAt).toLocaleDateString('en-GB')}</small></td><td>${order.customer?.firstName||''} ${order.customer?.lastName||''}</td><td>${money(order.amountDue)}</td><td><span class="status-pill">${order.orderStatus||'Order received'}</span></td></tr>`).join('');
    $('recent-orders').innerHTML=table(['Order','Customer','Due today','Status'],orderRows);
    const productRows=currentProducts.map(product=>`<tr><td><div class="admin-product-cell"><img src="${product.images?.[0]||''}" alt=""><div><strong>${product.name}</strong><small>${product.category} · ${money(product.price)}</small></div></div></td><td><select data-product-availability="${product.id}"><option value="ready" ${product.availability==='ready'?'selected':''}>Ready stock</option><option value="handmade" ${product.availability==='handmade'?'selected':''}>Made to order</option><option value="china" ${product.availability==='china'?'selected':''}>China pre-order</option></select></td><td><input class="stock-input" type="number" min="0" value="${Number(product.stock||0)}" data-product-stock="${product.id}"></td><td><button class="save-stock" data-save-product="${product.id}">Save</button></td></tr>`).join('');
    $('admin-products').innerHTML=table(['Product','Availability','Stock',''],productRows);
    const inventoryRows=currentProducts.map(product=>`<tr><td>${product.name}</td><td>${product.availability==='ready'?'Available':product.availability==='handmade'?'Made to order':'China pre-order'}</td><td>${Number(product.stock||0)}</td><td>${product.stock<=5&&product.availability==='ready'?'<span class="low-stock">Low stock</span>':'<span class="stock-ok">In range</span>'}</td></tr>`).join('');
    $('admin-inventory').innerHTML=table(['Product','Stock type','Units','Stock level'],inventoryRows);
    const allOrderRows=currentOrders.map(order=>`<tr><td><strong>${order.reference}</strong><small>${new Date(order.createdAt).toLocaleDateString('en-GB')}</small></td><td>${order.customer?.firstName||''} ${order.customer?.lastName||''}<small>${order.customer?.email||''}</small></td><td>${money(order.amountDue)}</td><td><select data-order-status="${order.reference}">${statusOptions.map(status=>`<option ${order.orderStatus===status?'selected':''}>${status}</option>`).join('')}</select></td><td><button class="save-stock" data-save-order="${order.reference}">Update</button></td></tr>`).join('');
    $('admin-orders').innerHTML=table(['Order','Customer','Due today','Order status',''],allOrderRows);
    const customers={};currentOrders.forEach(order=>{const email=order.customer?.email||'Unknown';if(!customers[email])customers[email]={name:`${order.customer?.firstName||''} ${order.customer?.lastName||''}`.trim(),phone:order.customer?.phone||'',orders:0,total:0};customers[email].orders++;customers[email].total+=Number(order.amountDue||0);});
    const customerRows=Object.entries(customers).map(([email,c])=>`<tr><td><strong>${c.name||'Customer'}</strong><small>${email}</small></td><td>${c.phone}</td><td>${c.orders}</td><td>${money(c.total)}</td></tr>`).join('');
    $('admin-customers').innerHTML=table(['Customer','Phone','Orders','Paid / submitted'],customerRows);
    document.querySelectorAll('[data-save-product]').forEach(button=>button.addEventListener('click',()=>saveProduct(button.dataset.saveProduct)));
    document.querySelectorAll('[data-save-order]').forEach(button=>button.addEventListener('click',()=>saveOrder(button.dataset.saveOrder)));
  }
  function saveProduct(id){
    const overrides=read('shopsey_product_overrides_v1',{});
    const availability=document.querySelector(`[data-product-availability="${CSS.escape(id)}"]`)?.value;
    const stock=Number(document.querySelector(`[data-product-stock="${CSS.escape(id)}"]`)?.value||0);
    overrides[id]={...(overrides[id]||{}),availability,stock};write('shopsey_product_overrides_v1',overrides);render();
  }
  function saveOrder(ref){
    const value=document.querySelector(`[data-order-status="${CSS.escape(ref)}"]`)?.value;
    const all=orders();const item=all.find(order=>order.reference===ref);if(item)item.orderStatus=value;write('shopsey_orders_v1',all);render();
  }
  function showNewProductForm(){
    $('admin-modal-content').innerHTML=`<p class="eyebrow">Add to the collection</p><h2>New product</h2><form id="new-product-form" class="new-product-form"><label>Product name<input name="name" required></label><label>Category<select name="category"><option>Dresses</option><option>Tops</option><option>Co-ord Sets</option><option>Trousers</option><option>Knitwear</option><option>Accessories</option></select></label><label>Price in GHS<input name="price" type="number" min="0" step="0.01" required></label><label>Previous price (optional)<input name="oldPrice" type="number" min="0" step="0.01"></label><label>Stock quantity<input name="stock" type="number" min="0" value="0"></label><label>Availability<select name="availability"><option value="ready">Ready to dispatch</option><option value="handmade">Made to order</option><option value="china">China pre-order</option></select></label><label>Image URL<input name="image" placeholder="Paste a product image URL"></label><label>Product video URL<input name="video" placeholder="Optional hosted MP4 video URL"></label><label>China arrival window<input name="preorderWindow" placeholder="Use the same key for a two-week arrival group"></label><label>Short description<textarea name="description" rows="3"></textarea></label><button class="button button-dark button-full" type="submit">Save product</button></form>`;
    $('admin-modal-backdrop').classList.add('is-active');
    $('new-product-form').addEventListener('submit',event=>{
      event.preventDefault();const data=new FormData(event.currentTarget);const id=String(data.get('name')).toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'-'+Date.now().toString().slice(-4);
      const image=String(data.get('image')||'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=900&q=80');
      const item={id,name:data.get('name'),category:data.get('category'),price:Number(data.get('price')),oldPrice:data.get('oldPrice')?Number(data.get('oldPrice')):null,description:data.get('description'),images:[image],video:String(data.get('video')||'').trim(),sizes:['S','M','L'],colours:[],stock:Number(data.get('stock')),availability:data.get('availability'),statusText:'Available',delivery:data.get('availability')==='china'?'Estimated delivery: 4–6 weeks after shipment from China.':'See delivery information.',rating:0,reviews:0,preorderWindow:String(data.get('preorderWindow')||'2027-01-a').trim()};
      const custom=read('shopsey_custom_products_v1',[]);custom.push(item);write('shopsey_custom_products_v1',custom);$('admin-modal-backdrop').classList.remove('is-active');render();
    });
  }
  document.addEventListener('DOMContentLoaded',()=>{
    render();$('add-product-button')?.addEventListener('click',showNewProductForm);
    $('admin-modal-close')?.addEventListener('click',()=>$('admin-modal-backdrop').classList.remove('is-active'));
    $('admin-modal-backdrop')?.addEventListener('click',event=>{if(event.target.id==='admin-modal-backdrop')$('admin-modal-backdrop').classList.remove('is-active');});
    document.querySelectorAll('.admin-side a').forEach(link=>link.addEventListener('click',()=>{document.querySelectorAll('.admin-side a').forEach(item=>item.classList.toggle('active',item===link));}));
  });
})();
