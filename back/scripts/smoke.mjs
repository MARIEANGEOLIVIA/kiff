// Smoke test against a running API: node scripts/smoke.mjs [apiUrl]. Uses the demo account (npm run db:seed).
const A = process.argv[2] || 'http://localhost:3000/api/v1';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const t0 = Date.now();
const step = async (label, fn) => {
  const t = Date.now();
  const out = await fn();
  console.log(`${label.padEnd(26)} ${String(Date.now() - t).padStart(5)} ms  ${out ?? ''}`);
  return out;
};
const call = async (method, path, { token, body, form, cookie, expect = [200, 201, 204] } = {}) => {
  const headers = { Origin: 'http://localhost:5173' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(A + path, { method, headers, body: form ?? (body ? JSON.stringify(body) : undefined) });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!expect.includes(res.status)) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(data)}`);
  return { res, data };
};

const login = await step('login demo', async () => {
  const { res, data } = await call('POST', '/auth/login', { body: { identifier: 'demo@kiff.app', password: 'KiffDemo2026' } });
  return { token: data.accessToken, cookie: res.headers.get('set-cookie').split(';')[0], name: data.user.firstName };
});
const token = login.token;
await step('GET /users/me', async () => (await call('GET', '/users/me', { token })).data.handle);
await step('GET /posts', async () => `${(await call('GET', '/posts', { token })).data.items.length} posts`);
await step('GET /friends', async () => { const d = (await call('GET', '/friends', { token })).data; return `${d.friends.length} amis, ${d.requests.length} demandes`; });
await step('GET /stories', async () => `${(await call('GET', '/stories', { token })).data.length} stories`);
await step('GET /loops', async () => `${(await call('GET', '/loops', { token })).data.items.length} loops`);
await step('GET /events', async () => `${(await call('GET', '/events', { token })).data.length} events`);
const url = await step('POST /media', async () => {
  const form = new FormData();
  form.append('file', new Blob([PNG], { type: 'image/png' }), 'p.png');
  return (await call('POST', '/media', { token, form })).data.url;
});
await step('GET media file', async () => (await fetch(url)).status);
const post = await step('POST /posts', async () => (await call('POST', '/posts', { token, body: { text: 'Smoke test', photos: [url] } })).data.id);
await step('PUT reaction', async () => JSON.stringify((await call('PUT', `/posts/${post}/reaction`, { token, body: { type: 'fire' } })).data));
await step('POST comment', async () => (await call('POST', `/posts/${post}/comments`, { token, body: { text: 'top' } })).data.text);
await step('DELETE post', async () => (await call('DELETE', `/posts/${post}`, { token })).res.status);
await step('media file after delete', async () => (await fetch(url)).status);
await step('POST /auth/refresh', async () => (await call('POST', '/auth/refresh', { cookie: login.cookie })).res.status);
console.log(`total ${Date.now() - t0} ms`);
