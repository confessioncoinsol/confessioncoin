// Everything that talks to Solana: building penance/tip transactions, reading confessions back, the faucet.
const {
  Connection, PublicKey, Transaction, TransactionInstruction, SystemProgram,
  ComputeBudgetProgram, Keypair, LAMPORTS_PER_SOL,
} = require('@solana/web3.js');
const {
  getAssociatedTokenAddressSync, createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction, getMint, TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID,
} = require('@solana/spl-token');
const bs58 = require('bs58');
const cfg = require('./config');
const store = require('./store');

const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
const TX_MAX = 1232;
const PRIORITY = parseInt(process.env.PRIORITY_MICROLAMPORTS || '50000', 10);

let _conn;
const conn = () => (_conn = _conn || new Connection(cfg.RPC_URL, 'confirmed'));
const penance = () => new PublicKey(cfg.PENANCE_ADDRESS);

function pubkey(s, what) {
  try { const k = new PublicKey(String(s || '').trim()); return k; }
  catch (e) { const err = new Error('Invalid ' + (what || 'address') + '.'); err.status = 400; throw err; }
}
const fail = (msg, status) => { const e = new Error(msg); e.status = status || 400; return e; };

let _mint = null;
async function mintInfo() {
  if (!cfg.TOKEN_MINT) return null;
  if (_mint && _mint.address === cfg.TOKEN_MINT) return _mint;
  const address = new PublicKey(cfg.TOKEN_MINT);
  const acc = await conn().getAccountInfo(address);
  if (!acc) throw fail('Token mint not found on ' + cfg.CLUSTER + '.', 500);
  const programId = acc.owner.equals(TOKEN_2022_PROGRAM_ID) ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID;
  const m = await getMint(conn(), address, 'confirmed', programId);
  _mint = { address: cfg.TOKEN_MINT, pk: address, programId, decimals: m.decimals };
  return _mint;
}

const memoIx = (text) => new TransactionInstruction({ programId: MEMO_PROGRAM_ID, keys: [], data: Buffer.from(text, 'utf8') });
const budgetIxs = (units) => [
  ComputeBudgetProgram.setComputeUnitLimit({ units: units || 200000 }),
  ComputeBudgetProgram.setComputeUnitPrice({ microLamports: PRIORITY }),
];

// amount in whole units of the currency (SOL or tokens) -> transfer instructions to `to`
async function payIxs(from, to, currency, amount) {
  if (currency === 'sol') {
    const lamports = Math.round(amount * LAMPORTS_PER_SOL);
    if (!(lamports > 0)) throw fail('Invalid amount.');
    return [SystemProgram.transfer({ fromPubkey: from, toPubkey: to, lamports })];
  }
  const m = await mintInfo();
  if (!m) throw fail('The ' + cfg.TOKEN_SYMBOL + ' token is not launched yet. Please pay with SOL.');
  const raw = BigInt(Math.round(amount * 10 ** m.decimals));
  if (!(raw > 0n)) throw fail('Invalid amount.');
  const src = getAssociatedTokenAddressSync(m.pk, from, true, m.programId);
  const dst = getAssociatedTokenAddressSync(m.pk, to, true, m.programId);
  const srcAcc = await conn().getTokenAccountBalance(src).catch(() => null);
  if (!srcAcc || BigInt(srcAcc.value.amount) < raw) throw fail('Not enough ' + cfg.TOKEN_SYMBOL + ' in your wallet. You need ' + amount + ' ' + cfg.TOKEN_SYMBOL + '.');
  const ixs = [];
  if (!(await conn().getAccountInfo(dst))) ixs.push(createAssociatedTokenAccountIdempotentInstruction(from, dst, to, m.pk, m.programId));
  ixs.push(createTransferCheckedInstruction(src, m.pk, dst, from, raw, m.decimals, [], m.programId));
  return ixs;
}

// build with a generous compute limit, simulate, then shrink the limit to what it really needs (+20%)
async function finish(tx, payer) {
  const { blockhash, lastValidBlockHeight } = await conn().getLatestBlockhash('confirmed');
  tx.feePayer = payer;
  tx.recentBlockhash = blockhash;
  tx.instructions[0] = ComputeBudgetProgram.setComputeUnitLimit({ units: 1400000 });
  const sim = await conn().simulateTransaction(tx).catch((e) => ({ value: { err: e.message } }));
  if (sim.value.err) {
    const logs = (sim.value.logs || []).join(' ');
    if (/insufficient (lamports|funds)/i.test(logs) || /"InsufficientFunds"/.test(JSON.stringify(sim.value.err))) throw fail('Not enough SOL in your wallet to pay the penance and network fee.');
    const rent = sim.value.err && sim.value.err.InsufficientFundsForRent;
    if (rent) {
      const acct = tx.compileMessage().accountKeys[rent.account_index];
      if (acct && acct.equals(penance())) throw fail('The confession wallet is not open yet.  Please try again later.', 503);
      if (rent.account_index === 0) throw fail('Not enough SOL in your wallet to pay the penance and network fee.');
      throw fail('That address has no SOL yet, so the first payment to it must be at least 0.00089 SOL.');
    }
    if (JSON.stringify(sim.value.err).includes('AccountNotFound')) throw fail('Your wallet has no SOL yet. Add a little SOL to pay the network fee.');
    console.error('simulation failed', sim.value.err, logs);
    throw fail('This transaction would fail on the network. Please try again later.');
  }
  tx.instructions[0] = ComputeBudgetProgram.setComputeUnitLimit({ units: Math.ceil((sim.value.unitsConsumed || 200000) * 1.2) + 1000 });
  const bytes = tx.serialize({ requireAllSignatures: false, verifySignatures: false });
  if (bytes.length > TX_MAX) throw fail('Your confession is too long to fit in one Solana transaction. Please shorten it.');
  return { tx: bytes.toString('base64'), lastValidBlockHeight };
}

function cleanText(t) {
  return String(t || '').replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
}

// penance amount: 1-5 units (random, picked by the page as in 2014)
function penanceAmount(currency, units) {
  units = Math.max(1, Math.min(5, parseInt(units, 10) || 1));
  const unit = currency === 'sol' ? cfg.PENANCE_SOL_UNIT : cfg.PENANCE_TOKEN_UNIT;
  return +(units * unit).toFixed(9);
}

async function buildConfession({ payer, text, tip, currency, units }) {
  const from = pubkey(payer, 'wallet');
  currency = currency === 'token' ? 'token' : 'sol';
  text = cleanText(text);
  if (!text) throw fail('Please enter a confession!');
  if ([...text].length > cfg.MAX_CONFESSION_SIZE) text = [...text].slice(0, cfg.MAX_CONFESSION_SIZE).join('');
  if (Buffer.byteLength(text) > cfg.MAX_MEMO_BYTES) throw fail('Your confession is too long to fit in one Solana transaction. Please shorten it.');
  tip = String(tip || '').trim();
  if (tip) tip = pubkey(tip, 'tip address (it must be a Solana address)').toBase58();
  const amount = penanceAmount(currency, units);
  const tx = new Transaction();
  tx.add(...budgetIxs());
  tx.add(...(await payIxs(from, penance(), currency, amount)));
  tx.add(memoIx(text));
  if (tip) tx.add(memoIx('tip:' + tip));
  return Object.assign(await finish(tx, from), { amount, currency });
}

async function buildTip({ payer, to, currency, amount }) {
  const from = pubkey(payer, 'wallet');
  const dest = pubkey(to, 'tip address');
  currency = currency === 'token' ? 'token' : 'sol';
  amount = parseFloat(amount);
  if (!(amount > 0) || amount > 1e12) throw fail('Please enter an amount.');
  const tx = new Transaction();
  tx.add(...budgetIxs());
  tx.add(...(await payIxs(from, dest, currency, amount)));
  return finish(tx, from);
}

async function sendSigned(b64) {
  const raw = Buffer.from(String(b64 || ''), 'base64');
  if (!raw.length || raw.length > TX_MAX) throw fail('Bad transaction.');
  return conn().sendRawTransaction(raw, { skipPreflight: false, maxRetries: 5 });
}

// ---------------------------------------------------------------- reading confessions from the chain

const K = { list: 'cfn:list', lock: 'cfn:lock', cur: 'cfn:cursor:', hidden: 'cfn:hidden' };

function memosOf(tx) {
  const out = [];
  const ixs = (tx.transaction.message.instructions || []);
  ixs.forEach((ix) => {
    const pid = ix.programId && ix.programId.toBase58 ? ix.programId.toBase58() : String(ix.programId);
    if (pid !== MEMO_PROGRAM_ID.toBase58() && pid !== 'Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo') return;
    if (typeof ix.parsed === 'string') out.push(ix.parsed);
    else if (ix.data) { try { out.push(Buffer.from(bs58.decode(ix.data)).toString('utf8')); } catch (e) {} }
  });
  return out;
}

// returns a confession object if this transaction paid penance with a memo, else null
function parseConfession(sig, tx, mint) {
  if (!tx || !tx.meta || tx.meta.err) return null;
  const memos = memosOf(tx);
  let tip = '';
  const textParts = [];
  memos.forEach((m) => {
    const t = /^tip:\s*([1-9A-HJ-NP-Za-km-z]{32,44})\s*$/.exec(m);
    if (t && !tip) tip = t[1]; else textParts.push(m);
  });
  const text = cleanText(textParts.join('\n'));
  if (!text) return null;
  const keys = tx.transaction.message.accountKeys.map((k) => (k.pubkey ? k.pubkey.toBase58() : String(k)));
  const payer = keys[0];
  const me = cfg.PENANCE_ADDRESS;
  if (payer === me) return null; // our own transactions are not confessions
  let paid = null;
  const i = keys.indexOf(me);
  if (i > -1) {
    const sol = (tx.meta.postBalances[i] - tx.meta.preBalances[i]) / LAMPORTS_PER_SOL;
    if (sol + 1e-12 >= cfg.PENANCE_SOL_UNIT) paid = { currency: 'sol', amount: +sol.toFixed(9) };
  }
  if (!paid && mint) {
    const bal = (arr) => (arr || []).filter((b) => b.owner === me && b.mint === mint).reduce((s, b) => s + (b.uiTokenAmount.uiAmount || 0), 0);
    const tok = bal(tx.meta.postTokenBalances) - bal(tx.meta.preTokenBalances);
    if (tok + 1e-9 >= cfg.PENANCE_TOKEN_UNIT) paid = { currency: 'token', amount: +tok.toFixed(6) };
  }
  if (!paid) return null;
  return {
    sig, slot: tx.slot, ts: (tx.blockTime || Math.floor(Date.now() / 1000)) * 1000,
    text: [...text].slice(0, cfg.MAX_CONFESSION_SIZE).join(''), tip, paid,
  };
}

async function newSignatures(address, until) {
  const out = [];
  let before;
  for (let page = 0; page < 20; page++) {
    const batch = await conn().getSignaturesForAddress(address, { until: until || undefined, before, limit: 1000 }, 'confirmed');
    out.push(...batch);
    if (batch.length < 1000) break;
    before = batch[batch.length - 1].signature;
  }
  return out; // newest first
}

async function fetchParsed(sigs) {
  const out = [];
  for (let i = 0; i < sigs.length; i += 25) {
    const chunk = sigs.slice(i, i + 25);
    const txs = await conn().getParsedTransactions(chunk, { maxSupportedTransactionVersion: 0, commitment: 'confirmed' });
    out.push(...txs);
  }
  return out;
}

let memoryCache = { at: 0, list: null };
async function readList() {
  const raw = (await store.lrange(K.list, 0, -1)) || [];
  return raw.map((s) => { try { return JSON.parse(s); } catch (e) { return null; } }).filter(Boolean);
}

// pull any new penance transactions from the chain and give them the next confession numbers
async function sync() {
  const got = await store.set(K.lock, '1', 'NX', 'EX', 60);
  if (!got) return false;
  try {
    const mint = cfg.TOKEN_MINT ? await mintInfo().catch(() => null) : null;
    const watch = [penance()];
    if (mint) watch.push(getAssociatedTokenAddressSync(mint.pk, penance(), true, mint.programId));
    const seen = new Map();
    const cursors = {};
    for (const addr of watch) {
      const a = addr.toBase58();
      const until = await store.get(K.cur + a);
      const sigs = await newSignatures(addr, until);
      if (sigs.length) cursors[a] = sigs[0].signature;
      sigs.forEach((s, idx) => { if (!s.err && !seen.has(s.signature)) seen.set(s.signature, { slot: s.slot, idx }); });
    }
    if (!seen.size) { for (const a in cursors) await store.set(K.cur + a, cursors[a]); return true; }
    const existing = new Set((await readList()).map((c) => c.sig));
    const sigs = [...seen.keys()].filter((s) => !existing.has(s));
    // oldest first: lower slot first; inside a slot the RPC lists newest first, so higher idx is older
    sigs.sort((a, b) => seen.get(a).slot - seen.get(b).slot || seen.get(b).idx - seen.get(a).idx);
    const txs = await fetchParsed(sigs);
    const found = [];
    sigs.forEach((sig, i) => { const c = parseConfession(sig, txs[i], mint && mint.address); if (c) found.push(c); });
    if (found.length) {
      const count = (await readList()).length;
      found.forEach((c, i) => { c.id = cfg.LAST_ARCHIVED + count + i + 1; });
      await store.rpush(K.list, ...found.map((c) => JSON.stringify(c)));
    }
    for (const a in cursors) await store.set(K.cur + a, cursors[a]);
    memoryCache.at = 0;
    return true;
  } finally {
    await store.del(K.lock);
  }
}

async function confessions({ refresh } = {}) {
  if (refresh || Date.now() - memoryCache.at > 10000) {
    try { await sync(); } catch (e) { console.error('sync failed', e.message); }
    const hidden = new Set(((await store.smembers(K.hidden)) || []).map(Number));
    memoryCache = { at: Date.now(), list: (await readList()).filter((c) => !hidden.has(c.id)) };
  }
  return memoryCache.list || [];
}

// ---------------------------------------------------------------- faucet

let _faucet;
function faucetKey() {
  if (!cfg.FAUCET_SECRET) return null;
  if (!_faucet) {
    const s = cfg.FAUCET_SECRET.trim();
    _faucet = Keypair.fromSecretKey(s.startsWith('[') ? Uint8Array.from(JSON.parse(s)) : bs58.decode(s));
  }
  return _faucet;
}

async function faucetStatus() {
  const kp = faucetKey();
  const m = await mintInfo().catch(() => null);
  if (!kp || !m) return { ready: false };
  const ata = getAssociatedTokenAddressSync(m.pk, kp.publicKey, true, m.programId);
  const [bal, sol] = await Promise.all([
    conn().getTokenAccountBalance(ata).then((r) => r.value.uiAmount || 0).catch(() => 0),
    conn().getBalance(kp.publicKey).catch(() => 0),
  ]);
  return { ready: bal >= cfg.FAUCET_AMOUNT && sol > 0.003 * LAMPORTS_PER_SOL, address: kp.publicKey.toBase58(), tokens: bal, sol: sol / LAMPORTS_PER_SOL };
}

async function faucetDrip(address) {
  const kp = faucetKey();
  const m = await mintInfo().catch(() => null);
  if (!kp || !m) throw fail('The faucet is not open yet. Please check back after launch.', 503);
  const to = pubkey(address, 'address');
  const sol = await conn().getBalance(to);
  if (sol < cfg.FAUCET_MIN_SOL * LAMPORTS_PER_SOL) throw fail('Your wallet needs at least ' + cfg.FAUCET_MIN_SOL + ' SOL to use the faucet (to stop bots).');
  const raw = BigInt(Math.round(cfg.FAUCET_AMOUNT * 10 ** m.decimals));
  const src = getAssociatedTokenAddressSync(m.pk, kp.publicKey, true, m.programId);
  const dst = getAssociatedTokenAddressSync(m.pk, to, true, m.programId);
  const tx = new Transaction().add(
    ...budgetIxs(),
    createAssociatedTokenAccountIdempotentInstruction(kp.publicKey, dst, to, m.pk, m.programId),
    createTransferCheckedInstruction(src, m.pk, dst, kp.publicKey, raw, m.decimals, [], m.programId),
  );
  const { blockhash, lastValidBlockHeight } = await conn().getLatestBlockhash('confirmed');
  tx.recentBlockhash = blockhash; tx.feePayer = kp.publicKey; tx.sign(kp);
  const sig = await conn().sendRawTransaction(tx.serialize(), { maxRetries: 5 });
  await conn().confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed');
  return { signature: sig, amount: cfg.FAUCET_AMOUNT };
}

module.exports = {
  conn, mintInfo, buildConfession, buildTip, sendSigned, confessions, sync, faucetStatus, faucetDrip,
  parseConfession, penanceAmount, K, MEMO_PROGRAM_ID,
};
