async function fetchPage() {
  const res = await fetch('http://127.0.0.1:8787/');
  const text = await res.text();
  console.log('Status:', res.status);
  console.log('Length:', text.length);
  console.log('First 500 chars:', text.slice(0, 500));
  console.log('\n--- Looking for script tags ---');
  const scriptMatches = text.match(/<script[^>]*>/g) || [];
  scriptMatches.forEach(s => console.log(s));
}
fetchPage().catch(console.error);