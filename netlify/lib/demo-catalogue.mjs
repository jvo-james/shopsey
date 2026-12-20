// Exact signatures of the original demo items shipped with the first version of SHOP SEY.
// Only untouched matches are hidden/removed; products edited in the admin are preserved.
const LEGACY_DEMO_PRODUCTS = new Map(
  [
  [
    "black-column-dress",
    {
      "name": "Black Column Dress",
      "price": 545,
      "description": "A clean, close-fitting shape with a little stretch and a long line. Easy to dress up with heels or keep simple with flats.",
      "category": "Dresses",
      "availability": "ready",
      "preorderWindow": "2027-01-a"
    }
  ],
  [
    "satin-evening-dress",
    {
      "name": "Satin Evening Dress",
      "price": 499,
      "description": "A softly draped satin look with a simple neckline and an easy, flowing finish. Made individually for your size.",
      "category": "Dresses",
      "availability": "handmade",
      "preorderWindow": "2027-01-a"
    }
  ],
  [
    "cotton-shirt-dress",
    {
      "name": "Cotton Shirt Dress",
      "price": 465,
      "description": "A crisp shirt dress with a relaxed fit, button front and a shape that works with sandals or trainers.",
      "category": "Dresses",
      "availability": "china",
      "preorderWindow": "2027-01-a"
    }
  ],
  [
    "blue-everyday-shirt",
    {
      "name": "Blue Everyday Shirt",
      "price": 285,
      "description": "A relaxed shirt in a soft blue shade. Wear it tucked into trousers or open over a simple top.",
      "category": "Tops",
      "availability": "ready",
      "preorderWindow": "2027-01-a"
    }
  ],
  [
    "silver-evening-top",
    {
      "name": "Silver Evening Top",
      "price": 295,
      "description": "A bright, textured top for evenings out. A simple pair of trousers is all it needs.",
      "category": "Tops",
      "availability": "handmade",
      "preorderWindow": "2027-01-a"
    }
  ],
  [
    "red-wide-leg-pants",
    {
      "name": "Wide-Leg Pants",
      "price": 395,
      "description": "High-waisted trousers with a full leg and an easy fit. A good match for a fitted top or a loose shirt.",
      "category": "Pants",
      "availability": "ready",
      "preorderWindow": "2027-01-a"
    }
  ],
  [
    "straight-leg-denim",
    {
      "name": "Straight-Leg Denim",
      "price": 420,
      "description": "Everyday denim with a straight cut and a comfortable mid-rise waist. An easy one to keep in rotation.",
      "category": "Pants",
      "availability": "china",
      "preorderWindow": "2027-01-a"
    }
  ],
  [
    "brown-leather-shoes",
    {
      "name": "Brown Leather Lace-Ups",
      "price": 480,
      "description": "Polished brown lace-up shoes with a classic shape. A smart finish for tailored pieces and everyday looks.",
      "category": "Shoes",
      "availability": "ready",
      "preorderWindow": "2027-01-a"
    }
  ],
  [
    "black-evening-heels",
    {
      "name": "Black Evening Heels",
      "price": 365,
      "description": "A simple black heel that pairs easily with dresses, trousers and evening looks.",
      "category": "Shoes",
      "availability": "china",
      "preorderWindow": "2027-01-a"
    }
  ],
  [
    "black-top-handle-bag",
    {
      "name": "Black Top-Handle Bag",
      "price": 475,
      "description": "A structured black bag with a top handle and a neat everyday shape. Room for the things you carry most.",
      "category": "Bags",
      "availability": "ready",
      "preorderWindow": "2027-01-a"
    }
  ],
  [
    "ivory-shoulder-bag",
    {
      "name": "Ivory Shoulder Bag",
      "price": 495,
      "description": "A light shoulder bag with a soft, quilted finish. An easy choice for daytime plans.",
      "category": "Bags",
      "availability": "handmade",
      "preorderWindow": "2027-01-a"
    }
  ],
  [
    "brown-suede-bag",
    {
      "name": "Brown Suede Shoulder Bag",
      "price": 510,
      "description": "A roomy suede-look shoulder bag in a warm brown shade. Made to work with everyday outfits.",
      "category": "Bags",
      "availability": "china",
      "preorderWindow": "2027-01-a"
    }
  ],
  [
    "gold-pendant-necklace",
    {
      "name": "Gold Pendant Necklace",
      "price": 125,
      "description": "A small pendant necklace for adding a little detail to a simple outfit.",
      "category": "Essentials",
      "availability": "ready",
      "preorderWindow": "2027-01-a"
    }
  ],
  [
    "everyday-sunglasses",
    {
      "name": "Everyday Sunglasses",
      "price": 165,
      "description": "An easy pair of sunglasses with a classic frame for bright days and quick outings.",
      "category": "Essentials",
      "availability": "china",
      "preorderWindow": "2027-01-a"
    }
  ],
  [
    "lip-colour-set",
    {
      "name": "Lip Colour Set",
      "price": 79,
      "description": "A compact lip colour set to keep in your bag for quick touch-ups.",
      "category": "Essentials",
      "availability": "ready",
      "preorderWindow": "2027-01-a"
    }
  ]
]
);

export function isUnchangedDemoProduct(id, product = {}) {
  const expected = LEGACY_DEMO_PRODUCTS.get(String(id || ''));
  if (!expected) return false;
  if (String(product.name || '').trim() !== expected.name) return false;
  if (Number(product.price) !== expected.price) return false;
  if (String(product.description || '') !== expected.description) return false;
  if (String(product.category || '') !== expected.category) return false;
  if (String(product.availability || '') !== expected.availability) return false;
  if (String(product.preorderWindow || '') !== expected.preorderWindow) return false;
  if (Array.isArray(product.variants) && product.variants.length > 0) return false;
  if (product.wholesaleEnabled === true || product.wholesaleOnly === true) return false;
  return true;
}

export function legacyDemoProductIds() {
  return [...LEGACY_DEMO_PRODUCTS.keys()];
}
