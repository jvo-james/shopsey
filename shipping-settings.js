(() => {
  const text = (id, value) => {
    const el = document.getElementById(id);
    if (!el || !value) return;
    el.textContent = value;
    el.hidden = false;
  };
  const money = value => `GH₵${Number(value || 0).toLocaleString('en-GH', {minimumFractionDigits:2, maximumFractionDigits:2})}`;
  document.addEventListener('DOMContentLoaded', async () => {
    const year = document.getElementById('year');
    if (year) year.textContent = new Date().getFullYear();
    try {
      const response = await fetch('/.netlify/functions/public-delivery-info', {headers:{Accept:'application/json'}});
      if (!response.ok) return;
      const result = await response.json();
      const settings = result.delivery || {};
      text('shipping-delivery-info', settings.deliveryInfo);
      text('shipping-exchange-info', settings.exchangeInfo);
      if (settings.dispatchDays) text('shipping-dispatch-days', `Dispatch days: ${settings.dispatchDays}`);
      const fees = [
        ['Dispatch', settings.dispatchFee],
        ['Outside Accra delivery company', settings.outsideAccraFee],
        ['Bus delivery', settings.busFee]
      ].filter(([, value]) => value !== undefined && value !== null && value !== '');
      if (fees.length) text('shipping-delivery-fees', `Delivery fees · ${fees.map(([label,value]) => `${label}: ${money(value)}`).join(' · ')}`);
    } catch (error) {
      console.info('[SHOP SEY] Delivery information will use the published default copy:', error.message);
    }
  });
})();
