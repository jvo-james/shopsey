# SHOP SEY integrations — setup guide

This is a targeted patch built on the last approved SHOP SEY storefront. Existing customer-facing homepage, shop, product and delivery styling is preserved. The added admin and contact pages have separate stylesheets and do not restyle the storefront.

## What is added

- `contact.html`: contact form that saves messages to Firestore and sends acknowledgement and admin notification emails.
- `admin.html`: password-protected dashboard for analytics, order drawer, bulk order status changes, transactions, product/inventory management, Cloudinary image uploads, discounts, delivery settings, customer records, messages and newsletter subscribers.
- `confirmation.html`: verifies the payment server-side before showing the receipt.
- `tracking.js`: track orders using the `SEY-0000001` order number and the checkout email.
- Firebase customer sign-in, account creation, password reset and private order history.
- Netlify functions for Paystack initialization, verification and webhooks, Cloudinary signing, Resend email events, newsletter, contact messages, delivery settings and order lookup.

## Firebase

1. Create a Firebase project and add a Web App. Enable Email/Password authentication and create a Firestore database.
2. Publish `firestore.rules`.
3. Create the administrator in Firebase Authentication, then create `admins/{UID}` in Firestore with `role: admin` and `active: true`.
4. Create a Firebase service account and add its Project ID, client email and private key to Netlify as shown below.
5. The first admin sign-in seeds the sample `products.js` catalogue only when the Firestore `products` collection is empty. Replace all sample product data before launch.

## Netlify environment variables

Add these in Site configuration → Environment variables and redeploy. Do not put secrets in browser JavaScript.

| Variable | Value |
|---|---|
| `FIREBASE_PROJECT_ID` | Firebase project ID |
| `FIREBASE_CLIENT_EMAIL` | Service account client email |
| `FIREBASE_PRIVATE_KEY` | Full service account private key |
| `FIREBASE_API_KEY` | Firebase Web App API key |
| `FIREBASE_AUTH_DOMAIN` | Firebase auth domain |
| `FIREBASE_STORAGE_BUCKET` | Firebase storage bucket |
| `FIREBASE_MESSAGING_SENDER_ID` | Firebase sender ID |
| `FIREBASE_APP_ID` | Firebase app ID |
| `PAYSTACK_SECRET_KEY` | Paystack secret key |
| `PAYSTACK_WEBHOOK_SECRET` | Optional timestamped webhook signing secret, only if one is provided to your integration |
| `PROCESSING_FEE_RATE` | `0.0295` (default) |
| `SITE_URL` | Canonical public HTTPS URL |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `RESEND_API_KEY` | Resend API key |
| `SHOPSEY_FROM_EMAIL` | Verified sender, e.g. `SHOP SEY <orders@yourdomain.com>` |
| `SHOPSEY_REPLY_TO` | Optional reply-to address |
| `SHOPSEY_ADMIN_EMAIL` | Store admin notification email |

Never add `FIREBASE_PRIVATE_KEY`, `PAYSTACK_SECRET_KEY`, `CLOUDINARY_API_SECRET` or `RESEND_API_KEY` to frontend files.

## Paystack

1. Add the Paystack secret key to Netlify. Checkout calls `create-payment`; the server recalculates prices, discounts and the processing fee from Firestore.
2. Set the Paystack webhook URL to `https://YOUR-DOMAIN/.netlify/functions/paystack-webhook`.
3. Enable `charge.success`, `charge.failed` and the refund events available on your Paystack account. Standard Paystack `x-paystack-signature` verification uses `PAYSTACK_SECRET_KEY`; set `PAYSTACK_WEBHOOK_SECRET` only if your account or webhook proxy supplies a separate timestamped signing secret.
4. The callback goes to `confirmation.html`. That page calls the server verification endpoint; only verified payments create a sequential order such as `SEY-0000001`.
5. Test with Paystack test keys before switching to live keys.

The Paystack secret key is server-side only. A browser redirect alone cannot mark an order as paid.

## Cloudinary

Add the Cloudinary cloud name, API key and API secret to Netlify. Admin product image uploads request a short-lived signature from the server and then upload directly to Cloudinary. The API secret is not sent to the browser. Product video URLs can be stored in the product form; direct video-file upload is not part of this patch.

## Resend email templates

Verify a sending domain in Resend and set `RESEND_API_KEY`, `SHOPSEY_FROM_EMAIL`, optional `SHOPSEY_REPLY_TO` and `SHOPSEY_ADMIN_EMAIL`. Templates are included for customer/admin paid-order emails, customer/admin contact-form emails, customer order-status updates, newsletter welcome, account welcome, failed payment, refund updates and low-stock alerts.

## Delivery policy

All item prices exclude delivery. Full payment is required for ready stock, custom-made items and China orders. Delivery methods are Dispatch, outside-Accra delivery companies and bus delivery. Yango or another method is arranged through WhatsApp. Admin delivery fees and dispatch details are displayed on the public delivery page, but this patch does not automatically charge delivery: the actual fee depends on the customer's destination and must be confirmed before collection.

Custom-made estimates are 5–7 working days. China orders are estimated at 4–6 weeks after shipment.

## Before launch

- Add Netlify environment variables and redeploy.
- Publish Firestore rules.
- Create the Firebase admin account and matching `admins/{UID}` record.
- Sign in to `/admin.html`, check the sample catalogue and replace every sample product, price, image and stock count.
- Set dispatch days and delivery fees in Admin → Delivery & store.
- Configure Paystack webhook and test paid, failed and refunded transactions.
- Test Cloudinary image upload and all Resend email types.
- Test contact form, newsletter, account registration, order tracking and a full mobile checkout.

This patch supplies the code and templates. It cannot connect to merchant accounts or accept live payments until those external accounts and keys are configured.
