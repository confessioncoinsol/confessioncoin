// HTTP handlers. Each one is served at /api/<name> (Vercel functions in /api, or server.js locally).
const crypto = require('crypto');
const cfg = require('./config');
const store = require('./store');
const chain = require('./chain');

const send = (res, status, body, cache) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache || 'no-store');
  res.end(JSON.stringify(body));
};
const ipOf = (req) => String(req.headers['x-forwarded-for'] || req.socket && req.socket.remoteAddress || '').split(',')[0].trim();
const who = (req) => crypto.createHash('sha256').update(cfg.SALT + '|' + ipOf(req) + '|' + (req.headers['user-agent'] || '')).digest('hex').slice(0, 24);
const ipHash = (req) => crypto.createHash('sha256').update(cfg.SALT + '|' + ipOf(req)).digest('hex').slice(0, 24);
const body = (req) => (req.body && typeof req.body === 'object' ? req.body : (() => { try { return JSON.parse(req.body || '{}'); } catch (e) { return {}; } })());
const post = (req, res) => { if (req.method !== 'POST') { send(res, 405, { error: 'POST only' }); return false; } return true; };

function wrap(fn) {
  return async (req, res) => {
    try { await fn(req, res); }
    catch (e) {
      console.error(e);
      send(res, e.status || 500, { error: e.status ? e.message : 'Failed at this time.  Please try again later.' });
    }
  };
}

const R = { like: 'cfn:likes', me: 'cfn:metoo' };

module.exports = {
  // public settings the page needs (no secrets)
  config: wrap(async (req, res) => {
    const mint = cfg.TOKEN_MINT ? await chain.mintInfo().catch(() => null) : null;
    send(res, 200, {
      cluster: cfg.CLUSTER,
      penance: cfg.PENANCE_ADDRESS,
      mint: cfg.TOKEN_MINT || '',
      decimals: mint ? mint.decimals : null,
      symbol: cfg.TOKEN_SYMBOL,
      solUnit: cfg.PENANCE_SOL_UNIT,
      tokenUnit: cfg.PENANCE_TOKEN_UNIT,
      faucetAmount: cfg.FAUCET_AMOUNT,
      faucetMinSol: cfg.FAUCET_MIN_SOL,
      faucetOpen: !!(cfg.FAUCET_SECRET && cfg.TOKEN_MINT),
      maxBytes: cfg.MAX_MEMO_BYTES,
    }, 'public, s-maxage=60');
  }),

  // all on-chain confessions (after #167) plus like / me too counts for every confession
  confessions: wrap(async (req, res) => {
    const refresh = /^(1|true)$/.test(String((req.query && req.query.refresh) || ''));
    const list = await chain.confessions({ refresh });
    const [likes, me] = await Promise.all([store.hgetall(R.like), store.hgetall(R.me)]);
    send(res, 200, {
      items: list.map((c) => ({ id: c.id, text: c.text, tip: c.tip, ts: c.ts, sig: c.sig, paid: c.paid })),
      likes, me, persistent: store.persistent,
    }, refresh ? 'no-store' : 'public, s-maxage=5, stale-while-revalidate=30');
  }),

  // build the penance transaction for the visitor's wallet to sign
  confess: wrap(async (req, res) => {
    if (!post(req, res)) return;
    const b = body(req);
    send(res, 200, await chain.buildConfession({ payer: b.payer, text: b.text, tip: b.tip, currency: b.currency, units: b.units }));
  }),

  tip: wrap(async (req, res) => {
    if (!post(req, res)) return;
    const b = body(req);
    send(res, 200, await chain.buildTip({ payer: b.payer, to: b.to, currency: b.currency, amount: b.amount }));
  }),

  // for wallets that only sign: we relay the signed transaction to the network
  send: wrap(async (req, res) => {
    if (!post(req, res)) return;
    send(res, 200, { signature: await chain.sendSigned(body(req).tx) });
  }),

  // like / me too, once per visitor per confession
  react: wrap(async (req, res) => {
    if (!post(req, res)) return;
    const b = body(req);
    const id = parseInt(b.id, 10);
    const kind = b.kind === 'me' ? 'me' : b.kind === 'like' ? 'like' : null;
    if (!(id > 0) || !kind) return send(res, 400, { error: 'Failed to update this entry at this time.  Please try again later.' });
    const added = await store.sadd('cfn:rv:' + kind + ':' + id, who(req));
    const n = added ? await store.hincrby(R[kind], String(id), 1) : null;
    send(res, 200, { ok: true, counted: !!added, n });
  }),

  faucet: wrap(async (req, res) => {
    if (req.method === 'GET') return send(res, 200, await chain.faucetStatus(), 'public, s-maxage=30');
    if (!post(req, res)) return;
    const address = String(body(req).address || '').trim();
    const hrs = cfg.FAUCET_COOLDOWN_HOURS * 3600;
    const day = new Date().toISOString().slice(0, 10);
    const kA = 'cfn:fa:a:' + address, kI = 'cfn:fa:i:' + ipHash(req);
    if (!(await store.set(kA, '1', 'NX', 'EX', hrs))) return send(res, 429, { error: 'This address already received free coins. Please come back tomorrow.' });
    if (!(await store.set(kI, '1', 'NX', 'EX', hrs))) { await store.del(kA); return send(res, 429, { error: 'You already received free coins today. Please come back tomorrow.' }); }
    const n = await store.incr('cfn:fa:day:' + day);
    if (n === 1) await store.expire('cfn:fa:day:' + day, 172800);
    if (n > cfg.FAUCET_DAILY_CAP) { await store.del(kA); await store.del(kI); return send(res, 429, { error: 'The faucet is dry for today. Please come back tomorrow.' }); }
    try {
      send(res, 200, await chain.faucetDrip(address));
    } catch (e) {
      await store.del(kA); await store.del(kI);
      throw e;
    }
  }),

  // hide spam ("we are ignoring spam/non-sensical confessions"): POST {token, id, hide:true|false}
  admin: wrap(async (req, res) => {
    if (!post(req, res)) return;
    const b = body(req);
    if (!cfg.ADMIN_TOKEN || b.token !== cfg.ADMIN_TOKEN) return send(res, 403, { error: 'no' });
    const id = String(parseInt(b.id, 10));
    if (b.hide === false) await store.srem(chain.K.hidden, id); else await store.sadd(chain.K.hidden, id);
    await chain.confessions({ refresh: true });
    send(res, 200, { ok: true, hidden: await store.smembers(chain.K.hidden) });
  }),
};
