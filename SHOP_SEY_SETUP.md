# SHOP SEY integrations — setup guide

This is a targeted patch built on the last approved SHOP SEY storefront. Existing customer-facing homepage, shop, product and delivery styling is preserved. The added admin and contact pages have separate stylesheets and do not restyle the storefront.

## What is added

- `contact.html`: contact form that saves messages to Firestore and sends acknowledgement and admin notification emails.
- `admin.html`: password-protected dashboard for analytics, order drawer, bulk order status changes, transactions, product/inventory management, Cloudflare R2 image uploads, discounts, delivery settings, customer records, messages and newsletter subscribers.
- `confirmation.html`: verifies the payment server-side before showing the receipt.
- `tracking.js`: track orders using the `SEY-0000001` order number and the checkout email.
- Firebase customer sign-in, account creation, password reset and private order history.
- Netlify functions for Paystack initialization, verification and webhooks, Cloudflare R2 upload signing, Resend email events, newsletter, contact messages, delivery settings and order lookup.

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
| `SITE_URL` | Canonical public HTTPS URL |
| `R2_ENDPOINT` | S3 endpoint shown by Cloudflare, e.g. `https://ACCOUNT_ID.r2.cloudflarestorage.com` |
| `R2_ACCESS_KEY_ID` | R2 S3 Access Key ID |
| `R2_SECRET_ACCESS_KEY` | R2 S3 Secret Access Key |
| `R2_BUCKET_NAME` | `shopsey-products` |
| `R2_PUBLIC_BASE_URL` | Public bucket URL or production custom image domain, with no trailing slash |
| `RESEND_API_KEY` | Resend API key |
| `SHOPSEY_FROM_EMAIL` | Verified sender, e.g. `SHOP SEY <orders@yourdomain.com>` |
| `SHOPSEY_REPLY_TO` | Optional reply-to address |
| `SHOPSEY_ADMIN_EMAIL` | Store admin notification email |

Never add `FIREBASE_PRIVATE_KEY`, `PAYSTACK_SECRET_KEY`, `R2_SECRET_ACCESS_KEY` or `RESEND_API_KEY` to frontend files.

## Paystack

1. Add the Paystack secret key to Netlify. Checkout calls `create-payment`; the server recalculates product prices and discounts from Firestore. Delivery is confirmed separately and is not added to the product subtotal.
2. Set the Paystack webhook URL to `https://YOUR-DOMAIN/.netlify/functions/paystack-webhook`.
3. Enable `charge.success`, `charge.failed` and the refund events available on your Paystack account. Standard Paystack `x-paystack-signature` verification uses `PAYSTACK_SECRET_KEY`; set `PAYSTACK_WEBHOOK_SECRET` only if your account or webhook proxy supplies a separate timestamped signing secret.
4. The callback goes to `confirmation.html`. That page calls the server verification endpoint; only verified payments create a sequential order such as `SEY-0000001`.
5. Test with Paystack test keys before switching to live keys.

The Paystack secret key is server-side only. A browser redirect alone cannot mark an order as paid.

## Cloudflare R2 image storage

1. Create an R2 Standard bucket named `shopsey-products`.
2. Create an Account API token with Object Read & Write access restricted to this bucket. For the S3-compatible upload flow, use the **Access Key ID**, **Secret Access Key** and **S3 API endpoint**. The separate Cloudflare API token value is not used by this S3 upload integration.
3. Add `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` and `R2_PUBLIC_BASE_URL` to Netlify. Do not put the Access Key ID or Secret Access Key in browser code.
4. Enable public access for object reads using either the R2 development URL for testing or, preferably, a custom domain for production. Do not enable public writes.
5. Configure bucket CORS in Bucket → Settings → CORS Policy. Use the dashboard-format JSON array in `R2_CORS_POLICY.json`, replacing both example origins with your actual Netlify site and custom website origins. It permits `PUT`, `GET` and `HEAD`, allows the `Content-Type` request header and exposes `ETag`. Add your Netlify deploy-preview origin if you use preview deployments.
6. Redeploy the Netlify site. The admin dashboard requests a short-lived presigned PUT URL from a protected Netlify Function, then uploads the image directly from the browser to R2. Credentials remain server-side. Uploads are limited to 12 MB per image and supported image formats are JPG, PNG, WebP, AVIF and GIF.
7. Product image URLs are stored in Firestore. Removing a URL from a product removes it from the product record; the object remains in R2 until separately deleted, avoiding accidental deletion if an image is reused by another product.

For production, use a custom domain connected directly to the R2 bucket. Cloudflare's `r2.dev` URL is intended for development and is rate-limited. Product video URLs can still be stored in the product form; direct video-file upload is not part of this patch.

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
- Test Cloudflare R2 image upload and all Resend email types.
- Test contact form, newsletter, account registration, order tracking and a full mobile checkout.

This patch supplies the code and templates. It cannot connect to merchant accounts or accept live payments until those external accounts and keys are configured.


## Latest storefront/admin additions

- Product details wait for the Firebase catalogue-ready signal before resolving the URL product ID. This prevents the local sample catalogue from flashing over a newly added Firebase product.
- Admin authorization is separated from dashboard data loading. Once the Firebase `admins/{uid}` record is verified, the sign-in screen is hidden and a transient collection error will not send the administrator back to login.
- Product variants are maintained by colour and size. Successful Paystack verification consumes the exact reserved colour/size quantities; abandoned or failed payments release reservations.
- R2 images are uploaded through signed URLs. Image deletion is handled by the authenticated `r2-delete-object` function.
- Customer reviews are accepted only when the submitted order number is paid, the checkout email matches and the order contains that product. Reviews remain pending until an administrator publishes them. Review acknowledgement emails go only to the customer.
- Admin email campaigns can target selected message senders, selected subscribers, all subscribed customers or manually entered addresses. Configure `RESEND_API_KEY` and `SHOPSEY_FROM_EMAIL` in Netlify.
- `images.js` is the central registry for the site's static campaign, category and sample catalogue image paths. Dynamic R2 product images remain stored in Firebase product records.

After overlaying this patch, publish the included `firestore.rules` in Firebase Console if you have not already done so. Deploy the new Netlify functions with the site. Run `npm run check:functions` before deployment.
