const DEALS = Object.freeze({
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
});

export function getDealTerms(product) {
  return DEALS[String(product?.category || '').trim()] || null;
}

export function calculateBundleTotal(product, quantity) {
  const qty = Math.max(0, Math.floor(Number(quantity || 0)));
  const unit = Math.max(0, Number(product?.price || 0));
  if (!qty) return 0;
  const deal = getDealTerms(product);
  if (!deal || unit <= 0) return Math.round(unit * qty * 100) / 100;
  const bundles = Math.floor(qty / deal.quantity);
  const remainder = qty % deal.quantity;
  const regular = unit * qty;
  const offer = bundles * deal.price + remainder * unit;
  return Math.round(Math.min(regular, offer) * 100) / 100;
}

/**
 * Price a cart across deal categories, not just individual product IDs. A customer
 * may mix products, colours and sizes in the same deal category to complete a pack.
 * Each complete pack uses the category's advertised price (capped at its regular
 * combined value); leftovers are charged at each item's normal unit price.
 */
export function allocateCartLineTotals(lines, productById) {
  const lineCents = lines.map(() => 0);
  const dealGroups = new Map();

  lines.forEach((line, lineIndex) => {
    const product = productById.get(line.id);
    if (!product) throw new Error('A product in the cart could not be priced.');
    const quantity = Math.max(1, Math.floor(Number(line.quantity || 1)));
    const deal = getDealTerms(product);
    if (!deal) {
      lineCents[lineIndex] += Math.round(Number(product.price || 0) * quantity * 100);
      return;
    }
    const category = String(product.category || '').trim();
    if (!dealGroups.has(category)) dealGroups.set(category, { deal, units: [] });
    const group = dealGroups.get(category);
    for (let unit = 0; unit < quantity; unit++) {
      group.units.push({ lineIndex, unitCents: Math.max(0, Math.round(Number(product.price || 0) * 100)) });
    }
  });

  const appliedCategories = new Set();
  for (const [category, group] of dealGroups.entries()) {
    const { deal, units } = group;
    const bundleCount = Math.floor(units.length / deal.quantity);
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
    }
    units.slice(bundleCount * deal.quantity).forEach(unit => { lineCents[unit.lineIndex] += unit.unitCents; });
    if (bundleCount > 0) appliedCategories.add(category);
  }

  return {
    lineTotals: lineCents.map(cents => cents / 100),
    appliedCategories
  };
}
