async function testApi() {
  const baseUrl = 'http://127.0.0.1:8787';
  
  // Login
  const loginRes = await fetch(baseUrl + '/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Origin': baseUrl
    },
    body: JSON.stringify({ login: 'testmaster', password: 'password123456' }),
    credentials: 'include'
  });
  
  const loginData = await loginRes.json();
  const cookie = loginRes.headers.get('set-cookie');
  console.log('Login:', loginData.user.role);
  
  // Test import with replace=true
  const importRes = await fetch(baseUrl + '/api/references/import', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': cookie,
      'Origin': baseUrl
    },
    credentials: 'include',
    body: JSON.stringify({
      references: [
        { reference: 'NEW001', designation: 'New Reference 1', type: 'TYPE1' },
        { reference: 'NEW002', designation: 'New Reference 2', type: 'TYPE2' }
      ],
      replace: true
    })
  });
  
  console.log('\nImport (replace) status:', importRes.status);
  const importData = await importRes.json();
  console.log('Import response:', JSON.stringify(importData, null, 2));
  
  // Check references after
  const refRes = await fetch(baseUrl + '/api/references', {
    method: 'GET',
    headers: { 'Cookie': cookie, 'Origin': baseUrl },
    credentials: 'include'
  });
  
  console.log('\nReferences after import:');
  const refData = await refRes.json();
  console.log(JSON.stringify(refData, null, 2));
  
  // Test restore
  const restoreRes = await fetch(baseUrl + '/api/references/restore', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Cookie': cookie, 'Origin': baseUrl },
    credentials: 'include',
    body: JSON.stringify({ references: [{ reference: 'RESTORED', designation: 'Restored Ref', type: 'REST' }] })
  });
  
  console.log('\nRestore status:', restoreRes.status);
  const restoreData = await restoreRes.json();
  console.log('Restore response:', JSON.stringify(restoreData, null, 2));
  
  // Check references after restore
  const refRes2 = await fetch(baseUrl + '/api/references', {
    method: 'GET',
    headers: { 'Cookie': cookie, 'Origin': baseUrl },
    credentials: 'include'
  });
  
  console.log('\nReferences after restore:');
  const refData2 = await refRes2.json();
  console.log(JSON.stringify(refData2, null, 2));
  
  // Test history
  const historyRes = await fetch(baseUrl + '/api/references/history', {
    method: 'GET',
    headers: { 'Cookie': cookie, 'Origin': baseUrl },
    credentials: 'include'
  });
  
  console.log('\nHistory status:', historyRes.status);
  const historyData = await historyRes.json();
  console.log('History response:', JSON.stringify(historyData, null, 2));
}

testApi().catch(console.error);