(() => {
  const money = value => `GH₵${Number(value||0).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
  document.addEventListener('DOMContentLoaded', async () => {
    try {
      const response = await fetch('/.netlify/functions/public-delivery-info');
      if (!response.ok) return;
      const {delivery} = await response.json();
      if (!delivery) return;
      const days = document.getElementById('public-dispatch-days');
      if (days && delivery.dispatchDays) days.textContent = delivery.dispatchDays;
      const fees = document.getElementById('public-delivery-fees');
      if (fees) {
        const parts = [['Dispatch',delivery.dispatchFee],['Outside Accra delivery company',delivery.outsideAccraFee],['Bus delivery',delivery.busFee]].filter(([,v])=>v!==null&&v!==undefined&&v!=='');
        if (parts.length) fees.textContent = ` Current delivery fees: ${parts.map(([k,v])=>`${k}: ${money(v)}`).join(' · ')}.`;
      }
      const exchange = document.getElementById('public-exchange-note');
      if (exchange && delivery.exchangeInfo) exchange.textContent = ` ${delivery.exchangeInfo}`;
    } catch (error) { console.info('[SHOP SEY] Delivery details will use the published page copy.', error.message); }
  });
})();
