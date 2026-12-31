import { db, FieldValue } from '../lib/firebase.mjs';
import { json, parseBody, methodNotAllowed, text } from '../lib/http.mjs';
const validId = value => /^[A-Za-z0-9_-]{16,80}$/.test(String(value || ''));
export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed(['POST']);
  if (!db) return json(503,{error:'Cart saving is temporarily unavailable.'});
  try {
    const body=parseBody(event); const id=String(body.id||'');
    if (!validId(id)) return json(400,{error:'Invalid cart reference.'});
    const items=Array.isArray(body.items)?body.items.slice(0,30).map(item=>({
      id:text(item.id,140), size:text(item.size||'One size',40), colour:text(item.colour,60),
      quantity:Math.max(1,Math.min(50000,Math.floor(Number(item.quantity)||1))),
      name:text(item.name,180), image:text(item.image,1200), price:Math.max(0,Math.min(1000000,Number(item.price)||0))
    })).filter(item=>item.id):[];
    if (!items.length) return json(200,{saved:false});
    const customer=body.customer&&typeof body.customer==='object'?{
      email:text(body.customer.email,180).toLowerCase(), firstName:text(body.customer.firstName,80),
      lastName:text(body.customer.lastName,80), phone:text(body.customer.phone,40)
    }:{};
    if (customer.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) delete customer.email;
    const ref=db.collection('abandonedCarts').doc(id); const old=await ref.get();
    if (old.exists && old.data()?.status==='converted') return json(200,{saved:false,converted:true});
    const hasCustomer=Boolean(customer.email||customer.firstName||customer.lastName||customer.phone);
    await ref.set({items,...(hasCustomer?{customer}:{}),source:text(body.source,30)||'storefront',status:'active',updatedAt:FieldValue.serverTimestamp(),...(old.exists?{}:{createdAt:FieldValue.serverTimestamp()})},{merge:true});
    return json(200,{saved:true});
  } catch(error) { console.error('[CART] Save failed:',error.message); return json(400,{error:'Could not save this cart.'}); }
}
