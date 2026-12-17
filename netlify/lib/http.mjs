export const json = (statusCode, body, headers = {}) => ({
  statusCode,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  body: JSON.stringify(body)
});
export const parseBody = event => {
  if (!event.body) return {};
  try { return JSON.parse(event.body); } catch { throw new Error('The request body is not valid JSON.'); }
};
export const text = (value, max = 500) => String(value ?? '').trim().slice(0, max);
export const required = (value, label) => {
  const result = text(value, 500);
  if (!result) throw new Error(`${label} is required.`);
  return result;
};
export const fail = (error, status = 400) => json(status, { error: error?.message || 'Something went wrong.' });
export const methodNotAllowed = methods => json(405, { error: 'Method not allowed.' }, { Allow: methods.join(', ') });
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
