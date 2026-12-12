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
  
  console.log('Login status:', loginRes.status);
  const loginData = await loginRes.json();
  console.log('Login response:', loginData);
  
  // Get cookie
  const cookie = loginRes.headers.get('set-cookie');
  console.log('Cookie:', cookie);
  
  // Test references API
  const refRes = await fetch(baseUrl + '/api/references', {
    method: 'GET',
    headers: {
      'Cookie': cookie,
      'Origin': baseUrl
    },
    credentials: 'include'
  });
  
  console.log('\nReferences API status:', refRes.status);
  const refData = await refRes.json();
  console.log('References response:', JSON.stringify(refData, null, 2));
  
  // Test search
  const searchRes = await fetch(baseUrl + '/api/references/search?q=test', {
    method: 'GET',
    headers: {
      'Cookie': cookie,
      'Origin': baseUrl
    },
    credentials: 'include'
  });
  
  console.log('\nSearch API status:', searchRes.status);
  const searchData = await searchRes.json();
  console.log('Search response:', JSON.stringify(searchData, null, 2));
  
  // Test lookup
  const lookupRes = await fetch(baseUrl + '/api/references/lookup?reference=TEST', {
    method: 'GET',
    headers: {
      'Cookie': cookie,
      'Origin': baseUrl
    },
    credentials: 'include'
  });
  
  console.log('\nLookup API status:', lookupRes.status);
  const lookupData = await lookupRes.json();
  console.log('Lookup response:', JSON.stringify(lookupData, null, 2));
  
  // Test import (master only)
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
      replace: false
    })
  });
  
  console.log('\nImport API status:', importRes.status);
  const importData = await importRes.json();
  console.log('Import response:', JSON.stringify(importData, null, 2));
}

testApi().catch(console.error);