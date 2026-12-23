// Run by .github/workflows/try-image.yml inside the container, with the code of the logs in CODE
const u = 'http://127.0.0.1:8080';
const type = { 'content-type': 'application/json' };
const html = await (await fetch(`${u}/houses/sample/`)).text();
if (!html.includes('Dollhaus')) throw new Error('It does not serve the web');
if (html.includes('"spaces"')) throw new Error('It shows the house before logging in');
const r = await fetch(`${u}/api/set-up`, { method: 'POST', headers: type, body: JSON.stringify({ code: process.env.CODE, id: 'test', name: 'Test', password: 'for-testing-1' }) });
if (r.status !== 204) throw new Error(`It does not create the first user: ${r.status} ${await r.text()}`);
const cookie = r.headers.get('set-cookie').split(';')[0];
if (!(await (await fetch(`${u}/houses/sample/`, { headers: { cookie } })).text()).includes('"spaces":{"home"')) throw new Error('It does not open the sample house');
const s = await fetch(`${u}/houses/sample/api/variants/test`, { method: 'PUT', headers: { ...type, cookie }, body: '{"id":"test"}' });
if (s.status !== 204) throw new Error(`It does not save: ${s.status}`);
