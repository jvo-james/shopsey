# SHOP SEY catalogue, account header and deals patch

This is an incremental patch for the existing SHOP SEY deployment. It is not a full website replacement. Extract the contents into the current repository root and preserve the included folder structure.

## Included changes

- Customer-only account link appears across the storefront when the named customer Firebase session is signed in. It shows the customer's first name and stays hidden when signed out. The admin dashboard uses its separate admin auth session and does not expose the admin identity as a customer.
- Adds the complete supplied category taxonomy and ten deal categories to the shop/category controls and homepage deal section. Legacy `Pants` and `Essentials` category values remain available for older products.
- Adds the supplied Free size ranges and the ten colour-set presets to the product editor. Colour sets retain their composition label and continue to use per-set photos, sizes and size-level stock.
- Deal categories are mix-and-match: eligible products can be combined across different product IDs, sizes and colours within the same deal category. The price for each complete bundle is calculated in the browser for display and recalculated independently by the Netlify payment function before Paystack initialization. Any remaining pieces are charged at their regular item price. Set each product's `Price (GH₵)` to its normal per-piece price and assign it to the exact deal category.
- Wholesale-only products are hidden from public catalogues and are protected by Firestore rules and server-side payment validation. Customers must be approved as wholesalers by an admin in the customer details drawer.
- The wholesale product-field migration runs once using a Firestore settings marker, rather than reading the entire products collection every time an administrator signs in.

## Installation

1. Extract the ZIP into the existing repository root, replacing matching files and preserving `netlify/functions` and `netlify/lib` paths.
2. In Firebase Console, publish the included `firestore.rules` under Firestore Database → Rules.
3. Deploy the updated repository through Netlify.
4. Sign into the admin dashboard once after deployment. This runs the one-time migration that explicitly sets `wholesaleOnly` on older product records. Allow it to finish, then refresh the storefront.
5. In Admin → Customers, open a customer and select **Approve as wholesaler** when the store owner has verified that customer. The customer must sign in again or refresh the catalogue to see wholesale products.
6. When creating a product, choose one of the supplied deal categories to make it eligible for that offer. Products in the same deal category can be mixed together to complete a bundle. The product's saved price remains its ordinary per-item price.
7. Use the colour-set dropdown in the product editor to add the supplied sets. Upload images and enter the available sizes and quantities for each set as required.

## Deal examples

- Three different products in `Deals 3 for 50`, each with a normal per-item price of GH₵20, total GH₵50.
- Four eligible items in `Deals 3 for 50` total GH₵70: GH₵50 for the first bundle and the normal item price for the extra item.
- Different deal categories are priced independently and do not combine with each other.

The server-side Paystack initialization is the final pricing authority. Do not remove the bundle calculation in `netlify/functions/create-payment.mjs` or `netlify/lib/deal-pricing.mjs`.

## Notes

- No new Netlify environment variables are required by this patch.
- Existing Paystack, Firebase, Cloudflare R2 and Resend credentials remain in Netlify.
- Firestore rules are security-sensitive. Publish the included rules rather than manually loosening access to products or customer records.
- After deployment, test a public customer, an approved wholesale customer and a guest checkout. Also test a mixed-product deal bundle in Paystack test mode before accepting live payments.
