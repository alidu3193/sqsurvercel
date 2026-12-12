async function test() {
  try {
    // First login
    const loginRes = await fetch('http://127.0.0.1:8787/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Origin': 'http://127.0.0.1:8787' },
      body: JSON.stringify({ login: 'testmaster', password: 'password123456' }),
      credentials: 'include'
    });
    console.log('Login status:', loginRes.status);
    const cookie = loginRes.headers.get('set-cookie');
    console.log('Cookie:', cookie);
    
    // Then test /api/data
    const dataRes = await fetch('http://127.0.0.1:8787/api/data', {
      method: 'GET',
      headers: { 'Cookie': cookie, 'Origin': 'http://127.0.0.1:8787' },
      credentials: 'include'
    });
    console.log('\nData status:', dataRes.status);
    const data = await dataRes.json();
    console.log('Data:', JSON.stringify(data, null, 2).slice(0, 500));
  } catch (e) {
    console.error('Error:', e.message);
  }
}
test();