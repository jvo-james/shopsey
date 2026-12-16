SHOP SEY WEBSITE PREVIEW

OPENING THE SITE
- Open index.html in a modern browser, or upload the files to a web host.
- Keep all HTML, CSS and JavaScript files in the same root folder.
- Keep the images folder beside them. It contains the SHOP SEY seal and image notes.
- Product photography currently loads from Unsplash image URLs in products.js. An internet connection is required to display those photographs. Replace the URLs with SHOP SEY's own product images when they are ready.

MAIN PAGES
- index.html: homepage
- shop.html: product catalogue, category filters, availability filters and sorting
- product.html: large product gallery, product options, delivery information, size guide and reviews
- checkout.html: checkout layout and Paystack Inline integration point
- confirmation.html: order receipt after Paystack returns to the browser
- account.html: order history lookup preview
- track-order.html: order reference lookup preview
- shipping.html: dispatch, pre-order and exchange policy information
- admin.html: local preview of product, stock, order and customer management

PAYSTACK SETUP BEFORE ACCEPTING PAYMENTS
1. Replace the placeholder public key in config.js with SHOP SEY's Paystack public key.
2. Build a secure server endpoint to initialise/verify each transaction using the Paystack secret key. Never put the secret key in a browser file.
3. Verify the transaction server-side before marking an order as paid, reducing stock or sending a receipt.
4. Configure Paystack's supported payment channels for the merchant account. The live checkout amount is sent in pesewas for GHS.

The browser-only preview intentionally does not pretend to verify payments. The confirmation page labels the browser callback as awaiting server verification.

LIVE STORE CONNECTIONS STILL NEEDED
- Server-side checkout and Paystack transaction verification
- Secure customer accounts and a central database for products, stock, orders and customers
- Transactional email service for order, payment and delivery notifications
- Courier or delivery partner integration for live tracking
- Hosted product media storage for uploaded product photos and MP4 videos
- Secure admin authentication and permissions
- Verified customer review collection

PRE-ORDER RULES IN THIS PREVIEW
- Readily available products require full payment and show dispatch information.
- Handmade items require full payment and show an estimated 5–7 working day preparation and delivery period.
- China pre-orders take an estimated 4–6 weeks after shipment from China and collect a 70% deposit at checkout.
- China pre-order items sharing an order must use the same two-week arrival window. Ready-stock items can be included, with combined fulfilment shown as subject to the pre-order's timing.

The sample prices and products are placeholders. Replace them with the confirmed catalogue, GHS prices, colour/size variants and real stock counts before launch.

The sample discount code in the preview is SEY10. Replace it with the live promotion rules and dates before launch.
The specific weekly delivery days were not provided in the brief, so the sample copy refers to SHOP SEY's delivery days without naming weekdays. Add the confirmed delivery schedule to product availability messages and checkout before launch.
