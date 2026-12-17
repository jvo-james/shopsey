(() => {
  const form = document.getElementById('contact-form');
  if (!form) return;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const feedback = document.getElementById('contact-feedback');
    const button = document.getElementById('contact-submit');
    if (!form.reportValidity()) return;
    button.disabled = true;
    button.innerHTML = 'Sending…';
    feedback.textContent = '';
    try {
      const payload = Object.fromEntries(new FormData(form).entries());
      const response = await fetch('/.netlify/functions/contact-message', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Your message could not be sent. Please try again.');
      feedback.textContent = 'Thank you. Your message has been sent to SHOP SEY.';
      form.reset();
    } catch (error) {
      feedback.textContent = error.message || 'Please try again or contact us on WhatsApp.';
    } finally {
      button.disabled = false;
      button.innerHTML = 'Send message <i class="fa-solid fa-arrow-right-long"></i>';
    }
  });
})();
