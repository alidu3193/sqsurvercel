async function testPermissions() {
  const baseUrl = 'http://127.0.0.1:8787';
  
  // Login as operator
  const loginRes = await fetch(baseUrl + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Origin': baseUrl },
    body: JSON.stringify({ login: 'op1', password: 'password123456' }),
    credentials: 'include'
  });
  
  const loginData = await loginRes.json();
  const cookie = loginRes.headers.get('set-cookie');
  console.log('Operator login:', loginData.user.role);
  
  // Test read endpoints (should work)
  const refRes = await fetch(baseUrl + '/api/references', {
    method: 'GET', headers: { 'Cookie': cookie, 'Origin': baseUrl }, credentials: 'include'
  });
  console.log('\nGET /api/references (operator):', refRes.status);
  
  const searchRes = await fetch(baseUrl + '/api/references/search?q=LEG', {
    method: 'GET', headers: { 'Cookie': cookie, 'Origin': baseUrl }, credentials: 'include'
  });
  console.log('GET /api/references/search (operator):', searchRes.status);
  
  const lookupRes = await fetch(baseUrl + '/api/references/lookup?reference=LEG-1', {
    method: 'GET', headers: { 'Cookie': cookie, 'Origin': baseUrl }, credentials: 'include'
  });
  console.log('GET /api/references/lookup (operator):', lookupRes.status);
  
  // Test write endpoints (should fail with 403)
  const importRes = await fetch(baseUrl + '/api/references/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Cookie': cookie, 'Origin': baseUrl },
    credentials: 'include',
    body: JSON.stringify({ references: [{ reference: 'TEST', designation: 'Test', type: 'T' }] })
  });
  console.log('\nPOST /api/references/import (operator):', importRes.status, await importRes.json());
  
  const restoreRes = await fetch(baseUrl + '/api/references/restore', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Cookie': cookie, 'Origin': baseUrl },
    credentials: 'include',
    body: JSON.stringify({ references: [{ reference: 'TEST', designation: 'Test', type: 'T' }] })
  });
  console.log('POST /api/references/restore (operator):', restoreRes.status, await restoreRes.json());
  
  const historyRes = await fetch(baseUrl + '/api/references/history', {
    method: 'GET', headers: { 'Cookie': cookie, 'Origin': baseUrl }, credentials: 'include'
  });
  console.log('GET /api/references/history (operator):', historyRes.status, await historyRes.json());
  
  // Test unauthenticated access
  console.log('\n--- Unauthenticated ---');
  const unauthRes = await fetch(baseUrl + '/api/references', { method: 'GET' });
  console.log('GET /api/references (no auth):', unauthRes.status, await unauthRes.json());
}

testPermissions().catch(console.error);