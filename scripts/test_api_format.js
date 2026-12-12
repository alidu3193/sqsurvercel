async function test() {
  try {
    // Login
    const loginRes = await fetch('http://127.0.0.1:8787/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Origin': 'http://127.0.0.1:8787' },
      body: JSON.stringify({ login: 'testmaster', password: 'password123456' }),
      credentials: 'include'
    });
    const cookie = loginRes.headers.get('set-cookie');
    
    // Test /api/references
    const refRes = await fetch('http://127.0.0.1:8787/api/references', {
      method: 'GET', headers: { 'Cookie': cookie, 'Origin': 'http://127.0.0.1:8787' }, credentials: 'include'
    });
    const refData = await refRes.json();
    console.log('/api/references:', JSON.stringify(refData, null, 2));
    
    // Test /api/references/search
    const searchRes = await fetch('http://127.0.0.1:8787/api/references/search?q=LEG', {
      method: 'GET', headers: { 'Cookie': cookie, 'Origin': 'http://127.0.0.1:8787' }, credentials: 'include'
    });
    const searchData = await searchRes.json();
    console.log('\n/api/references/search:', JSON.stringify(searchData, null, 2));
    
    // Test /api/references/lookup
    const lookupRes = await fetch('http://127.0.0.1:8787/api/references/lookup?reference=LEG-1', {
      method: 'GET', headers: { 'Cookie': cookie, 'Origin': 'http://127.0.0.1:8787' }, credentials: 'include'
    });
    const lookupData = await lookupRes.json();
    console.log('\n/api/references/lookup:', JSON.stringify(lookupData, null, 2));
  } catch (e) {
    console.error('Error:', e.message);
  }
}
test();