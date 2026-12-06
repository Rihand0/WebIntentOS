import assert from 'node:assert/strict';
import 'dotenv/config';
const base = process.env.BASE_URL || 'http://127.0.0.1:3099';
const post = (path, body, cookie, origin = base) => fetch(base + path, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, ...(cookie ? { Cookie: cookie } : {}) },
  body: JSON.stringify(body),
});
const get = (path, cookie) => fetch(base + path, { headers: cookie ? { Cookie: cookie } : {}, redirect: 'manual' });
const credentials = role => ({
  email: process.env['AUTH_TEST_' + role.toUpperCase() + '_EMAIL'],
  password: process.env['AUTH_TEST_' + role.toUpperCase() + '_PASSWORD'],
});
const login = async role => {
  const creds = credentials(role);
  assert.ok(creds.email && creds.password, 'Missing test credentials');
  const response = await post('/api/auth/sign-in/email', {...creds, role: 'admin'});
  assert.equal(response.status, 200, await response.clone().text());
  const cookie = response.headers.getSetCookie().map(v => v.split(';')[0]).join('; ');
  assert.ok(cookie && response.headers.get('set-cookie').includes('HttpOnly'));
  const session = await get('/api/auth/session', cookie);
  assert.equal((await session.json()).session.role, role);
  return cookie;
};
assert.ok([303,307,308].includes((await get('/payments')).status));
for (const path of ['/api/products','/api/orders','/api/payments','/api/payments/PAY-1003','/api/reports','/api/reports/no-id/csv','/api/history','/api/auth/session']) {
  assert.equal((await get(path)).status, 401, path);
}
for (const path of ['/api/intent/plan','/api/intent/execute','/api/reports','/api/payments/PAY-1005/refund','/api/payments/PAY-1003/retry']) {
  assert.equal((await post(path, {})).status, 401, path);
}
assert.equal((await post('/api/auth/session', {role:'admin'})).status, 405);
assert.equal((await post('/api/auth/sign-up/email', {email:'blocked@example.test',password:'not-created-test-password',name:'Blocked',role:'admin'})).status,404);
assert.equal((await post('/api/auth/sign-in/email', {...credentials('viewer'),password:'incorrect-password'})).status,401);
const viewer = await login('viewer');
const analyst = await login('analyst');
const admin = await login('admin');
assert.equal((await get('/api/products',viewer)).status,200);
assert.equal((await get('/api/reports/no-id/csv',viewer)).status,403);
assert.equal((await post('/api/reports', {},viewer)).status,403);
assert.equal((await post('/api/payments/PAY-1005/refund',{role:'admin'},viewer)).status,403);
assert.equal((await post('/api/payments/PAY-1003/retry',{},analyst)).status,403);
assert.equal((await post('/api/intent/plan',{intent:'Compare products'},admin,'https://wrong.example')).status,403);
assert.equal((await get('/api/reports/no-id/csv',analyst)).status,404);
assert.equal((await get('/api/products','webintent_session=fake')).status,401);
assert.equal((await post('/api/auth/sign-out',{},viewer)).status,200);
assert.equal((await get('/api/products',viewer)).status,401);
console.log('Authentication and role authorization checks passed.');
