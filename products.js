/* SHOP SEY sample catalogue. Replace image URLs, prices and stock with the shop's live catalogue. */
window.SHOPSEY_PRODUCTS = [
  {
    id: 'satin-midi-dress', name: 'The Satin Midi Dress', category: 'Dresses', price: 485, oldPrice: null,
    description: 'A fluid satin finish with a softly shaped waist and an easy, elegant fall. Made for dinners, celebrations and everything in between.',
    images: ['https://images.unsplash.com/photo-1539008835657-9e8e9680c956?auto=format&fit=crop&w=1200&q=85','https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=1200&q=85'],
    sizes: ['S','M','L','XL'], colours: ['Burgundy','Black','Champagne'], stock: 8, availability: 'ready', statusText: 'Ready to dispatch', delivery: 'Dispatched on our next delivery day. Same-day delivery may be available through Yango.', rating: 4.8, reviews: 12, preorderWindow: '2027-01-a'
  },
  {
    id: 'linen-coord-set', name: 'The Linen Co-ord Set', category: 'Co-ord Sets', price: 620,
    description: 'A relaxed two-piece set with clean lines and a breathable feel. Wear together or style each piece on its own.',
    images: ['https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1200&q=85','https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1200&q=85'],
    sizes: ['S','M','L'], colours: ['Cream','Olive','Chocolate'], stock: 0, availability: 'handmade', statusText: 'Made to order', delivery: 'Estimated preparation and delivery: 5–7 working days, depending on quantity.', rating: 4.9, reviews: 8, preorderWindow: '2027-01-a'
  },
  {
    id: 'ruffle-blouse', name: 'The Ruffle Blouse', category: 'Tops', price: 295,
    description: 'A light statement blouse with soft volume through the sleeve and delicate detailing at the neckline.',
    images: ['https://images.unsplash.com/photo-1485230895905-ec40ba36b9bc?auto=format&fit=crop&w=1200&q=85','https://images.unsplash.com/photo-1550614000-4895a10e580d9?auto=format&fit=crop&w=1200&q=85'],
    sizes: ['S','M','L','XL'], colours: ['Ivory','Black'], stock: 5, availability: 'ready', statusText: 'Ready to dispatch', delivery: 'Dispatched on our next delivery day. Same-day delivery may be available through Yango.', rating: 4.7, reviews: 6, preorderWindow: '2027-01-a'
  },
  {
    id: 'tailored-wide-leg', name: 'Tailored Wide-leg Trousers', category: 'Trousers', price: 390,
    description: 'A high-rise waist and a long, relaxed leg create a clean silhouette that works from weekday plans to dinner.',
    images: ['https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=1200&q=85','https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1200&q=85'],
    sizes: ['S','M','L','XL'], colours: ['Black','Stone'], stock: 0, availability: 'china', statusText: 'China pre-order', delivery: 'Estimated delivery: 4–6 weeks after the items have been shipped from China. A 70% deposit secures your order.', rating: 4.8, reviews: 9, preorderWindow: '2027-01-a'
  },
  {
    id: 'classic-denim', name: 'Classic Straight-leg Denim', category: 'Trousers', price: 440,
    description: 'Everyday denim with a classic straight cut and an easy mid-rise fit. A reliable piece for your weekly rotation.',
    images: ['https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&w=1200&q=85','https://images.unsplash.com/photo-1548883354-94bcfe321cbb?auto=format&fit=crop&w=1200&q=85'],
    sizes: ['26','28','30','32','34'], colours: ['Washed Blue','Dark Indigo'], stock: 12, availability: 'ready', statusText: 'Ready to dispatch', delivery: 'Dispatched on our next delivery day. Same-day delivery may be available through Yango.', rating: 4.6, reviews: 14, preorderWindow: '2027-01-a'
  },
  {
    id: 'evening-maxi', name: 'The Evening Maxi', category: 'Dresses', price: 720,
    description: 'A graceful full-length silhouette with a considered shape and a little drama. A special-occasion favourite.',
    images: ['https://images.unsplash.com/photo-1566206091558-7f218b696731?auto=format&fit=crop&w=1200&q=85','https://images.unsplash.com/photo-1566174053879-31528523f8ae?auto=format&fit=crop&w=1200&q=85'],
    sizes: ['S','M','L'], colours: ['Wine','Black'], stock: 0, availability: 'handmade', statusText: 'Made to order', delivery: 'Estimated preparation and delivery: 5–7 working days, depending on quantity.', rating: 5.0, reviews: 4, preorderWindow: '2027-01-a'
  },
  {
    id: 'soft-knit-cardigan', name: 'Soft Knit Cardigan', category: 'Knitwear', price: 360,
    description: 'A soft layer with a relaxed fit, made for cool evenings and easy everyday styling.',
    images: ['https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=1200&q=85','https://images.unsplash.com/photo-1598554747436-c9293d6a588f?auto=format&fit=crop&w=1200&q=85'],
    sizes: ['S','M','L'], colours: ['Oatmeal','Burgundy','Grey'], stock: 7, availability: 'ready', statusText: 'Ready to dispatch', delivery: 'Dispatched on our next delivery day. Same-day delivery may be available through Yango.', rating: 4.8, reviews: 11, preorderWindow: '2027-01-a'
  },
  {
    id: 'structured-handbag', name: 'The Structured Handbag', category: 'Accessories', price: 510,
    description: 'A compact everyday bag with a structured shape and room for the essentials.',
    images: ['https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=1200&q=85','https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=1200&q=85'],
    sizes: ['One size'], colours: ['Tan','Black'], stock: 4, availability: 'ready', statusText: 'Ready to dispatch', delivery: 'Dispatched on our next delivery day. Same-day delivery may be available through Yango.', rating: 4.9, reviews: 7, preorderWindow: '2027-01-a'
  },
  {
    id: 'daylight-shirt-dress', name: 'Daylight Shirt Dress', category: 'Dresses', price: 560,
    description: 'An easy shirt dress with a defined waist and a relaxed, polished finish.',
    images: ['https://images.unsplash.com/photo-1591369822096-ffd140ec948f?auto=format&fit=crop&w=1200&q=85','https://images.unsplash.com/photo-1525507119028-ed4c629a60a3?auto=format&fit=crop&w=1200&q=85'],
    sizes: ['S','M','L','XL'], colours: ['Blue Stripe','White'], stock: 0, availability: 'china', statusText: 'China pre-order', delivery: 'Estimated delivery: 4–6 weeks after the items have been shipped from China. A 70% deposit secures your order.', rating: 4.7, reviews: 5, preorderWindow: '2027-01-a'
  },
  {
    id: 'weekend-sunglasses', name: 'Weekend Sunglasses', category: 'Accessories', price: 185, oldPrice: 220,
    description: 'A classic frame with a softly oversized shape. An easy finishing touch for sunny days.',
    images: ['https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=1200&q=85','https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=1200&q=85'],
    sizes: ['One size'], colours: ['Tortoise','Black'], stock: 9, availability: 'ready', statusText: 'Ready to dispatch', delivery: 'Dispatched on our next delivery day. Same-day delivery may be available through Yango.', rating: 4.5, reviews: 3, preorderWindow: '2027-01-a'
  },
  {
    id: 'cotton-poplin-shirt', name: 'Cotton Poplin Shirt', category: 'Tops', price: 310,
    description: 'A crisp cotton shirt with a relaxed shape and timeless appeal. Style it tucked in or loose over denim.',
    images: ['https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=1200&q=85','https://images.unsplash.com/photo-1603252110481-7ba873bf42ab?auto=format&fit=crop&w=1200&q=85'],
    sizes: ['S','M','L','XL'], colours: ['White','Sky Blue'], stock: 10, availability: 'ready', statusText: 'Ready to dispatch', delivery: 'Dispatched on our next delivery day. Same-day delivery may be available through Yango.', rating: 4.9, reviews: 10, preorderWindow: '2027-01-a'
  },
  {
    id: 'crochet-holiday-set', name: 'Crochet Holiday Set', category: 'Co-ord Sets', price: 680,
    description: 'A textured two-piece set for holidays, weekends and warm-weather plans.',
    images: ['https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?auto=format&fit=crop&w=1200&q=85','https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=1200&q=85'],
    sizes: ['S','M','L'], colours: ['Natural','Chocolate'], stock: 0, availability: 'china', statusText: 'China pre-order', delivery: 'Estimated delivery: 4–6 weeks after the items have been shipped from China. A 70% deposit secures your order.', rating: 4.8, reviews: 6, preorderWindow: '2027-01-a'
  }
];
