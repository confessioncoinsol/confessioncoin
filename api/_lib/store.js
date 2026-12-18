// Tiny key-value layer: Upstash Redis REST when configured, otherwise process memory (fine for local/dev).
const cfg = require('./config');

async function redis(cmd) {
  const r = await fetch(cfg.REDIS_URL, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + cfg.REDIS_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const j = await r.json();
  if (j.error) throw new Error('redis: ' + j.error);
  return j.result;
}

const mem = { kv: new Map(), exp: new Map() };
const alive = (k) => { const e = mem.exp.get(k); if (e && e < Date.now()) { mem.kv.delete(k); mem.exp.delete(k); } return mem.kv.has(k); };
async function memory(cmd) {
  const [op, k, ...a] = cmd;
  switch (op.toUpperCase()) {
    case 'GET': return alive(k) ? mem.kv.get(k) : null;
    case 'SET': {
      const nx = a.includes('NX'); const exi = a.indexOf('EX');
      if (nx && alive(k)) return null;
      mem.kv.set(k, String(a[0]));
      if (exi > -1) mem.exp.set(k, Date.now() + a[exi + 1] * 1000); else mem.exp.delete(k);
      return 'OK';
    }
    case 'DEL': mem.kv.delete(k); return 1;
    case 'INCR': { const v = (parseInt(alive(k) ? mem.kv.get(k) : 0, 10) || 0) + 1; mem.kv.set(k, String(v)); return v; }
    case 'EXPIRE': mem.exp.set(k, Date.now() + a[0] * 1000); return 1;
    case 'SADD': { if (!alive(k)) mem.kv.set(k, new Set()); const s = mem.kv.get(k); const n = s.has(a[0]) ? 0 : 1; s.add(a[0]); return n; }
    case 'SMEMBERS': return alive(k) ? [...mem.kv.get(k)] : [];
    case 'SREM': { if (alive(k)) mem.kv.get(k).delete(a[0]); return 1; }
    case 'HINCRBY': { if (!alive(k)) mem.kv.set(k, new Map()); const h = mem.kv.get(k); const v = (parseInt(h.get(a[0]) || 0, 10)) + Number(a[1]); h.set(a[0], String(v)); return v; }
    case 'HGETALL': { if (!alive(k)) return []; const out = []; mem.kv.get(k).forEach((v, f) => out.push(f, v)); return out; }
    case 'RPUSH': { if (!alive(k)) mem.kv.set(k, []); const l = mem.kv.get(k); l.push(...a); return l.length; }
    case 'LRANGE': return alive(k) ? mem.kv.get(k).slice(a[0], a[1] === -1 ? undefined : a[1] + 1) : [];
    default: throw new Error('memory store: unsupported ' + op);
  }
}

const cmd = (c) => (cfg.REDIS_URL && cfg.REDIS_TOKEN ? redis(c) : memory(c));
module.exports = {
  persistent: !!(cfg.REDIS_URL && cfg.REDIS_TOKEN),
  cmd,
  get: (k) => cmd(['GET', k]),
  set: (k, v, ...opts) => cmd(['SET', k, v, ...opts]),
  del: (k) => cmd(['DEL', k]),
  incr: (k) => cmd(['INCR', k]),
  expire: (k, s) => cmd(['EXPIRE', k, s]),
  sadd: (k, v) => cmd(['SADD', k, v]),
  srem: (k, v) => cmd(['SREM', k, v]),
  smembers: (k) => cmd(['SMEMBERS', k]),
  hincrby: (k, f, n) => cmd(['HINCRBY', k, f, n]),
  hgetall: async (k) => { const a = (await cmd(['HGETALL', k])) || []; const o = {}; for (let i = 0; i < a.length; i += 2) o[a[i]] = parseInt(a[i + 1], 10) || 0; return o; },
  rpush: (k, ...v) => cmd(['RPUSH', k, ...v]),
  lrange: (k, a, b) => cmd(['LRANGE', k, a, b]),
};
