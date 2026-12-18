# SHOP SEY customer account and stock fixes

## What changed
- Customer authentication now uses a separate named Firebase Auth app (`shopsey-customer-auth`). The admin dashboard continues using the default Firebase Auth app.
- Customer sign-up sends a six-digit code through the configured Resend sender. The code expires after 10 minutes and is limited to five incorrect attempts. Codes are stored as keyed hashes in Firestore.
- The customer user is created by the Netlify Firebase Admin SDK only after the code is verified. The account is created with `emailVerified: true`.
- Customer endpoints reject UIDs present in the `admins` collection, so an admin session cannot be treated as a customer session.
- Checkout profile autofill and order association use only the customer Auth session.
- The homepage account invitation checks the customer Auth session and is shown once per browser to visitors who are not signed into a customer account. Its one-time browser key was versioned so the updated invitation can appear once after deployment.
- Public and admin product records normalize availability labels, explicit `outOfStock` / `stockStatus` fields and colour/size variant quantities consistently. The catalogue cache key was versioned and shortened to 15 seconds. Admin product saves invalidate the current browser's catalogue cache.

- The account page attaches sign-in and create-account handlers immediately instead of waiting for customer profile sync. Customer profile sync has a bounded 12-second request timeout and cannot block the auth controls.
- Customer cart and wishlist data are isolated by customer UID on shared devices; signing out clears that customer's local shopping data before a different user signs in.

## Required Netlify environment variables
The new code uses the existing `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `RESEND_API_KEY` and `SHOPSEY_FROM_EMAIL` values. No new environment variable is mandatory.

Optional but recommended: set `CUSTOMER_SIGNUP_CODE_SECRET` to a newly generated, long random value in Netlify. If it is not set, the code uses the private Firebase service-account key as its HMAC secret. Never expose either value in browser code.

## Deploy
1. Copy the included files into the project root, preserving `netlify/functions` and `netlify/lib` folders.
2. Push to GitHub and let Netlify deploy.
3. No Firebase console configuration is needed beyond the existing Firebase Authentication email/password provider and existing Resend sender configuration. The included Firestore rule explicitly denies browser access to the verification-code collection; the existing catch-all deny already provides that protection.

## Test plan
1. While signed into the admin dashboard on the same browser, open `https://shopsey.co/account.html`. It should still show the customer sign-in screen, not the admin account.
2. Try creating a customer account using the admin email. It should be rejected as an admin address.
3. Create an account with a different email. Confirm a six-digit code arrives, enter it and confirm the customer dashboard appears.
4. Sign out of the customer account. Sign into the admin dashboard again and confirm the admin dashboard still uses its own session.
5. Sign into the customer account and confirm order history, saved cart, wishlist and saved addresses load. Refresh the account page during loading and confirm the Sign in / Create account controls still respond.
6. Sign out of customer A, sign into customer B on the same browser and confirm customer A's saved cart and wishlist do not appear in customer B's account.
7. Mark a ready-stock product out of stock in admin. Save it, open the storefront in a fresh tab and confirm both the card and product page show sold out with Add to Cart disabled.
8. Add stock back in admin, save and confirm the item becomes available again.

The code can be syntax-checked locally, but live Resend delivery, Firebase Auth and stock behaviour must be verified against your deployed project.
