# SHOP SEY logo, video upload and catalogue performance patch

This is a targeted patch based on the deployment repository supplied in this conversation. It does not replace the repository or any existing images.

## Included changes

- Adds `images/shopsey-logo.webp` from the supplied SHOP SEY artwork.
- Adds a square favicon (`images/shopsey-favicon.png` and `.ico`) and a 1200×630 social preview (`images/shopsey-social.jpg`).
- Adds favicon metadata to all pages and Open Graph/Twitter metadata to customer-facing pages. No logo has been placed visibly in the page body.
- Removes the checkout summary stamp that said “Thank you for shopping with SHOP SEY”.
- Adds multiple product video uploads to the existing admin product editor. MP4, WebM and MOV are accepted up to 100 MB each. Videos upload directly to the existing R2 bucket under `products/videos/`.
- Saves video metadata and R2 object keys to the Firestore product document. The product gallery shows all videos after the colour-specific product images.
- Removing a saved video from the editor also removes its R2 object after the product save succeeds.
- Makes the shop and homepage wait for the resolved catalogue, preventing local sample products from flashing before Firebase products load.
- Adds a three-minute browser cache for the public product catalogue. Product saves and visibility changes in the admin invalidate the cache on that browser.
- Product pages resolve from the already-loaded catalogue instead of issuing a second Firestore document read per product page.
- Checkout hydrates the cart only after the catalogue is ready, so new Firebase products are not discarded as unknown local products.
- Admin refreshes reload only the collections changed by the action. The explicit Refresh button still requests fresh data.

## One required site-specific value for social previews

The repository did not contain SHOP SEY's public Netlify domain or custom domain. The Open Graph and Twitter image tags therefore contain this placeholder:

`https://YOUR-SHOPSEY-DOMAIN/images/shopsey-social.jpg`

Before deploying, replace `YOUR-SHOPSEY-DOMAIN` in the `<head>` metadata of the customer-facing HTML files with the real host only, for example `shopsey-example.netlify.app` (no `https://` in place of the placeholder). The resulting image URL must be publicly accessible over HTTPS. The favicon paths are relative and need no change.

## Cloudflare R2 setup

The existing `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, and `R2_PUBLIC_BASE_URL` environment variables are reused. No new environment variables are required.

The existing bucket CORS policy already allows `PUT` and the `Content-Type` header used by image uploads. Video uploads use the same request pattern, so no extra CORS header is required. Ensure that the Netlify deployment includes the updated `netlify/functions/r2-upload-url.mjs`.

## Firebase usage notes

The public catalogue cache avoids a full products collection read on every page navigation from the same browser while the cache is fresh. It refreshes after three minutes and is invalidated in the admin browser after product creation, edits or visibility changes. The catalogue is still read from Firestore on a fresh browser/device and after cache expiry.

This reduces repeated Firestore reads but cannot guarantee that a project will never hit a Firebase quota. Usage still depends on catalogue size, number of visitors, how often caches expire, and admin/order/review activity. Monitor Firebase Usage in the Console as traffic grows.

## Deploy

1. Extract this patch into the existing repository root and replace matching files.
2. Replace `YOUR-SHOPSEY-DOMAIN` in the OG/Twitter tags with the actual public website host.
3. Commit and deploy through Netlify.
4. In the admin dashboard, edit a test product and upload a short MP4 video.
5. Open that product in the storefront and confirm the video appears as a gallery thumbnail and plays.
6. Share the homepage link in a social preview debugger or chat to confirm the SHOP SEY social image is picked up.
