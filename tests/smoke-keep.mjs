// Run by .github/workflows/try-image.yml after recreating the container: the user and what was saved are still there
const u = 'http://127.0.0.1:8080';
const r = await fetch(`${u}/api/enter`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"id":"test","password":"for-testing-1"}' });
if (r.status !== 204) throw new Error(`It does not let in: ${r.status}`);
const v = await (await fetch(`${u}/houses/sample/api/variants`, { headers: { cookie: r.headers.get('set-cookie').split(';')[0] } })).json();
if (!v.some((x) => x.id === 'test')) throw new Error(`It does not keep the variants: ${JSON.stringify(v)}`);
