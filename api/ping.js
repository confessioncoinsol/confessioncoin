// health check: shows whether the server code loads
module.exports = (req, res) => {
  const out = { node: process.version, ok: true };
  for (const m of ['../lib/config', '../lib/store', '../lib/chain', '../lib/api']) {
    try { require(m); } catch (e) { out.ok = false; out[m] = String(e && e.stack || e).slice(0, 600); }
  }
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(out));
};
