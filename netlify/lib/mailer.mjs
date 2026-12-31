import { db, FieldValue } from './firebase.mjs';

async function claimEmailEvent(eventKey) {
  if (!eventKey || !db) return true;
  const ref = db.collection('emailEvents').doc(eventKey);
  return db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    const data = snapshot.exists ? snapshot.data() : {};
    if (data.status === 'sent') return false;
    if (data.status === 'sending') {
      const updatedAt = data.updatedAt?.toMillis?.() || data.startedAt?.toMillis?.() || 0;
      if (updatedAt && Date.now() - updatedAt < 5 * 60 * 1000) return false;
    }
    transaction.set(ref, { status: 'sending', startedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return true;
  });
}

async function sendThroughResend({ to, subject, html, text, replyTo }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  let response;
  try { response = await fetch('https://api.resend.com/emails', {
    method: 'POST', signal: controller.signal,
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.SHOPSEY_FROM_EMAIL,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
      text,
      reply_to: replyTo || process.env.SHOPSEY_REPLY_TO || undefined
    })
  }); } catch (error) {
    if (error.name === 'AbortError') throw new Error('Email delivery timed out.');
    throw error;
  } finally { clearTimeout(timer); }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || payload.error || 'Resend could not send this email.');
  return payload;
}

export async function sendEmail({ to, subject, html, text, eventKey, replyTo }) {
  if (!process.env.RESEND_API_KEY || !process.env.SHOPSEY_FROM_EMAIL || !to) return { skipped: true };
  const claimed = await claimEmailEvent(eventKey);
  if (!claimed) return { duplicate: true };
  try {
    const payload = await sendThroughResend({ to, subject, html, text, replyTo });
    if (eventKey && db) {
      await db.collection('emailEvents').doc(eventKey).set({
        status: 'sent', resendId: payload.id || null,
        sentAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()
      }, { merge: true });
    }
    return payload;
  } catch (error) {
    if (eventKey && db) {
      await db.collection('emailEvents').doc(eventKey).set({
        status: 'failed', error: String(error.message).slice(0, 400),
        failedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()
      }, { merge: true });
    }
    throw error;
  }
}
