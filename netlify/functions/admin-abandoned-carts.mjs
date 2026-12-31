import { db, FieldValue, requireAdmin } from '../lib/firebase.mjs';
import { json, fail, methodNotAllowed, parseBody, text } from '../lib/http.mjs';
import { sendEmail } from '../lib/mailer.mjs';
import { adminCampaignEmail } from '../lib/email-templates.mjs';
const validEmail=value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value||''));
const siteUrl=()=>String(process.env.SITE_URL||process.env.URL||'').replace(/\/$/,'');
export async function handler(event) {
  try {
    await requireAdmin(event);
    if (event.httpMethod==='GET') {
      const snap=await db.collection('abandonedCarts').where('status','==','active').limit(500).get();
      const carts=snap.docs.map(doc=>({id:doc.id,...doc.data(),createdAt:doc.data().createdAt?.toDate?.().toISOString()||null,updatedAt:doc.data().updatedAt?.toDate?.().toISOString()||null})).sort((a,b)=>new Date(b.updatedAt||b.createdAt||0)-new Date(a.updatedAt||a.createdAt||0));
      return json(200,{carts});
    }
    if (event.httpMethod!=='POST') return methodNotAllowed(['GET','POST']);
    const body=parseBody(event); const ids=Array.isArray(body.ids)?[...new Set(body.ids.map(String).filter(id=>/^[A-Za-z0-9_-]{16,80}$/.test(id)))].slice(0,100):[];
    if (!ids.length) throw new Error('Select at least one abandoned cart.');
    const docs=await Promise.all(ids.map(id=>db.collection('abandonedCarts').doc(id).get()));
    const recipients=docs.filter(doc=>doc.exists&&doc.data()?.status==='active').map(doc=>({id:doc.id,...doc.data()})).filter(cart=>validEmail(cart.customer?.email));
    if (!recipients.length) throw new Error('The selected carts do not have valid customer email addresses.');
    if (!process.env.RESEND_API_KEY||!process.env.SHOPSEY_FROM_EMAIL) throw Object.assign(new Error('Resend is not configured in Netlify yet.'),{statusCode:503});
    let sent=0,failed=0;
    for (const cart of recipients) {
      const link=`${siteUrl()}/checkout.html?restoreCart=${encodeURIComponent(cart.id)}`;
      const name=cart.customer?.firstName||'there';
      const subject='Your SHOP SEY bag is saved';
      const message=`Hello ${name},\n\nYou left a few pieces in your SHOP SEY bag. We have saved your items so you can pick up where you left off.\n\nContinue with your saved bag: ${link}\n\nIf you have already completed your order, please ignore this message.\n\nSHOP SEY`;
      try { await sendEmail({to:cart.customer.email,...adminCampaignEmail({subject,message}),eventKey:`abandoned-cart-${cart.id}-${cart.updatedAt?.toMillis?.()||'latest'}`}); await db.collection('abandonedCarts').doc(cart.id).set({lastContactedAt:FieldValue.serverTimestamp(),lastContactMethod:'email',updatedAt:FieldValue.serverTimestamp()},{merge:true}); sent++; }
      catch(error) { console.error('[CART] Recovery email failed:',cart.id,error.message); failed++; }
    }
    return json(200,{sent,failed,total:recipients.length});
  } catch(error) { return fail(error,error.statusCode||400); }
}
