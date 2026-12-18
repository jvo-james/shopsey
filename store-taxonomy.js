/* SHOP SEY catalogue taxonomy and shared bundle pricing rules.
   Keep category names stable because product documents store these values. */
(() => {
  const dealCategories = {
    'Deals 3 for 50': { quantity: 3, price: 50 },
    'Deals 4 for 100': { quantity: 4, price: 100 },
    'Deals 3 for 100': { quantity: 3, price: 100 },
    'Deals 3 for 120': { quantity: 3, price: 120 },
    'Deals 5 for 100': { quantity: 5, price: 100 },
    'Deals 2 for 150': { quantity: 2, price: 150 },
    'Deals 2 for 180': { quantity: 2, price: 180 },
    'Deals 2 for 250': { quantity: 2, price: 250 },
    'Deals 2 for 100': { quantity: 2, price: 100 },
    'Deals 2 for 120': { quantity: 2, price: 120 }
  };

  const categories = [
    ...Object.keys(dealCategories),
    'Two piece', 'Bags', 'Romper', 'Palazzo', 'Shorts', 'Short dress', 'Skirts',
    'Footwear', 'Shoes', 'Dresses', 'Girly essentials', 'Decor items', 'Kitchen finds',
    'Underwear', 'Bodysuits', 'Body shapers', 'Night wear', 'Jumpsuit', 'Lingerie',
    'Jeans', 'Tops', 'Wholesale category',
    // Keep existing category values for older product records and old links.
    'Pants', 'Essentials'
  ];

  const sizePresets = [
    'One size', 'XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL',
    ...Array.from({ length: 23 }, (_, index) => String(index + 24)),
    'Free (10-18)', 'Free (6-16)', 'Free (6-14)', 'Free (8-12)',
    'Free (12-16)', 'Free (6-18)', 'Free (8-14)', 'Free (8-16)'
  ];

  const colorSets = [
    { id: 'biker-pink', name: 'Biker pink', hex: '#df9db8', composition: '2 black · 1 pink · 1 blue · 1 brown', pieces: [{ colour: 'Black', quantity: 2 }, { colour: 'Pink', quantity: 1 }, { colour: 'Blue', quantity: 1 }, { colour: 'Brown', quantity: 1 }] },
    { id: 'biker-wine', name: 'Biker wine', hex: '#79253d', composition: '2 black · 1 wine · 1 blue · 1 brown', pieces: [{ colour: 'Black', quantity: 2 }, { colour: 'Wine', quantity: 1 }, { colour: 'Blue', quantity: 1 }, { colour: 'Brown', quantity: 1 }] },
    { id: 'biker-nude', name: 'Biker nude', hex: '#c2a18a', composition: '2 black · 1 pink · 1 blue · 1 brown', pieces: [{ colour: 'Black', quantity: 2 }, { colour: 'Pink', quantity: 1 }, { colour: 'Blue', quantity: 1 }, { colour: 'Brown', quantity: 1 }] },
    { id: 'mix-nude', name: '2 blues · 1 brown · 1 black · 1 nude', hex: '#7997b3', composition: '2 blue · 1 brown · 1 black · 1 nude', pieces: [{ colour: 'Blue', quantity: 2 }, { colour: 'Brown', quantity: 1 }, { colour: 'Black', quantity: 1 }, { colour: 'Nude', quantity: 1 }] },
    { id: 'mix-pink', name: '2 blues · 1 brown · 1 black · 1 pink', hex: '#7997b3', composition: '2 blue · 1 brown · 1 black · 1 pink', pieces: [{ colour: 'Blue', quantity: 2 }, { colour: 'Brown', quantity: 1 }, { colour: 'Black', quantity: 1 }, { colour: 'Pink', quantity: 1 }] },
    { id: 'mix-wine', name: '2 blues · 1 brown · 1 black · 1 wine', hex: '#7997b3', composition: '2 blue · 1 brown · 1 black · 1 wine', pieces: [{ colour: 'Blue', quantity: 2 }, { colour: 'Brown', quantity: 1 }, { colour: 'Black', quantity: 1 }, { colour: 'Wine', quantity: 1 }] },
    { id: 'tank-blue-white-yellow', name: 'Tank top (blue, white & yellow)', hex: '#7997b3', composition: 'Blue · White · Yellow', pieces: [{ colour: 'Blue', quantity: 1 }, { colour: 'White', quantity: 1 }, { colour: 'Yellow', quantity: 1 }] },
    { id: 'tank-brown-white-pink', name: 'Tank top (brown, white & pink)', hex: '#6b4935', composition: 'Brown · White · Pink', pieces: [{ colour: 'Brown', quantity: 1 }, { colour: 'White', quantity: 1 }, { colour: 'Pink', quantity: 1 }] },
    { id: 'tank-nude-white-grey', name: 'Tank top (nude, white & grey)', hex: '#c2a18a', composition: 'Nude · White · Grey', pieces: [{ colour: 'Nude', quantity: 1 }, { colour: 'White', quantity: 1 }, { colour: 'Grey', quantity: 1 }] },
    { id: 'tank-black-white-peach', name: 'Tank top (black, white & peach)', hex: '#171717', composition: 'Black · White · Peach', pieces: [{ colour: 'Black', quantity: 1 }, { colour: 'White', quantity: 1 }, { colour: 'Peach', quantity: 1 }] }
  ];

  const safeMoney = value => `GH₵${Number(value || 0).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  function getDealTerms(product) {
    if (!product) return null;
    return dealCategories[String(product.category || '').trim()] || null;
  }
  function calculateProductTotal(product, quantity) {
    const qty = Math.max(0, Math.floor(Number(quantity || 0)));
    const unit = Math.max(0, Number(product?.price || 0));
    if (!qty) return 0;
    const deal = getDealTerms(product);
    if (!deal || unit <= 0) return Math.round(unit * qty * 100) / 100;
    const bundles = Math.floor(qty / deal.quantity);
    const remaining = qty % deal.quantity;
    const normal = unit * qty;
    const bundleTotal = bundles * deal.price + remaining * unit;
    return Math.round(Math.min(normal, bundleTotal) * 100) / 100;
  }
  function calculateCartPricing(cart, getProduct) {
    const lines = Array.isArray(cart) ? cart : [];
    const lineCents = lines.map(() => 0);
    const dealGroups = new Map();
    const appliedDeals = [];

    // Deal categories are mix-and-match collections: a complete bundle may contain
    // different products, colours and sizes from the same deal category.
    lines.forEach((line, index) => {
      const product = getProduct?.(line.id);
      if (!product) return;
      const quantity = Math.max(1, Math.floor(Number(line.quantity || 1)));
      const deal = getDealTerms(product);
      if (!deal) {
        lineCents[index] += Math.round(Number(product.price || 0) * quantity * 100);
        return;
      }
      const category = String(product.category || '').trim();
      if (!dealGroups.has(category)) dealGroups.set(category, { deal, units: [] });
      const group = dealGroups.get(category);
      for (let unit = 0; unit < quantity; unit++) {
        group.units.push({ lineIndex: index, unitCents: Math.max(0, Math.round(Number(product.price || 0) * 100)) });
      }
    });

    for (const [category, group] of dealGroups.entries()) {
      const { deal, units } = group;
      const bundleCount = Math.floor(units.length / deal.quantity);
      let groupTotalCents = 0;
      for (let offset = 0; offset < bundleCount * deal.quantity; offset += deal.quantity) {
        const pack = units.slice(offset, offset + deal.quantity);
        const regularCents = pack.reduce((sum, unit) => sum + unit.unitCents, 0);
        const packCents = Math.min(regularCents, Math.round(deal.price * 100));
        let assigned = 0;
        pack.forEach((unit, index) => {
          const cents = index === pack.length - 1
            ? packCents - assigned
            : regularCents > 0 ? Math.floor(packCents * unit.unitCents / regularCents) : 0;
          lineCents[unit.lineIndex] += cents;
          assigned += cents;
        });
        groupTotalCents += packCents;
      }
      const remainder = units.slice(bundleCount * deal.quantity);
      remainder.forEach(unit => {
        lineCents[unit.lineIndex] += unit.unitCents;
        groupTotalCents += unit.unitCents;
      });
      if (bundleCount > 0) appliedDeals.push({ category, quantity: units.length, deal, bundleCount, total: groupTotalCents / 100 });
    }

    const lineTotals = lineCents.map(cents => cents / 100);
    const subtotalCents = lineCents.reduce((sum, cents) => sum + cents, 0);
    return { subtotal: subtotalCents / 100, lineTotals, appliedDeals };
  }

  window.SHOPSEY_TAXONOMY = {
    categories, dealCategories, sizePresets, colorSets,
    getDealTerms, calculateProductTotal, calculateCartPricing, money: safeMoney
  };
})();
