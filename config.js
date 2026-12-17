/* Front-end settings only. Secret keys belong in Netlify environment variables. */
window.SHOPSEY_CONFIG = {
  currency: 'GHS',
  processingFeeRate: 0.0295,
  paymentsEndpoint: '/.netlify/functions/create-payment',
  confirmationEndpoint: '/.netlify/functions/verify-payment'
};
