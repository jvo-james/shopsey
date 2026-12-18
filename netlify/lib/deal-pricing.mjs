const money2 = value => Math.round(Number(value || 0) * 100) / 100;

export const DEAL_TIERS = {
  '3-for-50': { id: '3-for-50', quantity: 3, price: 50, label: '3 for GH₵50' },
  '4-for-100': { id: '4-for-100', quantity: 4, price: 100, label: '4 for GH₵100' },
  '3-for-100': { id: '3-for-100', quantity: 3, price: 100, label: '3 for GH₵100' },
  '3-for-120': { id: '3-for-120', quantity: 3, price: 120, label: '3 for GH₵120' },
  '5-for-100': { id: '5-for-100', quantity: 5, price: 100, label: '5 for GH₵100' },
  '2-for-150': { id: '2-for-150', quantity: 2, price: 150, label: '2 for GH₵150' },
  '2-for-180': { id: '2-for-180', quantity: 2, price: 180, label: '2 for GH₵180' },
  '2-for-250': { id: '2-for-250', quantity: 2, price: 250, label: '2 for GH₵250' },
  '2-for-100': { id: '2-for-100', quantity: 2, price: 100, label: '2 for GH₵100' },
  '2-for-120': { id: '2-for-120', quantity: 2, price: 120, label: '2 for GH₵120' }
};

export function calculateDealPricing(lines, productById) {
  const lineTotals = lines.map(line => {
    const product = productById.get(line.id);
    return Number(product?.price || 0) * Number(line.quantity || 1);
  });
  const grouped = new Map();
  lines.forEach((line, index) => {
    const product = productById.get(line.id);
    const deal = DEAL_TIERS[product?.dealId];
    if (!deal) return;
    if (!grouped.has(deal.id)) grouped.set(deal.id, { ...deal, rows: [] });
    grouped.get(deal.id).rows.push({ line, index, price: Number(product.price || 0), quantity: Math.max(0, Number(line.quantity || 1)) });
  });
  const summaries = [];
  for (const group of grouped.values()) {
    const quantity = group.rows.reduce((sum, row) => sum + row.quantity, 0);
    const bundles = Math.floor(quantity / group.quantity);
    let remainingUnits = bundles * group.quantity;
    const bundleRows = group.rows.map(row => {
      const bundledQuantity = Math.min(row.quantity, remainingUnits);
      remainingUnits -= bundledQuantity;
      return { ...row, bundledQuantity, base: bundledQuantity * row.price };
    });
    const retailBundleTotal = bundleRows.reduce((sum, row) => sum + row.base, 0);
    const dealTotal = money2(bundles * group.price);
    let allocated = 0;
    const activeRows = bundleRows.filter(row => row.bundledQuantity > 0);
    activeRows.forEach((row, index) => {
      const share = index === activeRows.length - 1
        ? money2(dealTotal - allocated)
        : retailBundleTotal > 0 ? money2(dealTotal * row.base / retailBundleTotal) : 0;
      allocated = money2(allocated + share);
      const remainder = Math.max(0, row.quantity - row.bundledQuantity) * row.price;
      lineTotals[row.index] = money2(remainder + share);
    });
    const regularGroupTotal = group.rows.reduce((sum, row) => sum + row.price * row.quantity, 0);
    const remainderTotal = money2(Math.max(0, regularGroupTotal - retailBundleTotal));
    summaries.push({
      id: group.id, label: group.label, quantity, required: group.quantity, bundles,
      retailBundleTotal: money2(retailBundleTotal), dealTotal, remainderTotal,
      savings: money2(Math.max(0, retailBundleTotal - dealTotal))
    });
  }
  return { subtotal: money2(lineTotals.reduce((sum, value) => sum + value, 0)), lineTotals, deals: summaries };
}
