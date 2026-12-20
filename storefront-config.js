/* Shared SHOP SEY catalogue, deal and product option choices. */
(() => {
  const categoryGroups = [
    { name: 'Clothing', categories: ['Tops', 'Bodysuits', 'Romper', 'Jumpsuit', 'Palazzo', 'Jeans', 'Shorts', 'Skirts', 'Dresses', 'Short dress', 'Two piece', 'Underwear', 'Body shapers', 'Night wear', 'Lingerie'] },
    { name: 'Shoes & Accessories', categories: ['Footwear', 'Shoes', 'Bags', 'Girly essentials'] },
    { name: 'Home & Lifestyle', categories: ['Decor items', 'Kitchen finds'] },
    { name: 'Wholesale', categories: ['Wholesale category'] }
  ];
  const deals = [
    { id: '3-for-50', quantity: 3, price: 50, label: '3 for GH₵50' },
    { id: '4-for-100', quantity: 4, price: 100, label: '4 for GH₵100' },
    { id: '3-for-100', quantity: 3, price: 100, label: '3 for GH₵100' },
    { id: '3-for-120', quantity: 3, price: 120, label: '3 for GH₵120' },
    { id: '5-for-100', quantity: 5, price: 100, label: '5 for GH₵100' },
    { id: '2-for-150', quantity: 2, price: 150, label: '2 for GH₵150' },
    { id: '2-for-180', quantity: 2, price: 180, label: '2 for GH₵180' },
    { id: '2-for-250', quantity: 2, price: 250, label: '2 for GH₵250' },
    { id: '2-for-100', quantity: 2, price: 100, label: '2 for GH₵100' },
    { id: '2-for-120', quantity: 2, price: 120, label: '2 for GH₵120' }
  ];
  // Kept as an empty compatibility value. Multicolour choices are now product variants, not presets.
  const colourSets = [];
  const freeSizes = ['Free (10-18)', 'Free (6-16)', 'Free (6-14)', 'Free (8-12)', 'Free (12-16)', 'Free (6-18)', 'Free (8-14)', 'Free (8-16)'];
  const legacyCategories = ['Pants', 'Essentials'];
  const categories = [...new Set([...categoryGroups.flatMap(group => group.categories), ...legacyCategories])];
  const dealMap = Object.fromEntries(deals.map(deal => [deal.id, deal]));
  const colourHex = { Black: '#171717', Pink: '#d9a5b5', Blue: '#7997b3', Purple: '#8b5cf6', Brown: '#6b4935', Wine: '#69263a', Nude: '#c6a48a', White: '#f7f7f5', Yellow: '#e3c64d', Grey: '#888888', Peach: '#e7a58f' };

  function calculateDealPricing(lines, getProduct) {
    const lineTotals = lines.map(line => Number(getProduct(line.id)?.price || 0) * Number(line.quantity || 1));
    const regularSubtotal = lineTotals.reduce((sum, value) => sum + value, 0);
    const grouped = new Map();
    lines.forEach((line, index) => {
      const product = getProduct(line.id);
      const deal = dealMap[product?.dealId];
      if (!deal) return;
      if (!grouped.has(deal.id)) grouped.set(deal.id, { ...deal, rows: [] });
      grouped.get(deal.id).rows.push({ line, index, price: Number(product.price || 0), quantity: Math.max(0, Number(line.quantity || 1)) });
    });

    const summaries = [];
    for (const group of grouped.values()) {
      const quantity = group.rows.reduce((sum, row) => sum + row.quantity, 0);
      const bundles = Math.floor(quantity / group.quantity);
      let unitsRemaining = bundles * group.quantity;
      const bundledRows = group.rows.map(row => {
        const bundledQuantity = Math.min(row.quantity, unitsRemaining);
        unitsRemaining -= bundledQuantity;
        return { ...row, bundledQuantity, base: bundledQuantity * row.price };
      });
      const retailBundleTotal = bundledRows.reduce((sum, row) => sum + row.base, 0);
      const dealTotal = Math.round(bundles * group.price * 100) / 100;
      let allocated = 0;
      const activeRows = bundledRows.filter(row => row.bundledQuantity > 0);
      activeRows.forEach((row, index) => {
        const share = index === activeRows.length - 1
          ? Math.round((dealTotal - allocated) * 100) / 100
          : retailBundleTotal > 0 ? Math.round((dealTotal * row.base / retailBundleTotal) * 100) / 100 : 0;
        allocated = Math.round((allocated + share) * 100) / 100;
        const remainder = Math.max(0, row.quantity - row.bundledQuantity) * row.price;
        lineTotals[row.index] = Math.round((remainder + share) * 100) / 100;
      });
      const remainderTotal = Math.max(0, group.rows.reduce((sum, row) => sum + row.price * row.quantity, 0) - retailBundleTotal);
      const modulo = quantity % group.quantity;
      const averagePrice = quantity ? group.rows.reduce((sum, row) => sum + row.price * row.quantity, 0) / quantity : 0;
      const potentialSavings = Math.max(0, Math.round((averagePrice * group.quantity - group.price) * 100) / 100);
      summaries.push({
        id: group.id, label: group.label, quantity, required: group.quantity, bundles,
        progress: bundles > 0 && modulo === 0 ? 100 : Math.round((modulo / group.quantity) * 100),
        remaining: modulo === 0 ? group.quantity : group.quantity - modulo,
        retailBundleTotal: Math.round(retailBundleTotal * 100) / 100,
        dealTotal, remainderTotal: Math.round(remainderTotal * 100) / 100,
        groupTotal: Math.round((dealTotal + remainderTotal) * 100) / 100,
        savings: Math.max(0, Math.round((retailBundleTotal - dealTotal) * 100) / 100),
        potentialSavings, applied: bundles > 0
      });
    }
    const subtotal = Math.round(lineTotals.reduce((sum, value) => sum + value, 0) * 100) / 100;
    return { subtotal, regularSubtotal: Math.round(regularSubtotal * 100) / 100, lineTotals, deals: summaries };
  }

  window.SHOPSEY_CATEGORY_GROUPS = categoryGroups;
  window.SHOPSEY_CATEGORIES = categories;
  window.SHOPSEY_DEALS = deals;
  window.SHOPSEY_COLOR_SETS = colourSets;
  window.SHOPSEY_FREE_SIZES = freeSizes;
  window.SHOPSEY_COLOR_HEX = colourHex;
  window.SHOPSEY_CALCULATE_DEALS = calculateDealPricing;
})();
