{
var OLD = __DATA__;
var MAX_ADDRESS_SIZE = 64, MAX_CONFESSION_SIZE = 500, PER_PAGE = 20, LAST_ARCHIVED = 167;

var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
var ls = {
  get: function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
  set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};

var old = OLD.map(function (r) { return {id: r[0], text: r[1], ts: Date.parse(r[2] + 'T12:00:00Z'), likes: r[3], me: r[4], tip: r[5], tx: r[6], old: true}; });
var db = null, uid = null, live = false;
var fresh = ls.get('cfn_local_confessions', []);
var reacts = ls.get('cfn_local_reacts', {});
var mine = ls.get('cfn_mine', {});
var view = {sort: 'all', page: 1, q: '', single: null};

function all() {
  return old.concat(fresh).map(function (c) {
    var r = reacts[c.id] || {like: 0, me: 0};
    return {id: c.id, text: c.text, ts: c.ts, tip: c.tip, tx: c.tx, old: !!c.old, L: (c.likes || 0) + r.like, M: (c.me || 0) + r.me};
  });
}
function nextId() { var m = LAST_ARCHIVED; fresh.forEach(function (c) { if (c.id > m) m = c.id; }); return m + 1; }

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
  return '<li class="confession" id="confession-list-' + c.id + '">\n' +
    '<div><a href="#confession-' + c.id + '">#' + c.id + '</a></div>\n' +
    '<div class="text">' + esc(c.text).replace(/\n/g, '<br>') + '</div>\n' +
    '<div style="float: right;">recorded ' + ago(c.ts) + '</div>\n' +
    '<ul class="actions">\n' +
    '<li class="like">\n<a href="#" data-a="like" data-id="' + c.id + '" class="like-button">\nlike (<span id="num-likes-' + c.id + '" class="confessions-count">' + c.L + '</span>)</a></li>\n' +
    '<li>\n<a href="#" data-a="me" data-id="' + c.id + '" class="me-too-button">\nme too! (<span id="num-me_too-' + c.id + '" class="confessions-count">' + c.M + '</span>)</a>\n</li>\n' +
    (c.tip ? '<li class="tip">\n<a href="#" data-a="tip" data-id="' + c.id + '" class="like-button">\ntip\n</a>\n</li>\n' : '') +
    (c.tx ? '<li class="tip">\n<a target="_blank" href="https://web.archive.org/web/2015/http://explorer.confessioncoin.com/index.php?transaction=' + esc(c.tx) + '" class="like-button">\nblock explorer\n</a>\n</li>\n' : '') +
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

// ---- dialogs (the original used jQuery UI dialogs titled "ConfessionCoin Info") ----
function cfn_alert(html, buttons) {
  var d = document.getElementById('main-alert');
  d.innerHTML = '<p>' + html + '</p>';
  var btns = buttons || [{text: 'OK', click: function () { close(this); }}];
  if (window.jQuery && jQuery.fn.dialog) {
    jQuery('#main-alert').dialog({modal: true, width: Math.min(500, window.innerWidth - 20), height: 'auto', buttons: btns.map(function (b) { return {text: b.text, click: function () { b.click.call(this); }}; })});
  } else {
    var f = document.createElement('div'); f.className = 'cfn-fallback';
    f.innerHTML = '<div><p>' + html + '</p><p style="text-align:right"></p></div>';
    btns.forEach(function (b) { var x = document.createElement('button'); x.className = 'button'; x.textContent = b.text; x.style.marginLeft = '8px'; x.onclick = function () { b.click.call(f); }; f.querySelector('p:last-child').appendChild(x); });
    document.body.appendChild(f);
  }
}
function close(el) {
  if (window.jQuery && jQuery.fn.dialog && el && el.id === 'main-alert') jQuery(el).dialog('close');
  else if (el && el.parentNode) el.parentNode.removeChild(el);
  var fb = document.querySelector('.cfn-fallback'); if (fb && fb === el) fb.remove();
}
function loader(on) { try { if (window.jQuery && jQuery.loader) { on ? jQuery.loader({className: 'cfn-loader-image', content: ''}) : jQuery.loader('close'); } } catch (e) {} }

// ---- confessing ----
function post_confession(confession, tip_address) {
  // do nothing if the message is blank (as in 2014)
  confession = confession.trim();
  if (confession === '') { cfn_alert('Please enter a confession!'); return; }
  var amount = 1 + Math.floor(Math.random() * 5);
  record(confession.substr(0, MAX_CONFESSION_SIZE), (tip_address || '').trim().substr(0, MAX_ADDRESS_SIZE), amount);
}
function record(text, tip, amount) {
  var c = {id: nextId(), text: text, tip: tip, ts: Date.now()};
  loader(true);
  var done = function () {
    loader(false);
    var f = document.forms['confession-form'];
    f['confession-text'].value = ''; f['confession-tip-address'].value = '';
    document.getElementById('counter').innerHTML = MAX_CONFESSION_SIZE + ' left';
    ls.set('cfn_draft', '');
    view.sort = 'all'; view.page = 1; view.q = ''; view.single = null;
    var s = document.getElementById('search-text'); if (s) s.value = '';
    if (location.hash && location.hash !== '#home') history.replaceState(null, '', '#home');
    show('home');
    cfn_alert('Your confession has been recorded, and your penance of <span id="penance-amount">' + amount + '</span> ConfessionCoins has been paid for you.<br><br>NOTE: For a limited time, we will pay your penance!' + (live ? '' : '<br><br><i>(Preview: saved in this browser only.)</i>'));
  };
  if (live) {
    db.collection('confessions').doc(String(c.id)).set({id: c.id, text: c.text, tip: c.tip, ts: c.ts}).then(done, function () { loader(false); cfn_alert('Failed to record this confession at this time.  Please try again later.'); });
  } else { fresh.push(c); ls.set('cfn_local_confessions', fresh); done(); }
}
function update_user_data(id, kind) {
  var m = mine[id] = mine[id] || {};
  if (m[kind]) return;
  m[kind] = true;
  var r = reacts[id] = reacts[id] || {like: 0, me: 0}; r[kind] += 1;
  var el = document.getElementById((kind === 'like' ? 'num-likes-' : 'num-me_too-') + id);
  if (el) el.textContent = (parseInt(el.textContent, 10) || 0) + 1;
  if (live) db.collection('reactions').doc(id + '_' + uid).set({c: id, like: !!m.like, me: !!m.me}).catch(function () { cfn_alert('Failed to update this entry at this time.  Please try again later.'); });
  else { ls.set('cfn_mine', mine); ls.set('cfn_local_reacts', reacts); }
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
window.addEventListener('hashchange', function () { route(); window.scrollTo(0, 0); });

document.addEventListener('click', function (e) {
  var a = e.target.closest('a[data-a], a[data-page], a[data-scroll], a[href="#home"]');
  if (!a) return;
  if (a.dataset.scroll) { e.preventDefault(); var t = document.getElementById(a.dataset.scroll); if (t) t.scrollIntoView(); return; }
  if (a.dataset.page) { e.preventDefault(); view.page = +a.dataset.page; renderList(); document.querySelector('.confession-list-tag').scrollIntoView(); return; }
  if (a.getAttribute('href') === '#home' && (location.hash === '#home' || !location.hash)) { e.preventDefault(); view.sort = 'all'; view.page = 1; view.single = null; show('home'); return; }
  if (!a.dataset.a) return;
  e.preventDefault();
  var id = +a.dataset.id, c = all().filter(function (x) { return x.id === id; })[0];
  if (!c) return;
  if (a.dataset.a === 'like') update_user_data(id, 'like');
  else if (a.dataset.a === 'me') update_user_data(id, 'me');
  else if (a.dataset.a === 'tip') cfn_alert('To tip this confession, open the ConfessionCoin Wallet and send any amount of ConfessionCoins to:<br><br><span id="current-tip-address">' + esc(c.tip) + '</span>');
});

var form = document.getElementById('confession-form');
form.addEventListener('submit', function (e) { e.preventDefault(); post_confession(form['confession-text'].value, form['confession-tip-address'].value); });
var ta = document.getElementById('confession-text');
ta.value = ls.get('cfn_draft', '');
var count = function () { if (ta.value.length > MAX_CONFESSION_SIZE) ta.value = ta.value.substring(0, MAX_CONFESSION_SIZE); document.getElementById('counter').innerHTML = (MAX_CONFESSION_SIZE - ta.value.length) + ' left'; ls.set('cfn_draft', ta.value); };
ta.addEventListener('input', count); count();
document.getElementById('search-form').addEventListener('submit', function (e) { e.preventDefault(); });
document.getElementById('search-text').addEventListener('input', function (e) { view.q = e.target.value; view.page = 1; view.single = null; renderList(); });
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

// shared confessions and reactions when the page runs where a shared store exists
(function () {
  if (!window.claude || !window.claude.use) return;
  Promise.all([window.claude.use('db'), window.claude.use('user')]).then(function (r) {
    if (!r[0] || !r[1]) return;
    return r[1].id().then(function (id) {
      if (!id) return;
      db = r[0]; uid = id; live = true; fresh = []; reacts = {}; mine = {};
      db.collection('confessions').onSnapshot(function (s) {
        fresh = s.docs.map(function (x) { return x.data(); }).filter(function (x) { return x && typeof x.id === 'number' && x.id > LAST_ARCHIVED && typeof x.text === 'string'; })
          .map(function (x) { return {id: x.id, text: x.text.slice(0, MAX_CONFESSION_SIZE), tip: typeof x.tip === 'string' ? x.tip.slice(0, MAX_ADDRESS_SIZE) : '', ts: +x.ts || Date.now()}; });
        renderList();
      }, function () {});
      db.collection('reactions').onSnapshot(function (s) {
        reacts = {}; mine = {};
        s.docs.forEach(function (x) { var v = x.data(); if (!v || typeof v.c !== 'number') return; var q = reacts[v.c] = reacts[v.c] || {like: 0, me: 0}; if (v.like) q.like++; if (v.me) q.me++; if (x.id === v.c + '_' + uid) mine[v.c] = {like: !!v.like, me: !!v.me}; });
        renderList();
      }, function () {});
    });
  }).catch(function () {});
})();
}
