import { db } from '../lib/firebase.mjs';
import { json, methodNotAllowed } from '../lib/http.mjs';
export async function handler(event) {
  if (event.httpMethod !== 'GET') return methodNotAllowed(['GET']);
  if (!db) return json(503,{error:'Cart recovery is temporarily unavailable.'});
  const id=String(event.queryStringParameters?.id||'');
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(id)) return json(400,{error:'This cart recovery link is invalid.'});
  const snap=await db.collection('abandonedCarts').doc(id).get();
  if (!snap.exists || snap.data()?.status==='converted') return json(404,{error:'This saved cart is no longer available.'});
  const data=snap.data();
  return json(200,{items:(data.items||[]).map(({id,size,colour,quantity})=>({id,size,colour,quantity})),customer:data.customer||{}});
}
