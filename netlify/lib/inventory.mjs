const clean = value => String(value ?? '').trim().toLowerCase();
const publicImage = value => typeof value === 'string' ? value : (value?.url || value?.src || '');

export function imageForLine(product, line) {
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const variant = variants.find(item => clean(item.name) === clean(line.colour)) || (variants.length === 1 ? variants[0] : null);
  return publicImage(variant?.images?.[0]) || publicImage(product.images?.[0]) || '';
}

/**
 * Returns stock field updates for a product. Variant inventory is tracked by colour + size.
 * Legacy products without variants continue to use product.stock / reservedStock.
 */
export function adjustInventory(product, lines, action, { useReservation = true } = {}) {
  const quantities = (lines || []).reduce((all, line) => {
    const key = `${clean(line.colour)}\u0000${clean(line.size || 'One size')}`;
    all.set(key, { ...line, quantity: (all.get(key)?.quantity || 0) + Number(line.quantity || 1) });
    return all;
  }, new Map());
  const normalizedLines = [...quantities.values()];

  if (Array.isArray(product.variants) && product.variants.length) {
    const variants = product.variants.map(variant => ({
      ...variant,
      images: Array.isArray(variant.images) ? [...variant.images] : [],
      sizes: Array.isArray(variant.sizes) ? variant.sizes.map(size => typeof size === 'string' ? { size, stock: 0, reservedStock: 0 } : { ...size }) : []
    }));

    for (const line of normalizedLines) {
      const variant = variants.find(item => clean(item.name) === clean(line.colour)) || (variants.length === 1 ? variants[0] : null);
      if (!variant) throw new Error(`${product.name}: the selected colour is no longer available. Please refresh the product page.`);
      const size = variant.sizes.find(item => clean(item.size) === clean(line.size || 'One size'));
      if (!size) throw new Error(`${product.name}: size ${line.size || 'One size'} is not available in ${variant.name}.`);
      const stock = Math.max(0, Number(size.stock || 0));
      const reserved = Math.max(0, Number(size.reservedStock || 0));
      const quantity = Number(line.quantity || 1);

      if (action === 'reserve') {
        if (product.outOfStock || stock - reserved < quantity) throw new Error(`${product.name} (${variant.name}, ${size.size}) does not have enough stock.`);
        size.reservedStock = reserved + quantity;
      } else if (action === 'release') {
        size.reservedStock = Math.max(0, reserved - quantity);
      } else if (action === 'consume') {
        if (useReservation) {
          if (reserved < quantity || stock < quantity) throw new Error(`The reserved stock for ${product.name} (${variant.name}, ${size.size}) could not be confirmed.`);
          size.reservedStock = reserved - quantity;
        } else {
          if (stock - reserved < quantity) throw new Error(`${product.name} (${variant.name}, ${size.size}) no longer has enough stock.`);
        }
        size.stock = Math.max(0, stock - quantity);
      }
    }

    const stock = variants.reduce((sum, variant) => sum + variant.sizes.reduce((n, size) => n + Math.max(0, Number(size.stock || 0)), 0), 0);
    const reservedStock = variants.reduce((sum, variant) => sum + variant.sizes.reduce((n, size) => n + Math.max(0, Number(size.reservedStock || 0)), 0), 0);
    return { variants, stock, reservedStock, ...(action === 'consume' ? { outOfStock: stock <= 0 } : {} ) };
  }

  const requested = normalizedLines.reduce((sum, line) => sum + Number(line.quantity || 1), 0);
  const stock = Math.max(0, Number(product.stock || 0));
  const reservedStock = Math.max(0, Number(product.reservedStock || 0));
  if (action === 'reserve') {
    if (product.outOfStock || stock - reservedStock < requested) throw new Error(`${product.name} does not have enough available stock.`);
    return { reservedStock: reservedStock + requested };
  }
  if (action === 'release') return { reservedStock: Math.max(0, reservedStock - requested) };
  if (action === 'consume') {
    if (useReservation) {
      if (reservedStock < requested || stock < requested) throw new Error(`The reserved stock for ${product.name} could not be confirmed.`);
      return { stock: stock - requested, reservedStock: Math.max(0, reservedStock - requested), outOfStock: stock - requested <= 0 };
    }
    if (stock - reservedStock < requested) throw new Error(`${product.name} does not have enough stock.`);
    return { stock: stock - requested, outOfStock: stock - requested <= 0 };
  }
  throw new Error('Unknown inventory action.');
}
