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
  
  // Test lookup
  const lookupRes = await fetch(baseUrl + '/api/references/lookup?reference=LEG-1', {
    method: 'GET', headers: { 'Cookie': cookie, 'Origin': baseUrl }, credentials: 'include'
  });
  const lookupData = await lookupRes.json();
  console.log('Lookup response:', JSON.stringify(lookupData, null, 2));
  
  // Test search
  const searchRes = await fetch(baseUrl + '/api/references/search?q=LEG', {
    method: 'GET', headers: { 'Cookie': cookie, 'Origin': baseUrl }, credentials: 'include'
  });
  const searchData = await searchRes.json();
  console.log('\nSearch response:', JSON.stringify(searchData, null, 2));
}
test();