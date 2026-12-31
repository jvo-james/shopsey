import { escapeHtml } from './http.mjs';
const money = value => `GH₵${Number(value || 0).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const shell = (eyebrow, title, body) => `<!doctype html><html><body style="margin:0;background:#f5f1ed;font-family:Arial,sans-serif;color:#292320"><table width="100%" cellpadding="0" cellspacing="0" style="padding:28px 12px"><tr><td align="center"><table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff"><tr><td style="background:#6f1d32;color:#fff;padding:25px 30px;font-size:23px;letter-spacing:3px;font-weight:bold">SHOP SEY</td></tr><tr><td style="padding:34px 32px"><div style="font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#8b766b;font-weight:bold">${eyebrow}</div><h1 style="font-family:Georgia,serif;font-weight:normal;font-size:34px;line-height:1.1;margin:12px 0 20px">${title}</h1>${body}<p style="font-size:12px;line-height:1.7;color:#827970;border-top:1px solid #eee7e1;padding-top:18px;margin-top:30px">SHOP SEY · Wholesale & retail<br>WhatsApp: 024 900 1690 · TikTok: @ShopSey · Snapchat: seyr_am</p></td></tr></table></td></tr></table></body></html>`;
const p = (value) => `<p style="font-size:14px;line-height:1.7;color:#655b55">${value}</p>`;
export function orderRows(order) {
  return (order.items || []).map(item => `<tr><td style="padding:11px 0;border-bottom:1px solid #eee7e1"><strong>${escapeHtml(item.name)}</strong><br><span style="font-size:12px;color:#837970">${escapeHtml(item.wholesale ? 'Wholesale supply' : (item.size || 'One size'))} · ${escapeHtml(item.colourLabel || item.displayName || item.colour || 'Standard')} · Qty ${Number(item.quantity || 1)}</span>${item.wholesalePackDescription ? `<br><span style="font-size:11px;color:#837970">${escapeHtml(item.wholesalePackDescription)}</span>` : ''}</td><td align="right" style="padding:11px 0;border-bottom:1px solid #eee7e1">${money(Number(item.price || 0) * Number(item.quantity || 1))}</td></tr>`).join('');
}
export function customerOrderEmail(order) {
  const method = order.customer?.deliveryMethod || 'To be confirmed';
  const isWholesale = order.orderType === 'wholesale';
  const deliveryNote = method === 'Dispatch'
    ? 'Your dispatch rider will contact you. The rider fee depends on your location and is paid directly to the rider when your order arrives.'
    : method === 'Bus delivery'
      ? 'The GH₵25 bus delivery fee has been included in your checkout payment.'
      : 'Your selected delivery company will bring your order to your doorstep. No delivery fee was collected by SHOP SEY at checkout.';
  const orderIntro = isWholesale
    ? 'We have received your payment for your SHOP SEY wholesale order. Your order is confirmed. The colour supply arrangement shown on each item will be prepared by SHOP SEY.'
    : 'Thank you for shopping with SHOP SEY. We have received your payment and your order is confirmed.';
  const body = `${p(`Hello ${escapeHtml(order.customer?.firstName || 'there')}, ${orderIntro}`)}${isWholesale ? p('<strong>Wholesale order</strong> · Your confirmed quantities and minimum order requirements are shown below.') : ''}<div style="background:#f8f5f2;padding:16px 18px;margin:22px 0"><div style="font-size:11px;color:#897c72;text-transform:uppercase;letter-spacing:1.4px">Your order number</div><div style="font-size:24px;color:#6f1d32;font-weight:bold;margin-top:5px">${escapeHtml(order.orderNumber)}</div></div><table width="100%" cellpadding="0" cellspacing="0">${orderRows(order)}<tr><td style="padding:15px 0">Subtotal</td><td align="right">${money(order.subtotal)}</td></tr>${Number(order.discount||0)>0?`<tr><td style="padding:6px 0">Discount${order.discountCode?` (${escapeHtml(order.discountCode)})`:''}</td><td align="right">−${money(order.discount)}</td></tr>`:''}${Number(order.deliveryFee||0)>0?`<tr><td style="padding:6px 0">Bus delivery</td><td align="right">${money(order.deliveryFee)}</td></tr>`:''}${Number(order.processingFee||0)>0?`<tr><td style="padding:6px 0">Processing fee</td><td align="right">${money(order.processingFee)}</td></tr>`:''}<tr><td style="padding:10px 0;font-weight:bold;border-top:1px solid #ddd">Paid</td><td align="right" style="font-weight:bold;border-top:1px solid #ddd">${money(order.amountPaid)}</td></tr></table>${p(`<strong>Delivery method: ${escapeHtml(method)}</strong><br>${escapeHtml(deliveryNote)}`)}${p('You can check your order using the order number above and your checkout email on the SHOP SEY tracking page.')}`;
  return { subject: `SHOP SEY ${isWholesale ? 'wholesale ' : ''}order confirmed · ${order.orderNumber}`, html: shell(isWholesale ? 'Wholesale payment received' : 'Payment received', isWholesale ? 'Your wholesale order is confirmed.' : 'Your order is confirmed.', body), text: `Your SHOP SEY ${isWholesale ? 'wholesale ' : ''}order ${order.orderNumber} is confirmed. Amount paid: ${money(order.amountPaid)}.` };
}
export function adminOrderEmail(order) {
  const isWholesale = order.orderType === 'wholesale';
  const body = `${p(`A new paid ${isWholesale ? 'wholesale ' : ''}order has been received.`)}${isWholesale ? p('<strong>Wholesale order</strong> · Please check the supply arrangement and minimum quantities on each line.') : ''}<h2 style="font-size:20px;color:#6f1d32">${escapeHtml(order.orderNumber)}</h2>${p(`<strong>${escapeHtml(order.customer?.firstName)} ${escapeHtml(order.customer?.lastName)}</strong><br>${escapeHtml(order.customer?.email)}<br>${escapeHtml(order.customer?.phone)}<br>Ghana · ${escapeHtml(order.customer?.city || '')} · ${escapeHtml(order.customer?.region || '')} · ${escapeHtml(order.customer?.address || '')}`)}<table width="100%" cellpadding="0" cellspacing="0">${orderRows(order)}</table>${p(`<strong>Subtotal:</strong> ${money(order.subtotal)}<br>${Number(order.deliveryFee || 0) > 0 ? `<strong>Bus delivery:</strong> ${money(order.deliveryFee)}<br>` : ''}${Number(order.processingFee || 0) > 0 ? `<strong>Processing fee:</strong> ${money(order.processingFee)}<br>` : ''}<strong>Paid:</strong> ${money(order.amountPaid)}<br><strong>Delivery:</strong> ${escapeHtml(order.customer?.deliveryMethod || 'Not chosen')}<br><strong>Social contact:</strong> ${escapeHtml(order.customer?.socialPlatform || 'Not provided')} ${escapeHtml(order.customer?.socialHandle || '')}`)}`;
  return { subject: `New SHOP SEY ${isWholesale ? 'wholesale ' : ''}order · ${order.orderNumber}`, html: shell(isWholesale ? 'New wholesale order' : 'New paid order', isWholesale ? 'A wholesale customer has placed an order.' : 'A customer has placed an order.', body), text: `${isWholesale ? 'WHOLESALE · ' : ''}${order.orderNumber} · ${order.customer?.firstName} ${order.customer?.lastName} · ${money(order.amountPaid)}` };
}
export function contactCustomerEmail(message) {
  const body = `${p(`Hello ${escapeHtml(message.name)}, thank you for contacting SHOP SEY. We have received your message and will get back to you as soon as we can.`)}<div style="background:#f8f5f2;padding:16px">${p(`<strong>Subject:</strong> ${escapeHtml(message.subject)}`)}${p(escapeHtml(message.message).replace(/\n/g,'<br>'))}</div>`;
  return { subject: 'We received your message · SHOP SEY', html: shell('Message received', 'Thanks for getting in touch.', body), text: `We received your message: ${message.subject}.` };
}
export function contactAdminEmail(message) {
  const body = `${p(`A new website enquiry was received.`)}${p(`<strong>${escapeHtml(message.name)}</strong><br>${escapeHtml(message.email)}<br>${escapeHtml(message.phone || 'No phone number')}<br>Order: ${escapeHtml(message.orderNumber || 'Not provided')}`)}${p(`<strong>${escapeHtml(message.subject)}</strong><br>${escapeHtml(message.message).replace(/\n/g,'<br>')}`)}`;
  return { subject: `Website enquiry · ${message.subject}`, html: shell('New customer message', 'A customer has written to SHOP SEY.', body), text: `${message.name} (${message.email}): ${message.message}` };
}
export function orderStatusEmail(order, status, note = '') {
  const location = order.currentLocation ? p(`<strong>Current location:</strong> ${escapeHtml(order.currentLocation)}`) : '';
  const eta = order.estimatedDeliveryFrom || order.estimatedDeliveryTo
    ? p(`<strong>Estimated arrival:</strong> ${escapeHtml(order.estimatedDeliveryFrom || 'To be confirmed')}${order.estimatedDeliveryTo && order.estimatedDeliveryTo !== order.estimatedDeliveryFrom ? ` to ${escapeHtml(order.estimatedDeliveryTo)}` : ''}`)
    : p('The estimated arrival date will be shared as soon as it is confirmed.');
  const trackingUrl = `${(process.env.SITE_URL || process.env.URL || '').replace(/\/$/, '')}/track-order.html`;
  const body = `${p(`Hello ${escapeHtml(order.customer?.firstName || 'there')}, there is a new update on your SHOP SEY order.`)}<div style="background:#f8f5f2;padding:17px 18px;margin:20px 0"><div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#8a7c72">${escapeHtml(order.orderNumber)}</div><div style="font-size:22px;font-weight:bold;color:#6f1d32;margin-top:6px">${escapeHtml(status)}</div></div>${location}${eta}${note ? p(escapeHtml(note)) : ''}${trackingUrl ? p(`<a href="${escapeHtml(trackingUrl)}" style="display:inline-block;background:#6f1d32;color:#fff;padding:12px 18px;text-decoration:none">Track your order</a>`) : ''}${p('For any questions about delivery, contact us on WhatsApp at 024 900 1690.')}`;
  const text = `${order.orderNumber}: ${status}. ${order.currentLocation ? `Current location: ${order.currentLocation}. ` : ''}${order.estimatedDeliveryFrom ? `Estimated arrival: ${order.estimatedDeliveryFrom}${order.estimatedDeliveryTo ? ` to ${order.estimatedDeliveryTo}` : ''}. ` : ''}${note}`;
  return { subject: `Your SHOP SEY order update · ${order.orderNumber}`, html: shell('Order update', 'Your order status has changed.', body), text };
}


export function customerSignupCodeEmail({ firstName, code }) {
  const body = `${p(`Hello ${escapeHtml(firstName || 'there')}, use the code below to verify your email address and finish creating your SHOP SEY account.`)}<div style="margin:26px 0;padding:22px 18px;background:#f8f5f2;text-align:center"><div style="font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#877a72">Your verification code</div><div style="font-family:Arial,sans-serif;font-size:34px;letter-spacing:9px;font-weight:bold;color:#6f1d32;margin-top:10px">${escapeHtml(code)}</div></div>${p('This code expires in 10 minutes. If you did not request a SHOP SEY account, you can ignore this email.')}`;
  return { subject: `${code} is your SHOP SEY verification code`, html: shell('Email verification', 'Verify your email address.', body), text: `Your SHOP SEY verification code is ${code}. It expires in 10 minutes.` };
}

export function accountWelcomeEmail(customer) {
  const body = `${p(`Hello ${escapeHtml(customer.firstName || 'there')}, your SHOP SEY account is ready. You can now sign in to view orders placed while using this email address.`)}${p('Guest checkout is always available too. For guest purchases, use the order number and checkout email on the tracking page.')}`;
  return { subject: 'Welcome to SHOP SEY', html: shell('Your account is ready', 'Welcome to SHOP SEY.', body), text: 'Your SHOP SEY account is ready. Sign in to see orders placed with this account.' };
}

export function newsletterWelcomeEmail(email) {
  const body = `${p('Thank you for signing up to hear from SHOP SEY. We will send occasional notes about new arrivals, restocks and special offers.')}${p('In the meantime, take a look through the latest collection.')}`;
  return { subject: 'Welcome to SHOP SEY', html: shell('A note from SHOP SEY', 'You are on the list.', body), text: `You are subscribed to SHOP SEY updates at ${email}.` };
}
export function paymentFailedEmail(pending) {
  const body = `${p(`Hello ${escapeHtml(pending.customer?.firstName || 'there')}, the payment for your attempted SHOP SEY order was not completed.`)}${p('Your shopping bag has not been cleared. You can return to the shop and try again. If you believe this is an error, contact us on WhatsApp.')}`;
  return { subject: 'Payment was not completed · SHOP SEY', html: shell('Payment update', 'Your payment was not completed.', body), text: 'Your payment was not completed. Please try again.' };
}
export function lowStockEmail(product) {
  const quantity = Number(product.wholesale ? product.stock : product.stock || 0);
  const channel = product.wholesale ? 'wholesale' : 'retail';
  const body = `${p(`The ${channel} stock level for <strong>${escapeHtml(product.name)}</strong> is now ${quantity}.`)}${p(`Review the ${channel} stock in the SHOP SEY admin dashboard.`)}`;
  return { subject: `Low ${channel} stock alert · ${product.name}`, html: shell('Inventory alert', product.wholesale ? 'Wholesale stock is running low.' : 'A product is running low.', body), text: `${product.name} has ${quantity} ${channel} units left.` };
}
export function refundEmail(order, amount) {
  const body = `${p(`A refund has been recorded for order ${escapeHtml(order.orderNumber)}.`)}${p(`Refund amount: <strong>${money(amount)}</strong>. Please allow the processing time shown by your payment provider for the funds to return.`)}`;
  return { subject: `Refund update · ${order.orderNumber}`, html: shell('Refund update', 'A refund has been processed.', body), text: `Refund of ${money(amount)} processed for ${order.orderNumber}.` };
}

export function refundFailedEmail(order, reason = '') {
  const body = `${p(`Hello ${escapeHtml(order.customer?.firstName || 'there')}, the payment provider could not complete the refund for your SHOP SEY order ${escapeHtml(order.orderNumber)} yet.`)}${reason ? p(`Update from the payment provider: ${escapeHtml(reason)}`) : ''}${p('Our team has been notified and will review the refund status. Please contact SHOP SEY on WhatsApp if you need an update.')}`;
  return { subject: `Refund update · ${order.orderNumber}`, html: shell('Refund update', 'Your refund needs attention.', body), text: `The refund for ${order.orderNumber} could not be completed yet. SHOP SEY has been notified.` };
}

export function adminCampaignEmail({subject,message}) {
  const safeMessage=escapeHtml(message).replace(/\n/g,'<br>');
  const body=`${p('A message from SHOP SEY.') }<div style="background:#f8f5f2;padding:20px 22px;margin:22px 0;font-size:14px;line-height:1.8;color:#514740">${safeMessage}</div>${p('Thank you for being part of SHOP SEY.')}`;
  return {subject,html:shell('A note from SHOP SEY',escapeHtml(subject),body),text:`${subject}\n\n${message}\n\nSHOP SEY`};
}
export function reviewReceivedEmail({name,productName,orderNumber,stars}) {
  const body=`${p(`Hello ${escapeHtml(name)}, thank you for sharing your thoughts about ${escapeHtml(productName)}.`)}${p(`Your purchase has been verified and your review is waiting for approval. Rating: ${Number(stars)} out of 5 stars.`)}${p(`Order number: <strong>${escapeHtml(orderNumber)}</strong>.`)}`;
  return {subject:'We received your SHOP SEY review',html:shell('Customer review', 'Thank you for your feedback.', body),text:`Thank you ${name}. Your review for ${productName} has been received and is awaiting approval.`};
}

export function yangoReadyEmail(order) {
  const body = `${p(`Hello ${escapeHtml(order.customer?.firstName || 'there')}, your SHOP SEY order ${escapeHtml(order.orderNumber || '')} has been packed and is ready for collection by Yango.`)}${p('<strong>You may request your Yango ride after 24 hours from when your order was placed, between 12:00pm and 6:00pm only.</strong> Please arrange and pay for the ride directly in the Yango app. Use your checkout delivery address as the collection/delivery details and contact SHOP SEY if you need help.')}${p('Thank you for shopping with SHOP SEY.')}`;
  return { subject: `Your SHOP SEY order is ready for Yango · ${order.orderNumber}`, html: shell('Yango collection', 'Your order is packed and ready', body), text: `Your order ${order.orderNumber} is packed. Request your Yango ride after 24 hours from order placement, between 12pm and 6pm only. Pay the fare directly in Yango.` };
}
