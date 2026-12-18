// Dev only: drives the API like a wallet would, against a local server on the local test chain.
const { Transaction, Keypair } = require('@solana/web3.js');
const bs58 = require('bs58');
const assert = require('assert');
const BASE = process.env.BASE || 'http://localhost:3000';
const visitor = Keypair.fromSecretKey(bs58.decode(process.env.VISITOR_SECRET));
const poor = Keypair.fromSecretKey(bs58.decode(process.env.POOR_SECRET));
const call = async (p, b) => { const r = await fetch(BASE + '/api/' + p, b ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) } : {}); return { status: r.status, j: await r.json() }; };
const signSend = async (b64) => { const tx = Transaction.from(Buffer.from(b64, 'base64')); tx.partialSign(visitor); return (await call('send', { tx: tx.serialize().toString('base64') })).j.signature; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(sig) { for (let i = 0; i < 30; i++) { const { j } = await call('confessions?refresh=1'); const c = j.items.find((x) => x.sig === sig); if (c) return c; await sleep(1000); } throw new Error('never appeared ' + sig); }

(async () => {
  const cfg = (await call('config')).j; console.log('config', cfg);
  const me = visitor.publicKey.toBase58();
  const base = 167 + (await call('confessions?refresh=1')).j.items.length;
  // 1. confess paying SOL, with tip address
  let r = await call('confess', { payer: me, text: 'I test in production. Ünïcödé ok? 🙏', tip: me, currency: 'sol', units: 3 });
  assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(r.j.amount, 0.0003);
  const c1 = await until(await signSend(r.j.tx)); console.log('sol confession', c1);
  assert.equal(c1.id, base + 1); assert.equal(c1.tip, me); assert.equal(c1.paid.currency, 'sol');
  // 2. confess paying tokens (first time creates the penance token account)
  r = await call('confess', { payer: me, text: 'Second sin, paid in coins.\nWith a newline.', currency: 'token', units: 5 });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  const c2 = await until(await signSend(r.j.tx)); console.log('token confession', c2);
  assert.equal(c2.id, base + 2); assert.equal(c2.paid.currency, 'token'); assert.equal(c2.paid.amount, 5000);
  // 3. again with tokens (account exists now)
  r = await call('confess', { payer: me, text: 'x'.repeat(500), currency: 'token', units: 1 });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  const c3 = await until(await signSend(r.j.tx)); assert.equal(c3.id, base + 3); assert.equal(c3.text.length, 500);
  // 4. too long in bytes, blank, bad tip
  r = await call('confess', { payer: me, text: '😈'.repeat(200), currency: 'sol', units: 1 }); assert.equal(r.status, 400); console.log('long:', r.j.error);
  r = await call('confess', { payer: me, text: '   ', currency: 'sol', units: 1 }); assert.equal(r.status, 400);
  r = await call('confess', { payer: me, text: 'hi', tip: 'nope', currency: 'sol', units: 1 }); assert.equal(r.status, 400);
  // 5. likes: once per visitor
  assert.equal((await call('react', { id: c1.id, kind: 'like' })).j.counted, true);
  assert.equal((await call('react', { id: c1.id, kind: 'like' })).j.counted, false);
  assert.equal((await call('react', { id: 5, kind: 'me' })).j.counted, true);
  let l = (await call('confessions')).j; assert.equal(l.likes[c1.id], 1); assert.equal(l.me['5'], 1);
  // 6. tip
  r = await call('tip', { payer: me, to: c1.sig ? poor.publicKey.toBase58() : '', currency: 'token', amount: 42 });
  assert.equal(r.status, 200, JSON.stringify(r.j)); console.log('tip sig', await signSend(r.j.tx));
  // 7. faucet: empty wallet refused, funded wallet ok, second time refused
  r = await call('faucet', { address: poor.publicKey.toBase58() }); assert.equal(r.status, 400); console.log('poor faucet:', r.j.error);
  r = await call('faucet', { address: me }); assert.equal(r.status, 200, JSON.stringify(r.j)); console.log('faucet', r.j);
  r = await call('faucet', { address: me }); assert.equal(r.status, 429); console.log('again:', r.j.error);
  console.log('faucet status', (await call('faucet')).j);
  // 8. admin hides spam
  r = await call('admin', { token: 'local-admin', id: c3.id }); assert.equal(r.status, 200);
  l = (await call('confessions?refresh=1')).j; assert.ok(!l.items.find((x) => x.id === c3.id));
  await call('admin', { token: 'local-admin', id: c3.id, hide: false });
  console.log('ALL API TESTS PASSED');
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
