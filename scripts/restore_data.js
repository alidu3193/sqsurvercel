async function test() {
  const baseUrl = 'http://127.0.0.1:8787';
  
  // Login
  const loginRes = await fetch(baseUrl + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Origin': baseUrl },
    body: JSON.stringify({ login: 'testmaster', password: 'password123456' }),
    credentials: 'include'
  });
  const cookie = loginRes.headers.get('set-cookie');
  
  // Restore original data
  const restoreRes = await fetch(baseUrl + '/api/references/restore', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Cookie': cookie, 'Origin': baseUrl },
    credentials: 'include',
    body: JSON.stringify({
      references: [
        { reference: 'LEG-1', designation: 'Legacy One', type: 'F1H' },
        { reference: 'LEG2', designation: 'Legacy Two', type: 'F2H' }
      ]
    })
  });
  
  console.log('Restore status:', restoreRes.status);
  const restoreData = await restoreRes.json();
  console.log('Restore response:', JSON.stringify(restoreData, null, 2));
  
  // Verify
  const refRes = await fetch(baseUrl + '/api/references', {
    method: 'GET', headers: { 'Cookie': cookie, 'Origin': baseUrl }, credentials: 'include'
  });
  const refData = await refRes.json();
  console.log('\nReferences after restore:', JSON.stringify(refData, null, 2));
}
test();