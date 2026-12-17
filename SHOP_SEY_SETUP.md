# SHOP SEY — launch and service setup

This patch connects the storefront to Firebase, Paystack, Cloudinary and Resend using Netlify Functions. The services will not process live orders until the values below are added to the Netlify site and the Firebase admin account has been created.

## Included in this patch

- `contact.html`, `contact.css`, `contact.js`: contact page and contact form.
- `admin.html`, `admin.css`, `admin.js`: password-protected store dashboard.
- `catalog-loader.js`: loads active catalogue items from Firestore on the storefront.
- `tracking.js`: order lookup using the SHOP SEY order number and customer email. The lookup endpoint also limits repeated attempts to reduce order-number guessing.
- `checkout.js`, `checkout.html`: server-created Paystack checkout session. Amounts are recalculated from Firestore, including discounts and the processing fee.
- `confirmation.html`, `confirmation.css`, `confirmation.js`: verifies the payment with the server and prints a receipt.
- `netlify/functions/`: payment creation and verification, Paystack webhook, expired-payment reservation cleanup, admin order updates, customer order history and registration, contact form, newsletter, order lookup, public delivery settings, Cloudinary signatures and email templates.
- `firestore.rules`: public storefront reads only active products and active discount codes. Admin-only collections are protected.
- `netlify.toml`, `package.json`, `.env.example`: Netlify function configuration and required variables.

## 1. Create the Firebase project

1. Create a Firebase project and add a Web App in Project Settings.
2. Copy the Web App configuration values into the Netlify variables listed below. The Firebase Web App config is intended to be visible in the browser; Firestore rules protect the data.
3. In Firebase Authentication, enable **Email/Password** sign-in and add the live Netlify domain (and any custom domain) to **Authorized domains**.
4. Create a Cloud Firestore database.
5. Publish the included `firestore.rules` to Firestore Rules.
6. In Firebase Authentication, create the person who will manage the store. Copy that user's UID.
7. In Firestore, create a collection named `admins` and a document whose document ID is that exact UID. Add fields:
   - `role`: `admin` (string)
   - `active`: `true` (boolean)
   - `email`: the administrator's email (string)

Only users with a matching active document in `admins` with `role: admin` can use the dashboard or admin functions. Do not add customers to this collection. Customers use Firebase Email/Password accounts on the My Account page; guest checkout remains available.

The first successful admin sign-in seeds the sample `products.js` catalogue into Firestore if the `products` collection is empty. It also creates the sample `SEY10` discount. Replace sample product prices, descriptions, images and stock with the real SHOP SEY catalogue before launch.

## 2. Add Netlify environment variables

In Netlify, open **Site configuration → Environment variables**. Add the values below. Set them for the Functions runtime and then redeploy the site. Do not put server secrets in `config.js`, HTML or JavaScript files.

| Variable | What to enter |
|---|---|
| `FIREBASE_PROJECT_ID` | Firebase project ID |
| `FIREBASE_CLIENT_EMAIL` | Service account client email from a Firebase service account JSON |
| `FIREBASE_PRIVATE_KEY` | Service account private key. Keep the full key including `BEGIN PRIVATE KEY` and `END PRIVATE KEY`; Netlify can store the line breaks or literal `\n` characters. |
| `FIREBASE_API_KEY` | Firebase Web App API key |
| `FIREBASE_AUTH_DOMAIN` | Firebase Web App auth domain |
| `FIREBASE_STORAGE_BUCKET` | Firebase Web App storage bucket |
| `FIREBASE_MESSAGING_SENDER_ID` | Firebase Web App messaging sender ID |
| `FIREBASE_APP_ID` | Firebase Web App app ID |
| `PAYSTACK_SECRET_KEY` | Paystack secret key, test key first then live key |
| `PAYSTACK_WEBHOOK_SECRET` | Paystack webhook signing secret beginning `whsec_` |
| `PROCESSING_FEE_RATE` | `0.0295` (default is 2.95%) |
| `SITE_URL` | The full public site URL, for example `https://shopsey.com` |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `RESEND_API_KEY` | Resend API key |
| `SHOPSEY_FROM_EMAIL` | Verified sender, e.g. `SHOP SEY <orders@yourdomain.com>` |
| `SHOPSEY_REPLY_TO` | Optional customer support email |
| `SHOPSEY_ADMIN_EMAIL` | Email address that receives new order, contact and stock alerts |

`FIREBASE_PRIVATE_KEY`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `CLOUDINARY_API_SECRET` and `RESEND_API_KEY` must remain server-side in Netlify. Never commit a real `.env` file to the repository.

## 3. Paystack setup

1. Start with Paystack test keys and use a test-mode account.
2. Add `PAYSTACK_SECRET_KEY` to Netlify. The storefront does not need a public key because payment initialization happens on the server and the customer is redirected to Paystack's hosted payment page.
3. In Paystack Dashboard, configure the webhook URL as:
   `https://YOUR-DOMAIN/.netlify/functions/paystack-webhook`
4. Subscribe to `charge.success`, `charge.failed`, `refund.pending`, `refund.processing`, `refund.processed` and `refund.failed` events. The function acknowledges valid webhooks quickly and continues processing in Netlify background execution when available.
5. Create a webhook signing secret in Paystack's Developers / API configuration area and save it as `PAYSTACK_WEBHOOK_SECRET` in Netlify. The webhook handler checks Paystack's timestamped `Paystack-Signature` format and supports the legacy `x-paystack-signature` while your account still sends it.
6. Set `SITE_URL` to your canonical public HTTPS domain and redeploy.
7. Make a test purchase and confirm that a sequential reference such as `SEY-0000001` is issued only after successful Paystack verification. Confirm that the customer receives an email and the transaction appears in the admin dashboard.
8. When testing is complete, switch the Netlify Paystack key and webhook signing secret to live-mode values. Redeploy and run a low-value live transaction before announcing launch.

The Paystack secret key is used only in Netlify Functions. Amounts are recalculated from the current Firestore catalogue so a browser cannot alter a product price before paying.

## 4. Cloudinary image setup

1. Create a Cloudinary account and copy the cloud name, API key and API secret.
2. Add those three values to Netlify and redeploy.
3. Sign in to the SHOP SEY admin dashboard. In Products & stock, choose Add product or Manage product, select image files and save. The browser requests a short-lived signature from Netlify and uploads the files directly to Cloudinary.
4. The resulting secure image URLs are saved in the product document in Firestore. The API secret is never sent to the browser.

Product video URLs can also be saved in the product form. For hosted video uploads, configure a Cloudinary video upload workflow separately; this patch's file picker is for product images.

## 5. Resend email setup

1. Create a Resend account and verify the domain you want to send mail from.
2. Add the Resend API key to Netlify.
3. Set `SHOPSEY_FROM_EMAIL` to an address on that verified domain. Set `SHOPSEY_REPLY_TO` if support replies should go elsewhere.
4. Set `SHOPSEY_ADMIN_EMAIL` to the address that should receive order and contact notifications.
5. Redeploy and test each form and order event.

Email templates included:
- customer account welcome email;
- paid order confirmation for the customer;
- new paid order notice for the SHOP SEY admin;
- contact form receipt for the customer;
- new website message for the SHOP SEY admin;
- order status update for the customer only;
- newsletter welcome for the customer only;
- failed payment notice for the customer;
- refund update for the customer, plus a refund-needs-attention notice;
- low-stock alert for the admin.

Email events are recorded in Firestore to reduce duplicate sends when Paystack retries a webhook. Email sending uses a transactional event claim so concurrent retries do not normally send the same message twice. Payment stock and discount usage are temporarily reserved while a Paystack checkout is open; failed or expired attempts release those reservations. A scheduled Netlify function checks expired payment sessions hourly. Netlify runs scheduled functions on published deploys, so test the cleanup from the Netlify Functions page after deployment.

## 6. Admin dashboard

Open `/admin.html` after the Firebase values and administrator record are ready. Sign in with the Firebase Authentication email and password for the user you added to the `admins` collection.

The My Account page supports customer registration, sign-in, password reset and a private order history. Orders placed while signed in are linked to the Firebase customer UID. Guest orders can still be tracked using the order number and checkout email.

The dashboard includes:
- overview of verified sales, orders, catalogue size, low stock and order status;
- orders in payment-confirmation sequence (`SEY-0000001`, `SEY-0000002`, and so on), country/location, customer and item details, drawer view, status changes and bulk status updates;
- Paystack transactions including successful and failed payment events received by the site;
- product creation, editing, hiding/restoring, stock levels, availability, photos, sizes, colours, category and featured/bestseller settings;
- customer list combining registered customer accounts and people who have placed completed orders;
- discount creation, activation, pausing and deletion;
- delivery fees, dispatch days and customer-facing delivery/exchange notes;
- website messages and newsletter subscribers;
- CSV exports for orders, transactions and subscribers.

Product availability uses `ready` (readily available), `handmade` (custom made) and `china` (China order). The six shop categories are Tops, Dresses, Pants, Shoes, Bags and Essentials.

## 7. Delivery fees and order policy

The delivery settings page stores the fees for Dispatch, outside-Accra delivery company and bus delivery, plus the dispatch days and customer information text. The public delivery page and checkout summary read the public-safe delivery settings from the `public-delivery-info` function. The site keeps delivery separate from the Paystack product total because the actual cost depends on the customer's location and selected arrangement. Staff should confirm that delivery amount with the customer and collect it using the business's agreed process. This patch does not invent or automatically charge a delivery fee.

All product prices exclude delivery. Full payment is required for readily available items, custom-made items and China orders. Custom-made estimates display a calendar range based on 5–7 weekdays from the order date. China-order estimates display 4–6 weeks as a planning window; the confirmed ship-out date can change that estimate.

## 8. Deploy checklist

- [ ] Add all required Netlify environment variables and redeploy.
- [ ] Publish Firestore rules.
- [ ] Create Firebase Email/Password admin user and matching `admins/{uid}` document.
- [ ] Sign in to `/admin.html` and confirm sample catalogue seeding works.
- [ ] Replace sample product details, images, stock and prices.
- [ ] Add actual dispatch days and delivery fees in Delivery & store.
- [ ] Confirm the exchange policy and customer-facing delivery wording.
- [ ] Set Paystack webhook and test successful, failed and refunded flows.
- [ ] Upload a product image from the admin dashboard and confirm Cloudinary URL saves.
- [ ] Submit the contact form and newsletter form and confirm Resend emails.
- [ ] Test order tracking using order number and the customer's checkout email.
- [ ] Test the complete checkout on a phone and desktop before going live.

## Important

This patch contains the integration code and templates, not the merchant's account credentials or Firebase project. It cannot accept live payments or send live emails until the accounts are created and their keys are entered in Netlify. Shipping costs are stored in admin settings but are not charged through Paystack until SHOP SEY provides a destination-based shipping calculation and process.
