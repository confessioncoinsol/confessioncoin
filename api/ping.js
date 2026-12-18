// health check: shows whether the server code loads
module.exports = (req, res) => {
  const out = { node: process.version, ok: true };
  const t = (name, fn) => { try { fn(); } catch (e) { out.ok = false; out[name] = String(e && e.stack || e).slice(0, 800); } };
  t('web3', () => require('@solana/web3.js'));
  t('spl', () => require('@solana/spl-token'));
  t('bs58', () => require('bs58'));
  t('api', () => require('./_lib/api'));
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(out));
};
