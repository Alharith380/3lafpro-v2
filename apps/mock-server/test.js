const test = require('node:test'), assert = require('node:assert'), { spawn } = require('node:child_process');
const spec = require('./contract')('ENDPOINTS.md');
test('الـ mock مقابل العقد', async (t) => {
  const p = spawn('node', ['dist/main.js'], { env: { ...process.env, PORT: '3999' } });
  t.after(() => p.kill());
  await new Promise(r => setTimeout(r, 2000));
  const call = async (key, headers = {}, body) => {
    const [method, path] = key.split(' ');
    const r = await fetch('http://localhost:3999/api/v1' + path.replace(/:\w+/g, 'o_1'), { method, headers: { 'content-type': 'application/json', ...headers }, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) });
    return [r.status, await r.json()];
  };
  const bad = [];
  for (const [code, status] of Object.entries(spec.errors)) {
    const [s, j] = await call('GET /health', { 'mock-error': code });
    if (s !== status || j.error?.code !== code) bad.push(`error ${code}`);
  }
  let n = 0;
  for (const [key, r] of Object.entries(spec.routes)) {
    const role = r.roles?.[0];
    const who = /\/orders\/:id\/(accept|reject|deliver)$/.test(key) ? "TRADER" : role;
    const headers = { 'x-mock-signature': 'mock', ...(who && { authorization: `Bearer mock-${who.toLowerCase()}` }), 'idempotency-key': `k${n++}` };
    const body = Object.fromEntries(r.required.map(f => [f, 'x']));
    Object.assign(body, { code: '123456', otpCode: '123456', mimeType: 'image/png', sizeBytes: 1, confirm: false }, ...Object.entries({ unit: 'KG', paymentMode: 'CASH', deliveryMethod: 'PICKUP', platform: 'ios' }).filter(([k]) => r.required.includes(k)).map(([k, v]) => ({ [k]: v })));
    const [s, j] = await call(key, headers, body);
    if (s >= 300 || !j.success) { bad.push(`${key} → ${s} ${j.error?.code}`); continue; }
    const data = Array.isArray(j.data) ? j.data[0] : j.data;
    const missing = data ? r.data.filter(k => !(k in data)) : [];
    if (missing.length) bad.push(`${key} ينقص ${missing}`);
    if (r.roles && (await call(key, {}, body))[0] !== 401) bad.push(`${key} بلا توكن`);
    if (key.startsWith('POST') && headers['idempotency-key'] && (await call(key, headers, { ...body, extra: 1 }))[1].error?.code === 'IDEMPOTENCY_CONFLICT') {
      const again = await call(key, headers, body);
      if (JSON.stringify(again[1]) !== JSON.stringify(j)) bad.push(`${key} replay`);
    }
  }
  console.log('routes', n, 'errors', Object.keys(spec.errors).length);
  assert.deepStrictEqual(bad, []);
});
test('السلوك التفصيلي', async (t) => {
  const p = spawn('node', ['dist/main.js'], { env: { ...process.env, PORT: '3997' } });
  t.after(() => p.kill());
  await new Promise(r => setTimeout(r, 2000));
  const call = async (method, path, role, body, extra = {}) => {
    const r = await fetch('http://localhost:3997/api/v1' + path, { method, headers: { 'content-type': 'application/json', 'idempotency-key': path + role, ...(role && { authorization: `Bearer mock-${role}` }), ...extra }, body: body && JSON.stringify(body) });
    const text = await r.text();
    return text.startsWith('{') ? JSON.parse(text) : text;
  };
  assert.deepStrictEqual(Object.keys((await call('GET', '/admin/settings', 'admin')).data), Object.keys(spec.settings));
  assert.ok((await call('GET', '/wallet', 'farmer', undefined, { 'mock-error': 'WITHDRAWAL_LOCKED' })).error.details.unlockAt);
  assert.strictEqual((await call('GET', '/listings?maxPriceSyp=1', 'farmer')).meta.total, 0);
  assert.match(await call('GET', '/investor/statement?format=csv', 'investor'), /^id,type/);
  const order = { listingId: 'l_2', quantity: 1, paymentMode: 'CASH', deliveryMethod: 'PICKUP' };
  assert.strictEqual((await call('POST', '/orders', 'farmer', order)).error.code, 'MILK_RULE_VIOLATION');
  assert.strictEqual((await call('POST', '/orders/o_1/accept', 'farmer', {})).error.code, 'NOT_FOUND');
});
