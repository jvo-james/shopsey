/* SHOP SEY central image registry. Replace image paths here to update images site-wide. */
window.SHOPSEY_IMAGES = {
  "brandLogo": "images/shopsey-logo.webp",
  "brandSocialCard": "images/shopsey-social.jpg",
  "brandFavicon": "images/shopsey-favicon.png",
  "homeHero": "https://images.unsplash.com/photo-1776273920158-510b171e936f?auto=format&fit=crop&fm=jpg&ixlib=rb-4.1.0&q=85&w=2400",
  "editorialBackground": "https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1400&q=86",
  "categoryDressesBackground": "https://images.unsplash.com/photo-1566206091558-7f218b696731?auto=format&fit=crop&w=900&q=82",
  "categoryTopsBackground": "https://images.unsplash.com/photo-1485230895905-ec40ba36b9bc?auto=format&fit=crop&w=900&q=82",
  "categorySetsBackground": "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=900&q=82",
  "categoryAccessoriesBackground": "https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=900&q=82",
  "homeDeliveryBackground": "https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1800&q=86",
  "homeEditorial": "https://images.unsplash.com/photo-1751973016210-579cf285c928?auto=format&fit=crop&fm=jpg&ixlib=rb-4.1.0&q=85&w=1700",
  "contactHero": "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1400&q=85",
  "shippingHero": "https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1800&q=86",
  "categoryTops": "images/women-04-hover.webp",
  "categoryDresses": "images/women-01-hover.webp",
  "categoryPants": "images/women-05-hover.webp",
  "categoryShoes": "images/s1.jpg",
  "categoryBags": "images/bags-04-front.webp",
  "categoryEssentials": "images/j1.jpg",
  "homeBag": "images/bags-01-front.webp",
  "fallbackFashion": "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=900&q=80",
  "catalog": {
    "black-column-dress": [
      "images/women-01-front.webp",
      "images/women-01-hover.webp",
      "images/women-01-back.webp",
      "images/women-01-detail.webp"
    ],
    "satin-evening-dress": [
      "images/women-03-front.webp",
      "images/women-03-hover.webp",
      "images/women-03-back.webp",
      "images/women-03-detail.webp"
    ],
    "cotton-shirt-dress": [
      "images/women-10-front.webp",
      "images/women-10-hover.webp",
      "images/women-10-back.webp",
      "images/women-10-detail.webp"
    ],
    "blue-everyday-shirt": [
      "images/women-04-front.webp",
      "images/women-04-hover.webp",
      "images/women-04-back.webp",
      "images/women-04-detail.webp"
    ],
    "silver-evening-top": [
      "images/women-08-front.webp",
      "images/women-08-hover.webp",
      "images/women-08-back.webp",
      "images/women-08-detail.webp"
    ],
    "red-wide-leg-pants": [
      "images/women-05-front.webp",
      "images/women-05-hover.webp",
      "images/women-05-back.webp",
      "images/women-05-detail.webp"
    ],
    "straight-leg-denim": [
      "images/women-11-front.webp",
      "images/women-11-hover.webp",
      "images/women-11-back.webp",
      "images/women-11-detail.webp"
    ],
    "brown-leather-shoes": [
      "images/s1.jpg",
      "images/s1.jpg"
    ],
    "black-evening-heels": [
      "https://images.unsplash.com/photo-1543163521-1bf539c55dd2?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1515347619252-60a4bf4fff4f?auto=format&fit=crop&w=1200&q=85"
    ],
    "black-top-handle-bag": [
      "images/bags-01-front.webp",
      "images/bags-01-hover.webp",
      "images/bags-01-back.webp",
      "images/bags-01-detail.webp"
    ],
    "ivory-shoulder-bag": [
      "images/bags-02-front.webp",
      "images/bags-02-hover.webp",
      "images/bags-02-back.webp",
      "images/bags-02-detail.webp"
    ],
    "brown-suede-bag": [
      "images/bags-09-front.webp",
      "images/bags-09-hover.webp",
      "images/bags-09-back.webp",
      "images/bags-09-detail.webp"
    ],
    "gold-pendant-necklace": [
      "images/j1.jpg",
      "images/j1.jpg"
    ],
    "everyday-sunglasses": [
      "https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=1200&q=85"
    ],
    "lip-colour-set": [
      "https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=1200&q=85"
    ]
  }
};
(function(){
  const images=window.SHOPSEY_IMAGES||{};
  document.querySelectorAll("[data-shopsey-image]").forEach(el=>{const src=images[el.dataset.shopseyImage];if(src){if(el.tagName==="IMG")el.src=src;else el.style.setProperty("--shopsey-image",`url("${src.replace(/\"/g,"%22")}")`);}});
  const cssImages={
    editorialBackground:'--shopsey-editorial-image',
    categoryTopsBackground:'--shopsey-category-tops',
    categoryDressesBackground:'--shopsey-category-dresses',
    categorySetsBackground:'--shopsey-category-sets',
    categoryAccessoriesBackground:'--shopsey-category-accessories',
    homeDeliveryBackground:'--shopsey-home-delivery-image'
  };
  Object.entries(cssImages).forEach(([key,property])=>{if(images[key])document.documentElement.style.setProperty(property,`url("${String(images[key]).replace(/"/g,'%22')}")`);});
  if(images.contactHero)document.documentElement.style.setProperty("--shopsey-contact-image",`url("${images.contactHero}")`);
  if(images.shippingHero)document.documentElement.style.setProperty("--shopsey-shipping-image",`url("${images.shippingHero}")`);
})();
