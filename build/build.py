"""Build the ConfessionCoin page from the original 2014 markup + stylesheet, wired to Solana.
Inputs: orig/ (archived html/css/js), data/ (confessions.json, img/, style-2014.css), build/app.js, build/solana.py
Output: public/index.html        Run: python3 build/build.py
"""
import json, base64, re, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'
O = ROOT + 'orig/'
D = ROOT + 'data/'
OUT = ROOT + 'public/index.html'
SITE_URL = os.environ.get('SITE_URL', 'https://confessioncoin.vercel.app')
sys.path.insert(0, ROOT + 'build')
import solana

def b64(path, mime):
    return 'data:%s;base64,%s' % (mime, base64.b64encode(open(path, 'rb').read()).decode())

IMG = {
    'images/confessioncoin-desktop-logo.png': b64(D + 'img/confessioncoin-desktop-logo.webp', 'image/webp'),
    'images/confessioncoin-bar.png': b64(D + 'img/confessioncoin-bar.webp', 'image/webp'),
    'images/burst.png': b64(D + 'img/burst.webp', 'image/webp'),
}
CSSIMG = {
    'images/search.png': b64(D + 'img/search.webp', 'image/webp'),
    'images/search@2x.png': b64(D + 'img/search.webp', 'image/webp'),
    'images/lines.png': b64(D + 'img/lines.webp', 'image/webp'),
    'images/lines@2x.png': b64(D + 'img/lines.webp', 'image/webp'),
    'images/ajax-loader.gif': b64(O + 'ajax-loader.gif', 'image/gif'),
}

BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
def fix_css(css):
    # point relative image urls at inlined data; ones the archive never had become a blank pixel
    def rep(m):
        u = m.group(2)
        if u.startswith('data:'):
            return m.group(0)
        return 'url("%s")' % CSSIMG.get(u, BLANK)
    return re.sub(r'url\((["\']?)([^)"\']+)\1\)', rep, css)

style = fix_css(open(D + 'style-2014.css').read())
uicss = fix_css(open(O + 'jquery-ui.css').read())
loadercss = fix_css(open(O + 'jquery.loader.min.css').read())
loaderjs = open(O + 'jquery.loader.min.js').read()

page = open(O + 'index.html').read()

def section(html):
    a = html.index('confessioncoin-bar.png"/>') + len('confessioncoin-bar.png"/>')
    b = html.index('<div id="main-alert"')
    return html[a:b]

# ---------- head ----------
head_old = page[page.index('<head>'):page.index('</head>') + len('</head>')]
SEARCH = ("ConfessionCoin is the Cryptocurrency Confessional: an anonymous wall of numbered confessions from 2014 "
          "that you can read, like, mark 'me too!' and add to. It is the original red-and-maroon 2014 altcoin site "
          "with its confession box, sort links, search and paging. Also known as CFN or a crypto confession wall.")
head_new = '''<head>
<title>ConfessionCoin</title>
<meta charset="UTF-8" />
<meta name="description" content="The Cryptocurrency Confessional is a place to confess the things that you don't want to in real life.  Secrets are best shared.  Try ConfessionCoin now." />
<meta name="keywords" content="Cryptocurrency Confessions" />
<meta name="robots" content="noodp,noydir" />
<meta property="og:title" content="ConfessionCoin" />
<meta property="og:description" content="The Cryptocurrency Confessional. Secrets are better shared." />
<meta property="og:image" content="%s/og.png" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<link href='https://fonts.googleapis.com/css?family=Ubuntu' rel='stylesheet' type='text/css'>
<style type="text/css">
%s
</style>
<style type="text/css">
%s
</style>
<style type="text/css">
%s
</style>
<script type='text/javascript' src='vendor/jquery-1.11.0.min.js'></script>
<script type='text/javascript' src='vendor/jquery-ui-1.9.2.min.js'></script>
<script type='text/javascript'>
%s
</script>
<style type='text/css'>
.no-break br { display: none !important; }
body { background-color: #333333; }
.cfn-view[hidden] { display: none !important; }
.cfn-fallback { position: fixed; inset: 0; background: rgba(0,0,0,.5); display: flex; align-items: center; justify-content: center; z-index: 1000; padding: 16px; }
.cfn-fallback > div { background: #fff; max-width: 500px; width: 100%%; padding: 16px; }
#penance-address, #current-tip-address { word-break: break-all; }
.confession .text { overflow-wrap: anywhere; }
</style>
</head>''' % (SITE_URL, style, uicss, loadercss, loaderjs)
page = page.replace(head_old, head_new)
page = page.replace('<!-- Copyright (C) 2014 ConfessionCoin -->\n', '')
page = '<!-- Copyright (C) 2014 ConfessionCoin -->\n' + page[page.index('<!DOCTYPE'):]


# ---------- nav ----------
NAV = {
    'href="http://confessioncoin.com/"': 'href="#home"',
    'href="http://confessioncoin.com/about.php"': 'href="#about"',
    'target="_blank" href="http://explorer.confessioncoin.com/"': 'target="_blank" href="https://web.archive.org/web/2015/http://explorer.confessioncoin.com/"',
    'href="http://confessioncoin.com/pools.php"': 'href="#pools"',
    'href="http://confessioncoin.com/faucets.php"': 'href="#faucets"',
    'href="http://confessioncoin.com/exchanges.php"': 'href="#exchanges"',
    'href="http://confessioncoin.com/social.php"': 'href="#social"',
    'href="http://confessioncoin.com/download.php"': 'href="#download"',
    'href="http://confessioncoin.com/?sort=like"': 'href="#liked"',
    'href="http://confessioncoin.com/?sort=me_too"': 'href="#relatable"',
}
for k, v in NAV.items():
    page = page.replace(k, v)

# ---------- home section ----------
home = section(page)
h = home
h = h.replace('<a target="_blank" href="download.php">download</a>', '<a href="#download">download</a>')
h = h.replace('''action="javascript:post_confession(document.getElementById('confession-text').value,document.getElementById('confession-tip-address').value);"''', 'action="#"')
h = h.replace(''' onkeyup="count_characters(this, 'counter', 500);"''', '')
h = h.replace(''' onkeyup="confessioncoin_search(this.value, 'search_result_div');"''', ' id="search-text"')
h = h.replace('action="javascript:void(0);"', 'action="#" id="search-form"')
# empty the server-rendered list; script renders it with the same markup
a = h.index('<div id="search_result_div">') + len('<div id="search_result_div">')
b = h.index('<div class="prev_next')
b = h.index('</div>', b) + len('</div>')
h = h[:a] + '\n' + h[b:]
# jump forms -> handled in script
h = h.replace('<form action="http://confessioncoin.com/" method="get" style="text-align: center;">\n            \t\t\t<table id="jump"', '<form action="#" method="get" style="text-align: center;" class="cfn-jump" data-kind="page">\n            \t\t\t<table id="jump"')
parts = h.split('<form action="http://confessioncoin.com/" method="get" style="text-align: center;">')
assert len(parts) == 3, len(parts)
h = parts[0] + '<form action="#" method="get" style="text-align: center;" class="cfn-jump" data-kind="confession">' + parts[1] + '<form action="#" method="get" style="text-align: center;" class="cfn-jump" data-kind="random">' + parts[2]
h = h.replace('<input type="hidden" name="confession" value="163" />', '<input type="hidden" name="confession" value="" />')
h = h.replace('id="page" name="page"', 'id="jump-page" name="page"').replace('id="page" name="confession"', 'id="jump-confession" name="confession"')

# ---------- subpages (original content, CFN-on-Solana notes added in the same plain style) ----------
WB = 'https://web.archive.org/web/2015/http://confessioncoin.com/'
def sub(name):
    # in 2014 the first <br> ended the line holding the tagline image; inside a block it would add a blank line
    return re.sub(r'^\s*<br>', '', section(open(O + name + '.html').read()), count=1)

about = sub('about').replace('<a href="http://confessioncoin.com">http://confessioncoin.com</a>', '<a href="#home">http://confessioncoin.com</a>')

social = sub('social')


exchanges = sub('exchanges')

faucets = sub('faucets')
pools = sub('pools')

download = sub('download')
download = download.replace('href="downloads/', 'href="%sdownloads/' % WB).replace('href="confessioncoin.conf"', 'href="%sconfessioncoin.conf"' % WB)
download = download.replace('href="pools.php"', 'href="#pools"')
# in-page anchors would fight the hash router: make them scroll links
for k in ('win', 'mac', 'lin', 'git', 'min'):
    download = download.replace('<a href="#%s">' % k, '<a href="#download" data-scroll="dl-%s">' % k).replace('<a name="%s">' % k, '<a id="dl-%s">' % k)


h, about, faucets, exchanges, download, pools, social = solana.patch(h, about, faucets, exchanges, download, pools, social)
opens = len(re.findall(r'<div[\s>]', h)) - h.count('</div>')
print('unclosed divs in home:', opens)
h += '</div>' * max(0, opens)
views = ('<div class="cfn-view" id="view-home">' + h + '</div>\n' +
         ''.join('<div class="cfn-view" id="view-%s" hidden>%s</div>\n' % (n, c) for n, c in
                 [('about', about), ('pools', pools), ('faucets', faucets),
                  ('exchanges', exchanges), ('social', social), ('download', download)]))
page = page.replace(home, '\n\n' + views + '\n')
page = solana.patch_page(page)

# ---------- data + script ----------
c = json.load(open(D + 'confessions.json'))
rows = [[x['id'], x['text'], x['approx_date'], x['likes'], x['me_too'], x['tip_address'], x['tx']] for x in c]
data = json.dumps(rows, ensure_ascii=False).replace('<', '\\u003c')
js = open(ROOT + 'build/app.js').read().replace('__DATA__', data)
page = page.replace('</body>', '<script src="vendor/solana-web3.min.js"></script>\n<script>\n' + js + '\n</script>\n</body>')

# ---------- images ----------
for k, v in IMG.items():
    page = page.replace('src="%s"' % k, 'src="%s"' % v)

open(OUT, 'w').write(page)
print('bytes', len(page))
