{
var OLD = __DATA__;
var MAX_ADDRESS_SIZE = 64, MAX_CONFESSION_SIZE = 500, PER_PAGE = 20, LAST_ARCHIVED = 167;
var API = (window.CFN_API || '') + '/api/';

var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
var ls = {
  get: function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
  set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
var fmt = function (n) { return Number(n).toLocaleString('en-US', {maximumFractionDigits: 9}); };

var old = OLD.map(function (r) { return {id: r[0], text: r[1], ts: Date.parse(r[2] + 'T12:00:00Z'), likes: r[3], me: r[4], tip: r[5], tx: r[6], old: true}; });
var CFG = {cluster: 'mainnet-beta', penance: '', mint: '', symbol: 'CFN', solUnit: 0.0001, tokenUnit: 1000, faucetOpen: false};
var online = false;          // true once the /api answered
var fresh = [];              // confessions read from the Solana chain (#168 and up)
var counts = {like: {}, me: {}};
var mine = ls.get('cfn_mine', {});
var view = {sort: 'all', page: 1, q: '', single: null};

function all() {
  return old.concat(fresh).map(function (c) {
    return {id: c.id, text: c.text, ts: c.ts, tip: c.tip, tx: c.tx, sig: c.sig, old: !!c.old,
      L: (c.likes || 0) + (counts.like[c.id] || 0), M: (c.me || 0) + (counts.me[c.id] || 0)};
  });
}

function solscan(kind, v) { return 'https://solscan.io/' + kind + '/' + v + (CFG.cluster && CFG.cluster !== 'mainnet-beta' ? '?cluster=' + (CFG.cluster === 'localnet' ? 'custom&customUrl=http%3A%2F%2F127.0.0.1%3A8899' : CFG.cluster) : ''); }

// same wording as the 2014 site: "5 days 20 hours ago", "22 hours 33 mins ago", "36 mins 7 secs ago"
function ago(ts) {
  var s = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  var u = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['min', 60], ['sec', 1]];
  var out = [];
  for (var i = 0; i < u.length && out.length < 2; i++) {
    var k = Math.floor(s / u[i][1]);
    if (k > 0) { out.push(k + ' ' + u[i][0] + (k > 1 ? 's' : '')); s -= k * u[i][1]; }
    else if (out.length) break;
  }
  return out.join(' ') + ' ago';
}

function item(c) {
  var explorer = c.sig ? solscan('tx', c.sig) : (c.tx ? 'https://web.archive.org/web/2015/http://explorer.confessioncoin.com/index.php?transaction=' + c.tx : '');
  return '<li class="confession" id="confession-list-' + c.id + '">\n' +
    '<div><a href="#confession-' + c.id + '">#' + c.id + '</a></div>\n' +
    '<div class="text">' + esc(c.text).replace(/\n/g, '<br>') + '</div>\n' +
    '<div style="float: right;">recorded ' + ago(c.ts) + '</div>\n' +
    '<ul class="actions">\n' +
    '<li class="like">\n<a href="#" data-a="like" data-id="' + c.id + '" class="like-button">\nlike (<span id="num-likes-' + c.id + '" class="confessions-count">' + c.L + '</span>)</a></li>\n' +
    '<li>\n<a href="#" data-a="me" data-id="' + c.id + '" class="me-too-button">\nme too! (<span id="num-me_too-' + c.id + '" class="confessions-count">' + c.M + '</span>)</a>\n</li>\n' +
    (c.tip ? '<li class="tip">\n<a href="#" data-a="tip" data-id="' + c.id + '" class="like-button">\ntip\n</a>\n</li>\n' : '') +
    (explorer ? '<li class="tip">\n<a target="_blank" href="' + esc(explorer) + '" class="like-button">\nblock explorer\n</a>\n</li>\n' : '') +
    '</ul>\n</li>\n';
}

function list() {
  var a = all();
  if (view.single != null) return a.filter(function (c) { return c.id === view.single; });
  var words = view.q.toLowerCase().split(/\s+/).filter(function (w) { return w.length >= 3; });
  if (words.length) a = a.filter(function (c) { var t = c.text.toLowerCase(); return words.every(function (w) { return t.indexOf(w) !== -1; }); });
  if (view.sort === 'like') a.sort(function (x, y) { return y.L - x.L || y.id - x.id; });
  else if (view.sort === 'me_too') a.sort(function (x, y) { return y.M - x.M || y.id - x.id; });
  else a.sort(function (x, y) { return y.id - x.id; });
  return a;
}

function renderList() {
  var a = list(), box = document.getElementById('search_result_div');
  if (!box) return;
  var pages = Math.max(1, Math.ceil(a.length / PER_PAGE));
  if (view.page > pages) view.page = pages;
  var slice = view.single != null ? a : a.slice((view.page - 1) * PER_PAGE, view.page * PER_PAGE);
  var html = slice.map(item).join('');
  if (!slice.length) html = '<li class="confession"><div class="text">' + (view.single != null ? 'Confession #' + view.single + ' does not exist.' : 'No confessions found.') + '</div></li>';
  if (view.single == null && pages > 1) {
    html += '<div class="prev_next hide-mobile">\n' +
      (view.page < pages ? '<a class="next" href="#" data-page="' + (view.page + 1) + '">&larr; Older Confessions</a>\n' : '') +
      (view.page > 1 ? '<a class="next" href="#" data-page="' + (view.page - 1) + '">Newer Confessions &rarr;</a>\n' : '') +
      '</div>';
  }
  box.innerHTML = html;
}

// ---- dialogs (the original used jQuery UI dialogs: "ConfessionCoin Info" and "Pay for your Confession!") ----
function dialog(id, html, buttons) {
  var d = document.getElementById(id);
  d.innerHTML = '<p>' + html + '</p>';
  var btns = buttons || [{text: 'OK', click: function () { close(this); }}];
  if (window.jQuery && jQuery.fn.dialog) {
    if (jQuery(d).hasClass('ui-dialog-content')) jQuery(d).dialog('destroy');
    jQuery(d).dialog({modal: true, width: Math.min(500, window.innerWidth - 20), height: 'auto', buttons: btns.map(function (b) { return {text: b.text, click: function () { b.click.call(this); }}; })});
    return d;
  }
  var f = document.createElement('div'); f.className = 'cfn-fallback';
  f.innerHTML = '<div><p>' + html + '</p><p style="text-align:right"></p></div>';
  btns.forEach(function (b) { var x = document.createElement('button'); x.className = 'button'; x.textContent = b.text; x.style.marginLeft = '8px'; x.onclick = function () { b.click.call(f); }; f.querySelector('p:last-child').appendChild(x); });
  document.body.appendChild(f);
  return f;
}
function cfn_alert(html, buttons) { return dialog('main-alert', html, buttons); }
function close(el) {
  if (window.jQuery && jQuery.fn.dialog && el && (el.id === 'main-alert' || el.id === 'payment-dialog')) jQuery(el).dialog('close');
  else if (el && el.parentNode) el.parentNode.removeChild(el);
}
function closeAll() { ['main-alert', 'payment-dialog'].forEach(function (id) { var d = document.getElementById(id); try { if (window.jQuery && jQuery(d).hasClass('ui-dialog-content')) jQuery(d).dialog('close'); } catch (e) {} }); var f = document.querySelectorAll('.cfn-fallback'); for (var i = 0; i < f.length; i++) f[i].remove(); }
function loader(on) { try { if (window.jQuery && jQuery.loader) { on ? jQuery.loader({className: 'cfn-loader-image', content: ''}) : jQuery.loader('close'); } } catch (e) {} }

// ---- server ----
function api(name, data) {
  var opt = data ? {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)} : {};
  return fetch(API + name, opt).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || j.error) throw new Error(j.error || 'Failed at this time.  Please try again later.'); return j; });
  });
}

// ---- Solana wallet (Phantom, Solflare, Backpack or any wallet that injects window.solana) ----
function walletProvider() {
  if (window.phantom && window.phantom.solana) return window.phantom.solana;
  if (window.solflare && window.solflare.isSolflare) return window.solflare;
  if (window.backpack && window.backpack.solana) return window.backpack.solana;
  return window.solana || null;
}
function noWallet() {
  var here = location.href.split('#')[0];
  var mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  cfn_alert('You need a Solana wallet to pay your penance.<br><br>' +
    (mobile ? '<a href="https://phantom.app/ul/browse/' + encodeURIComponent(here) + '?ref=' + encodeURIComponent(location.origin) + '">Open this page in Phantom</a><br>' +
      '<a href="https://solflare.com/ul/v1/browse/' + encodeURIComponent(here) + '?ref=' + encodeURIComponent(location.origin) + '">Open this page in Solflare</a>'
      : 'Install <a target="_blank" href="https://phantom.com/download">Phantom</a> or <a target="_blank" href="https://solflare.com/download">Solflare</a>, then reload this page.'));
}
function connectWallet() {
  var p = walletProvider();
  if (!p) { noWallet(); return Promise.reject(null); }
  return Promise.resolve(p.isConnected && p.publicKey ? null : p.connect()).then(function () {
    if (!p.publicKey) throw new Error('Wallet not connected.');
    return {p: p, address: p.publicKey.toString()};
  });
}
function b64bytes(b) { var s = atob(b), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
function bytesb64(u) { var s = ''; for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); }
// ask the wallet to approve a transaction the server built; returns the signature
function signAndSend(w, txb64) {
  var tx = solanaWeb3.Transaction.from(b64bytes(txb64));
  if (w.p.signAndSendTransaction) {
    return w.p.signAndSendTransaction(tx).then(function (r) { return typeof r === 'string' ? r : r.signature; });
  }
  return w.p.signTransaction(tx).then(function (signed) { return api('send', {tx: bytesb64(signed.serialize())}).then(function (r) { return r.signature; }); });
}
function walletError(e) {
  if (e === null) return; // no wallet: already told
  var m = e && (e.message || String(e)) || '';
  if (/reject|cancel|denied|declined/i.test(m) || (e && e.code === 4001)) return;
  cfn_alert(esc(m || 'Failed at this time.  Please try again later.'));
}

// ---- confessing ----
function post_confession(confession, tip_address) {
  // do nothing if the message is blank (as in 2014)
  confession = confession.trim();
  if (confession === '') { cfn_alert('Please enter a confession!'); return; }
  if (!online) { cfn_alert('Failed to record this confession at this time.  Please try again later.'); return; }
  tip_address = (tip_address || '').trim().substr(0, MAX_ADDRESS_SIZE);
  if (tip_address && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(tip_address)) { cfn_alert('Your tip address must be a Solana address.'); return; }
  var units = 1 + Math.floor(Math.random() * 5);
  var tok = +(units * CFG.tokenUnit).toFixed(6), sol = +(units * CFG.solUnit).toFixed(9);
  var buttons = [];
  if (CFG.mint) buttons.push({text: 'Pay ' + fmt(tok) + ' ' + CFG.symbol, click: function () { pay(confession, tip_address, 'token', units, tok); }});
  buttons.push({text: 'Pay ' + fmt(sol) + ' SOL', click: function () { pay(confession, tip_address, 'sol', units, sol); }});
  buttons.push({text: 'Cancel', click: function () { close(this); }});
  dialog('payment-dialog', 'Your confession will only appear in the blockchain when you pay <span id="penance-amount">' + fmt(tok) + '</span> ConfessionCoins' +
    ' (or ' + fmt(sol) + ' SOL) to the wallet address of:<br><br><span id="penance-address">' + esc(CFG.penance) + '</span><br><br>' +
    'Press Pay and approve it in your Solana wallet.' + (CFG.mint ? '' : '<br><br><i>NOTE: ConfessionCoins are not launched yet, so for now please pay in SOL.</i>'), buttons);
}

function pay(text, tip, currency, units, amount) {
  closeAll();
  var w;
  connectWallet().then(function (x) {
    w = x; loader(true);
    return api('confess', {payer: w.address, text: text.substr(0, MAX_CONFESSION_SIZE), tip: tip, currency: currency, units: units});
  }).then(function (r) {
    loader(false);
    return signAndSend(w, r.tx);
  }).then(function (sig) {
    var f = document.forms['confession-form'];
    f['confession-text'].value = ''; f['confession-tip-address'].value = '';
    document.getElementById('counter').innerHTML = MAX_CONFESSION_SIZE + ' left';
    ls.set('cfn_draft', '');
    cfn_alert('Your confession has been recorded, and your penance of <span id="penance-amount">' + fmt(amount) + '</span> ' + (currency === 'sol' ? 'SOL' : 'ConfessionCoins') + ' has been paid.' +
      '<br><br>NOTE: Once payment is detected on the network, it may take up to a minute to appear on this site.' +
      '<br><br><a target="_blank" href="' + solscan('tx', sig) + '">block explorer</a>');
    waitFor(sig, 0);
  }).catch(function (e) { loader(false); walletError(e); });
}

// poll until the chain shows the new confession, then jump to it
function waitFor(sig, n) {
  if (n > 40) return;
  setTimeout(function () {
    load(true).then(function () {
      var c = fresh.filter(function (x) { return x.sig === sig; })[0];
      if (!c) return waitFor(sig, n + 1);
      view.sort = 'all'; view.page = 1; view.q = ''; view.single = null;
      var s = document.getElementById('search-text'); if (s) s.value = '';
      location.hash = '#confession-' + c.id;
    }, function () { waitFor(sig, n + 1); });
  }, n ? 3000 : 2000);
}

function update_user_data(id, kind) {
  var m = mine[id] = mine[id] || {};
  if (m[kind]) return;
  if (!online) { cfn_alert('Failed to update this entry at this time.  Please try again later.'); return; }
  m[kind] = true; ls.set('cfn_mine', mine);
  counts[kind][id] = (counts[kind][id] || 0) + 1;
  var el = document.getElementById((kind === 'like' ? 'num-likes-' : 'num-me_too-') + id);
  if (el) el.textContent = (parseInt(el.textContent, 10) || 0) + 1;
  api('react', {id: id, kind: kind}).catch(function () { cfn_alert('Failed to update this entry at this time.  Please try again later.'); });
}

function show_tip_address(c) {
  var cur = CFG.mint ? 'token' : 'sol';
  cfn_alert('To tip this confession, open your Solana wallet and send any amount of ConfessionCoins' + (CFG.mint ? '' : ' or SOL') + ' to:<br><br><span id="current-tip-address">' + esc(c.tip) + '</span>' +
    '<br><br>Or tip from here: <input type="text" id="tip-amount" value="" placeholder="amount" style="width: 90px; padding: 3px;" /> ' +
    (CFG.mint ? '<select id="tip-currency"><option value="token">' + esc(CFG.symbol) + '</option><option value="sol">SOL</option></select>' : 'SOL'),
  [{text: 'Send Tip', click: function () {
    var amt = parseFloat((document.getElementById('tip-amount') || {}).value);
    var sel = document.getElementById('tip-currency'); var currency = sel ? sel.value : cur;
    if (!(amt > 0)) return;
    closeAll();
    var w;
    connectWallet().then(function (x) { w = x; loader(true); return api('tip', {payer: w.address, to: c.tip, currency: currency, amount: amt}); })
      .then(function (r) { loader(false); return signAndSend(w, r.tx); })
      .then(function (sig) { cfn_alert('Thank you!  Your tip has been sent.<br><br><a target="_blank" href="' + solscan('tx', sig) + '">block explorer</a>'); })
      .catch(function (e) { loader(false); walletError(e); });
  }}, {text: 'OK', click: function () { close(this); }}]);
}

// ---- faucet ----
function faucet(address) {
  address = (address || '').trim();
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) { cfn_alert('Please enter your Solana address.'); return; }
  if (!online || !CFG.faucetOpen) { cfn_alert('The faucet is not open yet.  Please check back after launch.'); return; }
  loader(true);
  api('faucet', {address: address}).then(function (r) {
    loader(false);
    cfn_alert(fmt(r.amount) + ' ConfessionCoins have been sent to your wallet.  Now go confess!<br><br><a target="_blank" href="' + solscan('tx', r.signature) + '">block explorer</a>');
  }, function (e) { loader(false); cfn_alert(esc(e.message)); });
}

// ---- fill in the contract address, pump.fun links and amounts ----
function applyConfig() {
  var q = function (sel, fn) { var n = document.querySelectorAll(sel); for (var i = 0; i < n.length; i++) fn(n[i]); };
  var pump = CFG.mint ? 'https://pump.fun/coin/' + CFG.mint : 'https://pump.fun';
  q('.cfn-pump', function (a) { a.href = pump; a.textContent = 'pump.fun'; });
  q('.cfn-dex', function (a) { a.href = CFG.mint ? 'https://dexscreener.com/solana/' + CFG.mint : 'https://dexscreener.com/solana'; });
  q('.cfn-ca', function (s) { s.innerHTML = CFG.mint ? '<a target="_blank" href="' + solscan('token', CFG.mint) + '">' + esc(CFG.mint) + '</a>' : '(announced at launch)'; s.style.wordBreak = 'break-all'; });
  q('.cfn-explorer', function (a) { if (CFG.penance) a.href = solscan('account', CFG.penance); });
  q('.cfn-penance', function (a) { a.textContent = CFG.penance; a.style.wordBreak = 'break-all'; });
  q('.cfn-range', function (s) { s.textContent = fmt(CFG.tokenUnit) + '-' + fmt(5 * CFG.tokenUnit); });
  q('.cfn-sol-range', function (s) { s.textContent = fmt(CFG.solUnit) + '-' + fmt(+(5 * CFG.solUnit).toFixed(9)); });
  q('.cfn-faucet-amount', function (s) { s.textContent = fmt(CFG.faucetAmount); });
  q('.cfn-faucet-min', function (s) { s.textContent = fmt(CFG.faucetMinSol) + ' SOL'; });
}

function load(refresh) {
  return api('confessions' + (refresh ? '?refresh=1' : '')).then(function (r) {
    online = true;
    fresh = (r.items || []).filter(function (x) { return x && x.id > LAST_ARCHIVED && typeof x.text === 'string'; })
      .map(function (x) { return {id: x.id, text: x.text.slice(0, MAX_CONFESSION_SIZE), tip: x.tip || '', ts: +x.ts || Date.now(), sig: x.sig}; });
    counts = {like: r.likes || {}, me: r.me || {}};
    // keep this visitor's own clicks visible even if the count has not caught up
    Object.keys(mine).forEach(function (id) { ['like', 'me'].forEach(function (k) { if (mine[id][k] && !counts[k][id]) counts[k][id] = 1; }); });
    if (!document.getElementById('view-home').hidden) renderList();
  });
}

// ---- views ----
function show(name) {
  var views = document.querySelectorAll('.cfn-view');
  for (var i = 0; i < views.length; i++) views[i].hidden = views[i].id !== 'view-' + name;
  if (name === 'home') renderList();
}
function route() {
  var h = (location.hash || '#home').slice(1), m;
  view.single = null;
  if ((m = h.match(/^confession-(\d+)$/))) { view.single = +m[1]; show('home'); }
  else if (h === 'liked') { view.sort = 'like'; view.page = 1; show('home'); }
  else if (h === 'relatable') { view.sort = 'me_too'; view.page = 1; show('home'); }
  else if (document.getElementById('view-' + h)) show(h);
  else { view.sort = 'all'; view.page = 1; show('home'); }
}
window.addEventListener('hashchange', function () { closeAll(); route(); window.scrollTo(0, 0); });

document.addEventListener('click', function (e) {
  var a = e.target.closest('a[data-a], a[data-page], a[data-scroll], a[href="#home"], #faucet-use-wallet');
  if (!a) return;
  if (a.id === 'faucet-use-wallet') { e.preventDefault(); connectWallet().then(function (w) { document.getElementById('faucet-address').value = w.address; }, walletError); return; }
  if (a.dataset.scroll) { e.preventDefault(); var t = document.getElementById(a.dataset.scroll); if (t) t.scrollIntoView(); return; }
  if (a.dataset.page) { e.preventDefault(); view.page = +a.dataset.page; renderList(); document.querySelector('.confession-list-tag').scrollIntoView(); return; }
  if (a.getAttribute('href') === '#home' && (location.hash === '#home' || !location.hash)) { e.preventDefault(); view.sort = 'all'; view.page = 1; view.single = null; show('home'); return; }
  if (!a.dataset.a) return;
  e.preventDefault();
  var id = +a.dataset.id, c = all().filter(function (x) { return x.id === id; })[0];
  if (!c) return;
  if (a.dataset.a === 'like') update_user_data(id, 'like');
  else if (a.dataset.a === 'me') update_user_data(id, 'me');
  else if (a.dataset.a === 'tip') {
    if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(c.tip) && online) show_tip_address(c);
    else cfn_alert('To tip this confession, open the ConfessionCoin Wallet and send any amount of ConfessionCoins to:<br><br><span id="current-tip-address">' + esc(c.tip) + '</span>');
  }
});

var form = document.getElementById('confession-form');
form.addEventListener('submit', function (e) { e.preventDefault(); post_confession(form['confession-text'].value, form['confession-tip-address'].value); });
var ta = document.getElementById('confession-text');
ta.value = ls.get('cfn_draft', '');
var count = function () { if (ta.value.length > MAX_CONFESSION_SIZE) ta.value = ta.value.substring(0, MAX_CONFESSION_SIZE); document.getElementById('counter').innerHTML = (MAX_CONFESSION_SIZE - ta.value.length) + ' left'; ls.set('cfn_draft', ta.value); };
ta.addEventListener('input', count); count();
document.getElementById('search-form').addEventListener('submit', function (e) { e.preventDefault(); });
document.getElementById('search-text').addEventListener('input', function (e) { view.q = e.target.value; view.page = 1; view.single = null; renderList(); });
var ff = document.getElementById('faucet-form');
if (ff) ff.addEventListener('submit', function (e) { e.preventDefault(); faucet(document.getElementById('faucet-address').value); });
Array.prototype.forEach.call(document.querySelectorAll('.cfn-jump'), function (f) {
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var k = f.dataset.kind;
    if (k === 'page') { var n = parseInt(document.getElementById('jump-page').value, 10); if (n > 0) { if (location.hash && location.hash !== '#home') history.replaceState(null, '', '#home'); view.single = null; view.page = n; show('home'); document.querySelector('.confession-list-tag').scrollIntoView(); } }
    else if (k === 'confession') { var c = parseInt(document.getElementById('jump-confession').value, 10); if (c > 0) location.hash = '#confession-' + c; }
    else { var a = all(); location.hash = '#confession-' + a[Math.floor(Math.random() * a.length)].id; }
  });
});

route();
applyConfig();
api('config').then(function (c) { for (var k in c) CFG[k] = c[k]; applyConfig(); }).catch(function () {});
load(false).catch(function () {});
setInterval(function () { if (!document.hidden && online) load(false).catch(function () {}); }, 30000);
}
